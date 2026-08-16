"""把硬件采集的原始记录整理成前端 AURA 契约需要的形状。

设计取舍：
- 按「device_id + 当天」把多次 attempt 聚合成一个 session。
- 只输出**真实可推导**的字段；算不出来的（评分、六维、难度、岩馆、教练文案）
  一律给 None，由前端回退到 mockData，不在后端编造数值。
- IMU 完整样本在磁盘上，按需解析并缓存，避免每次请求都读 1 MB JSON。
"""

import json
import os
import statistics
from datetime import date as date_type
from pathlib import Path

ROOT = Path(__file__).resolve().parent
_analysis_cache: dict[tuple[str, float], dict] = {}


def attachment_path(record: dict) -> Path | None:
    """取出这条记录的 IMU 附件在磁盘上的位置。"""
    imu = record.get("imu") or {}
    filename = None
    for entry in record.get("attachments") or []:
        if entry.get("field") == imu.get("field", "imu"):
            filename = entry.get("filename")
            break
    if not filename:
        return None
    path = ROOT / os.getenv("UPLOAD_DIR", "uploads") / "files" / filename
    return path if path.is_file() else None


def find_peaks(samples: list[dict]) -> list[dict]:
    """找出合加速度的显著峰值，作为「值得回看的时刻」。

    振动期间的样本按 schema 要求排除，它们混有硬件自身的震动。
    """
    usable = [s for s in samples if not s.get("haptic_active")]
    if len(usable) < 10:
        return []
    magnitudes = [
        (s.get("ax_g", 0) ** 2 + s.get("ay_g", 0) ** 2 + s.get("az_g", 0) ** 2) ** 0.5
        for s in usable
    ]
    mean = statistics.fmean(magnitudes)
    spread = statistics.pstdev(magnitudes) or 0.0
    threshold = mean + 1.8 * spread
    min_gap_ms = 800  # 同一个动作不重复计为两个峰值

    peaks: list[dict] = []
    for sample, magnitude in zip(usable, magnitudes):
        if magnitude < threshold:
            continue
        t_ms = sample.get("t_ms") or 0
        if peaks and t_ms - peaks[-1]["t_ms"] < min_gap_ms:
            if magnitude > peaks[-1]["magnitude_g"]:
                peaks[-1] = {"t_ms": t_ms, "magnitude_g": round(magnitude, 3)}
            continue
        peaks.append({"t_ms": t_ms, "magnitude_g": round(magnitude, 3)})
    peaks.sort(key=lambda p: p["magnitude_g"], reverse=True)
    top = sorted(peaks[:8], key=lambda p: p["t_ms"])
    return top


def envelope(magnitudes: list[float], points: int = 64) -> list[float]:
    """把整段合加速度压缩成固定点数的包络，供前端画迷你曲线。"""
    if not magnitudes:
        return []
    if len(magnitudes) <= points:
        return [round(v, 3) for v in magnitudes]
    step = len(magnitudes) / points
    return [
        round(max(magnitudes[int(i * step):max(int((i + 1) * step), int(i * step) + 1)]), 3)
        for i in range(points)
    ]


def analyze_samples(samples: list[dict]) -> dict:
    """从 IMU 样本推导客观指标。全部是真实计算，没有编造。

    只用得到的量：三轴加速度（g）、三轴角速度（dps）、时间戳。
    振动期间的样本按 schema 要求排除。
    """
    peaks = find_peaks(samples)
    intervals = [(b["t_ms"] - a["t_ms"]) / 1000 for a, b in zip(peaks, peaks[1:])]
    usable = [s for s in samples if not s.get("haptic_active")]
    if len(usable) < 5:
        return {"peaks": peaks, "peak_count": len(peaks), "cadence_seconds": None,
                "longest_pause_seconds": None, "gyro_stability_dps": None,
                "peak_jerk_g_s": None, "mean_jerk_g_s": None, "still_ratio": None,
                "longest_still_seconds": None, "moves_per_minute": None,
                "motion_energy_gs": None, "fatigue_drop_pct": None,
                "first_move_seconds": None, "envelope": []}

    times = [s.get("t_ms") or 0 for s in usable]
    magnitudes = [
        (s.get("ax_g", 0) ** 2 + s.get("ay_g", 0) ** 2 + s.get("az_g", 0) ** 2) ** 0.5
        for s in usable
    ]
    gyro = [max(abs(s.get("gx_dps", 0)), abs(s.get("gy_dps", 0)), abs(s.get("gz_dps", 0)))
            for s in usable]

    # 爆发力：合加速度的变化率（jerk），代表发力建立的快慢
    jerks = []
    for (t0, m0), (t1, m1) in zip(zip(times, magnitudes), zip(times[1:], magnitudes[1:])):
        dt = (t1 - t0) / 1000
        if dt > 0:
            jerks.append(abs(m1 - m0) / dt)

    # 静止：加速度接近 1g 且角速度很小，用来量化犹豫和找点
    still_flags = [abs(m - 1.0) < 0.08 and g < 25 for m, g in zip(magnitudes, gyro)]
    longest_still, current_still = 0, 0
    for flag in still_flags:
        current_still = current_still + 1 if flag else 0
        longest_still = max(longest_still, current_still)

    span_seconds = (times[-1] - times[0]) / 1000 if len(times) > 1 else 0
    deviations = [abs(m - 1.0) for m in magnitudes]
    half = len(deviations) // 2
    first_half = statistics.fmean(deviations[:half]) if half else 0
    second_half = statistics.fmean(deviations[half:]) if half else 0

    return {
        "peaks": peaks,
        "peak_count": len(peaks),
        "cadence_seconds": round(statistics.fmean(intervals), 2) if intervals else None,
        "longest_pause_seconds": round(max(intervals), 2) if intervals else None,
        "gyro_stability_dps": round(statistics.pstdev(gyro), 2) if len(gyro) > 1 else None,
        # 爆发指数：峰值 jerk，单位 g/s
        "peak_jerk_g_s": round(max(jerks), 1) if jerks else None,
        "mean_jerk_g_s": round(statistics.fmean(jerks), 2) if jerks else None,
        "still_ratio": round(sum(still_flags) / len(still_flags), 3),
        "longest_still_seconds": round(longest_still * 0.02, 2),
        "moves_per_minute": round(len(peaks) / span_seconds * 60, 1) if span_seconds > 0 else None,
        # 累计动作量：偏离静止状态的加速度对时间积分
        "motion_energy_gs": round(sum(deviations) * 0.02, 2),
        # 末段衰减：后半段发力强度相对前半段的变化，正数代表变弱
        "fatigue_drop_pct": round((1 - second_half / first_half) * 100, 1) if first_half else None,
        "first_move_seconds": round(peaks[0]["t_ms"] / 1000, 2) if peaks else None,
        "envelope": envelope(magnitudes),
    }


def attempt_analysis(record: dict) -> dict:
    """解析并缓存单次 attempt 的 IMU 推导结果（按文件修改时间失效）。"""
    path = attachment_path(record)
    if not path:
        return {"peaks": [], "peak_count": 0, "cadence_seconds": None,
                "longest_pause_seconds": None, "gyro_stability_dps": None}
    key = (str(path), path.stat().st_mtime)
    if key not in _analysis_cache:
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
            samples = payload.get("samples") or []
        except (json.JSONDecodeError, OSError, UnicodeDecodeError):
            samples = []
        _analysis_cache.clear()  # 只保留最近使用的一批，避免无限增长
        _analysis_cache[key] = analyze_samples(samples)
    return _analysis_cache[key]


def highlight_from_peak(index: int, peak: dict, attempt: dict) -> dict:
    """把 IMU 峰值转成前端的 highlight。时间戳和指标是真的，文案是模板。

    一个 session 里每次 attempt 都有独立的录像和独立的时间轴，所以时间戳是
    **相对本次 attempt** 的，并带上媒体地址，前端才知道该定位到哪一段。
    """
    return {
        "id": f"peak-{index}-{peak['t_ms']}",
        "attemptId": attempt.get("attemptId"),
        "attemptIndex": index,
        "timestampSeconds": round(peak["t_ms"] / 1000, 2),
        "title": f"加速度峰值 {peak['magnitude_g']}g",
        "tag": "爆发时刻",
        "metric": f"{peak['magnitude_g']}g",
        "videoUrl": attempt.get("videoUrl"),
        "audioUrl": attempt.get("audioUrl"),
        "thumbnailUrl": None,   # 没有缩略图生成能力，交给前端用 mock 占位
        "clipUrl": None,        # 没有切片能力，播放整段录像并 seek
    }


def build_attempts(records: list[dict], videos: list[dict]) -> list[dict]:
    """把上传记录和摄像头录像按 attempt_id 配对，并补上 IMU 推导指标。"""
    videos_by_attempt: dict[str, dict] = {}
    for video in videos:
        attempt_id = video.get("attempt_id")
        if attempt_id and attempt_id not in videos_by_attempt:
            videos_by_attempt[attempt_id] = video

    attempts = []
    for record in records:
        imu = record.get("imu") or {}
        analysis = attempt_analysis(record)
        video = videos_by_attempt.get(record.get("attempt_id") or "")
        attempts.append({
            "id": record["id"],
            "attemptId": record.get("attempt_id"),
            "deviceId": record.get("device_id"),
            "uploadedAt": record.get("uploaded_at"),
            "durationSeconds": record.get("duration_seconds") or 0,
            "audioUrl": record.get("audio_url"),
            "videoUrl": video.get("video_url") if video else None,
            "imuUrl": imu.get("url"),
            "imu": {
                "sampleCount": imu.get("sample_count"),
                "effectiveHz": imu.get("effective_hz"),
                "peakAccelG": imu.get("peak_accel_g"),
                "meanAccelG": imu.get("mean_accel_g"),
                "peakGyroDps": imu.get("peak_gyro_dps"),
                "hapticSampleCount": imu.get("haptic_sample_count"),
                "warnings": imu.get("warnings") or [],
            } if imu else None,
            "derived": analysis,
        })
    return attempts


def session_id_for(device_id: str | None, day: str) -> str:
    return f"{(device_id or 'unknown').replace('_', '-')}_{day}"


def pending_recordings(records: list[dict], videos: list[dict]) -> list[dict]:
    """已录完但没有配套上传的录像。

    硬件上传失败时，这些录像是唯一的痕迹。必须暴露出来，否则界面会静默地
    继续显示上一次的数据，让人误以为「复盘永远是第一次」。
    """
    uploaded = {record.get("attempt_id") for record in records if record.get("attempt_id")}
    pending = []
    for video in videos:
        attempt_id = video.get("attempt_id")
        if not attempt_id or attempt_id in uploaded:
            continue
        pending.append({
            "attemptId": attempt_id,
            "deviceId": video.get("device_id"),
            "recordedAt": video.get("started_at"),
            "durationSeconds": video.get("duration_seconds") or 0,
            "videoUrl": video.get("video_url"),
            "stopReason": video.get("stop_reason"),
            "pendingUpload": True,
        })
    pending.sort(key=lambda item: item.get("recordedAt") or "")
    return pending


def latest_metrics(items: list[dict]) -> dict:
    """把最新一次尝试的推导指标提到 session 层，前端可以直接展示。"""
    if not items:
        return {}
    derived = items[-1]["derived"]
    imu = items[-1].get("imu") or {}
    return {
        "peakJerkGs": derived.get("peak_jerk_g_s"),
        "meanJerkGs": derived.get("mean_jerk_g_s"),
        "moveCount": derived.get("peak_count"),
        "movesPerMinute": derived.get("moves_per_minute"),
        "stillRatio": derived.get("still_ratio"),
        "longestStillSeconds": derived.get("longest_still_seconds"),
        "motionEnergyGs": derived.get("motion_energy_gs"),
        "fatigueDropPct": derived.get("fatigue_drop_pct"),
        "firstMoveSeconds": derived.get("first_move_seconds"),
        "peakGyroDps": imu.get("peakGyroDps"),
        "envelope": derived.get("envelope") or [],
    }


def build_sessions(records: list[dict], videos: list[dict]) -> list[dict]:
    """按「device_id + 当天」聚合成 session，attempt 变成 session 内的一次尝试。"""
    attempts = build_attempts(records, videos)
    groups: dict[tuple[str, str], list[dict]] = {}
    for attempt in attempts:
        uploaded = attempt.get("uploadedAt") or ""
        day = uploaded[:10] or "unknown"
        groups.setdefault((attempt.get("deviceId") or "unknown", day), []).append(attempt)

    # 没有上传的录像也要落到对应的 session 里
    waiting: dict[tuple[str, str], list[dict]] = {}
    for item in pending_recordings(records, videos):
        day = (item.get("recordedAt") or "")[:10] or "unknown"
        key = (item.get("deviceId") or "unknown", day)
        waiting.setdefault(key, []).append(item)
        groups.setdefault(key, [])

    sessions = []
    for (device_id, day), items in groups.items():
        items.sort(key=lambda a: a.get("uploadedAt") or "")
        pending = waiting.get((device_id, day), [])
        highlights = []
        for index, attempt in enumerate(items, start=1):
            # 每次尝试各自持有自己的卡点，复盘页要用最新一次，而不是当天第一次
            attempt["highlights"] = [highlight_from_peak(index, peak, attempt)
                                     for peak in attempt["derived"]["peaks"][:3]]
            highlights.extend(attempt["highlights"])
        cadences = [a["derived"]["cadence_seconds"] for a in items
                    if a["derived"]["cadence_seconds"] is not None]
        peaks_g = [a["imu"]["peakAccelG"] for a in items
                   if a.get("imu") and a["imu"].get("peakAccelG") is not None]
        gyro = [a["derived"]["gyro_stability_dps"] for a in items
                if a["derived"]["gyro_stability_dps"] is not None]
        sessions.append({
            "id": session_id_for(device_id, day),
            "date": day,
            "deviceId": device_id,
            "startedAt": items[0].get("uploadedAt") if items else (
                pending[0].get("recordedAt") if pending else None),
            "durationSeconds": round(sum(a["durationSeconds"] for a in items), 2),
            "attemptCount": len(items) + len(pending),
            "uploadedCount": len(items),
            # 录完但没上传的尝试，界面要能提示，不能假装没发生
            "pendingAttempts": pending,
            "pendingCount": len(pending),
            "highlightCount": len(highlights),
            "highlights": highlights,
            "attempts": items,
            # 最新一次尝试单独给出：它的 id 每次上传都会变，前端靠它判断「有新数据」
            "latestAttempt": items[-1] if items else None,
            "latestPendingAttempt": pending[-1] if pending else None,
            "videoUrl": next((a["videoUrl"] for a in reversed(items) if a["videoUrl"]),
                             pending[-1]["videoUrl"] if pending else None),
            # 真实推导出来的客观指标
            "metrics": {
                "peakAccelG": max(peaks_g) if peaks_g else None,
                "cadenceSeconds": round(statistics.fmean(cadences), 2) if cadences else None,
                "gyroStabilityDps": round(statistics.fmean(gyro), 2) if gyro else None,
                "hapticCount": sum((a["imu"] or {}).get("hapticSampleCount") or 0
                                   for a in items),
                **latest_metrics(items),
            },
            # 需要 AI 分析才能得到的字段，一律留空，由前端回退到 mock
            "title": None,
            "score": None,
            "dimensions": None,
            "coachSummary": None,
        })
    sessions.sort(key=lambda s: s.get("startedAt") or "", reverse=True)
    return sessions


def build_dashboard(records: list[dict], videos: list[dict], day: str | None) -> dict:
    """首页 + 我的页共用的一份响应，形状对齐 BACKEND_INTEGRATION.md。"""
    sessions = build_sessions(records, videos)
    selected = day or (sessions[0]["date"] if sessions else date_type.today().isoformat())
    month_prefix = selected[:7]
    month_sessions = [s for s in sessions if s["date"].startswith(month_prefix)]
    total_minutes = round(sum(s["durationSeconds"] for s in sessions) / 60, 1)

    return {
        "selectedDate": selected,
        "user": None,            # 没有用户体系
        "weeklyGoal": {
            "sessionsTarget": None,
            "minutesTarget": None,
            "sessionsCompleted": len(month_sessions),
            "minutesCompleted": round(sum(s["durationSeconds"]
                                          for s in month_sessions) / 60, 1),
            "highlightCount": sum(s["highlightCount"] for s in month_sessions),
        },
        "monthlySummary": {
            "sessionCount": len(month_sessions),
            "completedRoutes": None,
            "completedRoutesChange": None,
            "topGrade": None,
            "dominantGrade": None,
            "gradeMix": None,
            "terrainSkills": None,
        },
        "analysisDays": [
            {"date": s["date"], "hasTraining": True, "score": None, "dimensions": None}
            for s in sorted(month_sessions, key=lambda s: s["date"])
        ],
        "profileSummary": {
            "totalSessions": len(sessions),
            "totalMinutes": total_minutes,
            "averageScore": None,
        },
        "recentSessions": [
            {k: v for k, v in session.items() if k != "attempts"}
            for session in sessions[:20]
        ],
        # 真实设备信号，前端「我的」页的 signals 可以直接用
        "deviceSignals": device_signals(sessions),
    }


def device_signals(sessions: list[dict]) -> dict:
    """给「我的」页那六个 signal 提供真实数值，没有数据的返回 None。"""
    peaks = [s["metrics"]["peakAccelG"] for s in sessions
             if s["metrics"]["peakAccelG"] is not None]
    cadences = [s["metrics"]["cadenceSeconds"] for s in sessions
                if s["metrics"]["cadenceSeconds"] is not None]
    gyro = [s["metrics"]["gyroStabilityDps"] for s in sessions
            if s["metrics"]["gyroStabilityDps"] is not None]
    return {
        "acceleration": round(max(peaks), 2) if peaks else None,
        "cadence": round(statistics.fmean(cadences), 2) if cadences else None,
        "imuStability": round(statistics.fmean(gyro), 2) if gyro else None,
        "hapticCount": sum(s["metrics"]["hapticCount"] for s in sessions),
    }


def find_session(records: list[dict], videos: list[dict], session_id: str) -> dict | None:
    for session in build_sessions(records, videos):
        if session["id"] == session_id:
            return session
    return None
