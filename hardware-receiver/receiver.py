import argparse
import io
import json
import mimetypes
import os
import re
import secrets
import socket
import threading
import time
import wave
from datetime import datetime
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from camera import CameraError, CameraRecorder, list_videos, video_dir
from presentation import build_dashboard, build_sessions, find_session

ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
UPLOAD_PATH = "/api/v1/attempts/upload"
AUDIO_PATTERN = re.compile(r"^/api/v1/attempts/([A-Za-z0-9_.-]+)/audio$")
FILE_PATTERN = re.compile(r"^/api/v1/attempts/([A-Za-z0-9_.-]+)/files/([A-Za-z0-9_.-]+)$")
VIDEO_PATTERN = re.compile(r"^/api/v1/videos/([A-Za-z0-9_.-]+)/video$")
SESSION_PATTERN = re.compile(r"^/api/v1/training-sessions/([A-Za-z0-9_.-]+)$")
TEXT_FIELDS = ("device_id", "attempt_id", "route_id", "duration_ms", "imu_sample_rate_hz")

recorder = CameraRecorder()
events_lock = threading.Lock()  # 多个请求可能并发追加同一个文件


def event_dir() -> Path:
    directory = ROOT / os.getenv("EVENT_DIR", "events")
    directory.mkdir(parents=True, exist_ok=True)
    return directory


def event_file(attempt_id: str) -> Path:
    return event_dir() / f"{safe_name(attempt_id) if attempt_id else '_no_attempt'}.jsonl"


SAMPLE_KEYS = {"t_ms", "ax_g", "ay_g", "az_g", "gx_dps", "gy_dps", "gz_dps", "haptic_active"}


def is_int(value: object) -> bool:
    """JSON 里 true/false 也是 int 的子类，必须显式排除。"""
    return isinstance(value, int) and not isinstance(value, bool)


def summarize_imu(payload: dict) -> tuple[dict, list[str]]:
    """按 upload.json.schema 校验并汇总 IMU 数据。

    只返回摘要，不返回完整 samples：一次上传最多 6000 条样本，接近 1 MB，
    塞进列表接口会让每 3 秒轮询一次的页面不堪重负。
    """
    warnings: list[str] = []
    top_keys = {"device_id", "attempt_id", "sample_rate_hz", "duration_ms", "samples"}
    for key in top_keys:
        if key not in payload:
            warnings.append(f"缺少必填字段 {key}")
    for key in set(payload) - top_keys:
        warnings.append(f"schema 未定义的字段 {key}")

    for key, limit in (("device_id", 64), ("attempt_id", 80)):
        value = payload.get(key)
        if value is not None and not isinstance(value, str):
            warnings.append(f"{key} 应为字符串，实际 {type(value).__name__}")
        elif isinstance(value, str) and not 1 <= len(value) <= limit:
            warnings.append(f"{key} 长度应在 1–{limit}，实际 {len(value)}")

    rate = payload.get("sample_rate_hz")
    if rate != 50:
        warnings.append(f"sample_rate_hz 应为 50，实际 {rate!r}")

    duration = payload.get("duration_ms")
    if not is_int(duration):
        warnings.append(f"duration_ms 应为整数，实际 {duration!r}")
    elif not 0 <= duration <= 120000:
        warnings.append(f"duration_ms 应在 0–120000，实际 {duration}")

    samples = payload.get("samples")
    if not isinstance(samples, list) or not samples:
        warnings.append("samples 缺失或为空")
        return {"sample_count": 0, "warnings": warnings}, warnings
    if len(samples) > 6000:
        warnings.append(f"样本数 {len(samples)} 超过 schema 上限 6000")

    times, magnitudes, gyros, haptic = [], [], [], 0
    counts = {"missing_keys": 0, "extra_keys": 0, "out_of_range": 0,
              "t_out_of_range": 0, "bad_types": 0}
    for sample in samples:
        if not isinstance(sample, dict):
            counts["bad_types"] += 1
            continue
        if SAMPLE_KEYS - set(sample):
            counts["missing_keys"] += 1
        if set(sample) - SAMPLE_KEYS:
            counts["extra_keys"] += 1

        t_ms = sample.get("t_ms")
        if not is_int(t_ms):
            counts["bad_types"] += 1
            t_ms = 0
        elif not 0 <= t_ms <= 120000:
            counts["t_out_of_range"] += 1
        if not isinstance(sample.get("haptic_active"), bool):
            counts["bad_types"] += 1

        accel, gyro = [], []
        for key, bound, target in (("ax_g", 8, accel), ("ay_g", 8, accel), ("az_g", 8, accel),
                                   ("gx_dps", 1000, gyro), ("gy_dps", 1000, gyro),
                                   ("gz_dps", 1000, gyro)):
            value = sample.get(key)
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                counts["bad_types"] += 1
                value = 0.0
            elif abs(value) > bound:
                counts["out_of_range"] += 1
            target.append(float(value))

        times.append(t_ms)
        magnitudes.append(sum(v * v for v in accel) ** 0.5)
        gyros.append(max(abs(v) for v in gyro))
        haptic += 1 if sample.get("haptic_active") else 0

    for key, message in (("missing_keys", "条样本缺少必填字段"),
                         ("extra_keys", "条样本含 schema 未定义的字段"),
                         ("out_of_range", "条样本的加速度或角速度超出量程"),
                         ("t_out_of_range", "条样本的 t_ms 超出 0–120000"),
                         ("bad_types", "条样本存在字段类型错误")):
        if counts[key]:
            warnings.append(f"{counts[key]} {message}")
    # schema 明确要求后端额外校验 t_ms 单调非递减
    monotonic = all(b >= a for a, b in zip(times, times[1:]))
    if not monotonic:
        warnings.append("t_ms 不是单调非递减")

    span_ms = (times[-1] - times[0]) if len(times) > 1 else 0
    return {
        "device_id": payload.get("device_id"),
        "attempt_id": payload.get("attempt_id"),
        "sample_rate_hz": rate,
        "duration_ms": payload.get("duration_ms"),
        "sample_count": len(samples),
        "t_span_ms": span_ms,
        "effective_hz": round((len(times) - 1) / (span_ms / 1000), 2) if span_ms > 0 else None,
        "haptic_sample_count": haptic,
        "peak_accel_g": round(max(magnitudes), 3) if magnitudes else None,
        "mean_accel_g": round(sum(magnitudes) / len(magnitudes), 3) if magnitudes else None,
        "peak_gyro_dps": round(max(gyros), 2) if gyros else None,
        "t_ms_monotonic": monotonic,
        "warnings": warnings,
    }, warnings


def read_events(attempt_id: str, limit: int) -> list[dict]:
    files = [event_file(attempt_id)] if attempt_id else sorted(event_dir().glob("*.jsonl"))
    events = []
    for path in files:
        if not path.is_file():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            try:
                events.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    events.sort(key=lambda item: item.get("received_at", ""))
    return events[-limit:]


def load_env() -> None:
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def local_addresses() -> list[str]:
    """列出本机所有 IPv4 地址；切换网络后不必再手动 ipconfig 查。"""
    addresses = set()
    for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
        addresses.add(info[4][0])
    return sorted(a for a in addresses if not a.startswith("127."))


def upload_dir() -> Path:
    directory = ROOT / os.getenv("UPLOAD_DIR", "uploads")
    directory.mkdir(parents=True, exist_ok=True)
    return directory


def attachment_dir() -> Path:
    """附件单独放子目录，避免和 uploads/*.json 元数据混在一起被当成记录。"""
    directory = upload_dir() / "files"
    directory.mkdir(parents=True, exist_ok=True)
    return directory


def safe_name(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]", "_", value)[:80] or "attempt"


def list_records() -> list[dict]:
    records = []
    for meta_file in upload_dir().glob("*.json"):
        try:
            records.append(json.loads(meta_file.read_text(encoding="utf-8")))
        except (json.JSONDecodeError, OSError):
            continue
    records.sort(key=lambda item: item.get("uploaded_at", ""), reverse=True)
    return records


class ReceiverServer(ThreadingHTTPServer):
    # Windows 下默认的端口重用会让第二个进程静默绑定同一端口，请求随机落到旧进程。
    allow_reuse_address = False
    daemon_threads = True


class ReceiverHandler(BaseHTTPRequestHandler):
    server_version = "WavReceiver/1.0"
    protocol_version = "HTTP/1.1"  # 开启 keep-alive，高频请求不必每次重建 TCP 连接

    def read_body(self, length: int) -> bytes | None:
        """读取请求体；客户端中途卡住时返回 None 并回 408，避免线程被占死。"""
        try:
            return self.rfile.read(length)
        except TimeoutError:
            self.close_connection = True
            self.send_json(408, {"success": False, "error": "request_timeout"})
            return None

    def send_json(self, status: int, payload: dict) -> None:
        self.send_bytes(status, "application/json; charset=utf-8",
                        json.dumps(payload, ensure_ascii=False).encode("utf-8"))

    def send_cors(self) -> None:
        """前端 dev server 是另一个源，而 vite.config.ts 被哈希锁定不能加代理，
        所以跨域必须由后端放开。默认 *，可用 ALLOWED_ORIGIN 收紧。"""
        self.send_header("Access-Control-Allow-Origin", os.getenv("ALLOWED_ORIGIN", "*"))
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, Range")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS")
        self.send_header("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges")

    def send_bytes(self, status: int, content_type: str, body: bytes,
                   extra_headers: dict[str, str] | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_cors()
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path in ("/", "/index.html"):
            page = STATIC_DIR / "index.html"
            if not page.exists():
                self.send_json(404, {"success": False, "error": "page_missing"})
                return
            self.send_bytes(200, "text/html; charset=utf-8", page.read_bytes(),
                            {"Cache-Control": "no-store"})
            return
        if path == "/health":
            self.send_json(200, {"success": True, "service": "wav-receiver"})
            return

        if path == "/api/v1/attempts":
            records = list_records()
            self.send_json(200, {"success": True, "count": len(records), "items": records})
            return
        if path == "/api/v1/videos":
            videos = list_videos()
            self.send_json(200, {"success": True, "count": len(videos), "items": videos})
            return
        if path == "/api/v1/dashboard":
            query = parse_qs(urlparse(self.path).query)
            day = (query.get("date", [""])[0] or "").strip() or None
            self.send_json(200, build_dashboard(list_records(), list_videos(), day))
            return
        if path == "/api/v1/training-sessions":
            sessions = build_sessions(list_records(), list_videos())
            self.send_json(200, {"count": len(sessions), "items": [
                {k: v for k, v in s.items() if k != "attempts"} for s in sessions]})
            return
        session_match = SESSION_PATTERN.match(path)
        if session_match:
            session = find_session(list_records(), list_videos(), session_match.group(1))
            if not session:
                self.send_json(404, {"error": {"code": "SESSION_NOT_FOUND",
                                               "message": "训练记录不存在"}})
                return
            self.send_json(200, session)
            return
        if path == "/api/v1/camera/status":
            self.send_json(200, {"success": True, **recorder.status()})
            return
        if path == "/api/v1/events":
            query = parse_qs(urlparse(self.path).query)
            limit = min(max(int(query.get("limit", ["50"])[0] or 50), 1), 500)
            events = read_events(query.get("attempt_id", [""])[0].strip(), limit)
            self.send_json(200, {"success": True, "count": len(events), "items": events})
            return
        audio_match = AUDIO_PATTERN.match(path)
        if audio_match:
            self.serve_media(upload_dir(), f"{audio_match.group(1)}.wav", "audio/wav")
            return
        file_match = FILE_PATTERN.match(path)
        if file_match:
            name = file_match.group(2)
            guessed = mimetypes.guess_type(name)[0] or "application/octet-stream"
            self.serve_media(attachment_dir(), name, guessed)
            return
        video_match = VIDEO_PATTERN.match(path)
        if video_match:
            self.serve_media(video_dir(), f"{video_match.group(1)}.mp4", "video/mp4")
            return
        self.send_json(404, {"success": False, "error": "not_found"})

    def serve_media(self, directory: Path, name: str, content_type: str) -> None:
        media_file = (directory / name).resolve()
        if directory.resolve() not in media_file.parents or not media_file.is_file():
            self.send_json(404, {"success": False, "error": "record_not_found"})
            return
        total = media_file.stat().st_size
        start, end, status = 0, total - 1, 200
        match = re.match(r"bytes=(\d*)-(\d*)$", self.headers.get("Range", "").strip())
        if match and (match.group(1) or match.group(2)):
            if match.group(1):
                start = int(match.group(1))
                end = min(int(match.group(2)), total - 1) if match.group(2) else total - 1
            else:
                start = max(total - int(match.group(2)), 0)
            if start > end or start >= total:
                self.send_bytes(416, "application/json; charset=utf-8", b"{}",
                                {"Content-Range": f"bytes */{total}"})
                return
            status = 206
        length = end - start + 1
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(length))
        self.send_header("Accept-Ranges", "bytes")
        self.send_cors()  # 前端是另一个源，video/audio 元素也要跨域许可
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{total}")
        self.end_headers()
        if self.command == "HEAD":
            return
        # 只从磁盘读取请求的区间并分块发送，避免把整个录像读进内存。
        try:
            with media_file.open("rb") as handle:
                handle.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = handle.read(min(64 * 1024, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError, TimeoutError):
            # 浏览器拖动进度条时会主动中断上一个请求，属于正常现象。
            # 已发出的 Content-Length 无法兑现，必须关闭连接而不是复用。
            self.close_connection = True

    def do_HEAD(self) -> None:
        self.do_GET()

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]
        if path not in (UPLOAD_PATH, "/api/v1/events",
                        "/api/v1/camera/start", "/api/v1/camera/stop"):
            self.send_json(404, {"success": False, "error": "not_found"})
            return
        expected = os.environ["DEVICE_TOKEN"]
        if not secrets.compare_digest(self.headers.get("Authorization", ""), f"Bearer {expected}"):
            self.send_json(401, {"success": False, "error": "invalid_token"})
            return
        if path == "/api/v1/camera/start":
            self.handle_camera_start()
            return
        if path == "/api/v1/camera/stop":
            self.handle_camera_stop()
            return
        if path == "/api/v1/events":
            self.handle_event()
            return
        content_type = self.headers.get("Content-Type", "")
        if not content_type.lower().startswith("multipart/form-data"):
            self.send_json(415, {"success": False, "error": "multipart_required"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        max_bytes = int(os.getenv("MAX_UPLOAD_BYTES", str(50 * 1024 * 1024)))
        if length <= 0 or length > max_bytes:
            self.send_json(413, {"success": False, "error": "invalid_upload_size"})
            return
        # 计时分成「收字节」和「服务端处理」两段，才能判断慢在网络还是本机
        read_started = time.monotonic()
        body = self.read_body(length)
        if body is None:
            return
        read_seconds = time.monotonic() - read_started
        process_started = time.monotonic()
        message = BytesParser(policy=default).parsebytes(
            f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode() + body
        )
        fields: dict[str, str] = {}
        extra_files: list[tuple[str, str, bytes]] = []
        audio: bytes | None = None
        original_name = "audio.wav"
        if message.is_multipart():
            for part in message.iter_parts():
                name = part.get_param("name", header="content-disposition")
                filename = part.get_filename()
                data = part.get_payload(decode=True) or b""
                if name == "audio":
                    audio = data
                    original_name = filename or original_name
                elif filename:  # 任意附加文件（时间戳 JSON、IMU CSV 等）都保存下来
                    extra_files.append((name or "file", filename, data))
                elif name:
                    fields[name] = data.decode("utf-8", errors="replace")[:200]
        if not audio:
            self.send_json(400, {"success": False, "error": "audio_field_required"})
            return
        try:
            with wave.open(io.BytesIO(audio), "rb") as wav:
                channels, sample_width = wav.getnchannels(), wav.getsampwidth()
                rate, frames = wav.getframerate(), wav.getnframes()
        except (wave.Error, EOFError):
            self.send_json(400, {"success": False, "error": "invalid_wav"})
            return
        directory = upload_dir()
        attempt = safe_name(fields.get("attempt_id") or Path(original_name).stem)
        record_id = f"{attempt}_{datetime.now():%Y%m%d_%H%M%S_%f}"
        (directory / f"{record_id}.wav").write_bytes(audio)
        attachments = []
        imu_summary: dict | None = None
        max_json_bytes = int(os.getenv("MAX_IMU_JSON_BYTES", str(8 * 1024 * 1024)))
        for field_name, filename, data in extra_files:
            stored = f"{record_id}__{safe_name(field_name)}_{safe_name(Path(filename).name)}"
            (attachment_dir() / stored).write_bytes(data)
            entry = {
                "field": field_name,
                "original_filename": filename,
                "filename": stored,
                "size_bytes": len(data),
                "url": f"/api/v1/attempts/{record_id}/files/{stored}",
            }
            if filename.lower().endswith(".json") and len(data) <= max_json_bytes:
                try:
                    parsed = json.loads(data.decode("utf-8"))
                except (json.JSONDecodeError, UnicodeDecodeError) as error:
                    entry["json_error"] = str(error)
                else:
                    if isinstance(parsed, dict) and isinstance(parsed.get("samples"), list):
                        summary, _ = summarize_imu(parsed)
                        summary["url"] = entry["url"]
                        summary["field"] = field_name
                        imu_summary = summary
                        entry["json_omitted"] = True  # 完整样本按需从 url 拉取
                        entry["sample_count"] = summary["sample_count"]
                    elif len(data) <= 8 * 1024:
                        entry["json"] = parsed  # 小 JSON 直接内嵌，页面可即时展示
                    else:
                        entry["json_omitted"] = True
            elif filename.lower().endswith(".json"):
                entry["json_error"] = f"文件超过 {max_json_bytes} 字节，未解析"
            attachments.append(entry)

        record = {
            "id": record_id,
            "filename": f"{record_id}.wav",
            "audio_url": f"/api/v1/attempts/{record_id}/audio",
            "attachments": attachments,
            "imu": imu_summary,
            "ignored_fields": sorted(set(fields) - set(TEXT_FIELDS)),
            "size_bytes": len(audio),
            "duration_seconds": round(frames / rate, 3) if rate else 0,
            "sample_rate_hz": rate,
            "channels": channels,
            "bit_depth": sample_width * 8,
            "client_ip": self.client_address[0],
            "original_filename": original_name,
            "uploaded_at": datetime.now().isoformat(timespec="seconds"),
            "transfer": {
                "request_bytes": length,
                "read_seconds": round(read_seconds, 2),
                "throughput_kbps": round(length * 8 / 1000 / read_seconds, 1)
                if read_seconds > 0 else None,
                "wav_bytes": len(audio),
                "imu_bytes": next((e["size_bytes"] for e in attachments
                                   if e["field"] == "imu"), None),
            },
            **{key: fields.get(key) for key in TEXT_FIELDS},
        }
        if imu_summary:  # 与 WAV 交叉校验，不一致只警告，不影响上传
            if imu_summary.get("attempt_id") and record["attempt_id"] \
                    and imu_summary["attempt_id"] != record["attempt_id"]:
                imu_summary["warnings"].append(
                    f"IMU 内的 attempt_id ({imu_summary['attempt_id']}) 与表单不一致")
            imu_ms = imu_summary.get("duration_ms")
            if isinstance(imu_ms, int) and abs(imu_ms - record["duration_seconds"] * 1000) > 1500:
                imu_summary["warnings"].append(
                    f"IMU duration_ms {imu_ms} 与 WAV 时长 "
                    f"{round(record['duration_seconds'] * 1000)}ms 相差过大")

        (directory / f"{record_id}.json").write_text(
            json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        transfer = record["transfer"]
        print(f"\nWAV received from {record['client_ip']}", flush=True)
        print(f"  transfer: {transfer['request_bytes'] / 1024:.0f} KiB in "
              f"{transfer['read_seconds']}s = {transfer['throughput_kbps']} kbps "
              f"(wav {transfer['wav_bytes'] / 1024:.0f} KiB, "
              f"imu {(transfer['imu_bytes'] or 0) / 1024:.0f} KiB) | "
              f"server {time.monotonic() - process_started:.2f}s", flush=True)
        print(f"  id: {record_id}", flush=True)
        print(f"  device/attempt: {record['device_id']} / {record['attempt_id']}", flush=True)
        print(f"  size: {record['size_bytes']} bytes", flush=True)
        print(f"  audio: {channels}ch, {rate}Hz, {record['bit_depth']}bit, "
              f"{record['duration_seconds']}s", flush=True)
        for entry in attachments:
            print(f"  attachment: {entry['field']} -> {entry['filename']} "
                  f"({entry['size_bytes']} bytes)"
                  f"{' [JSON 解析失败]' if 'json_error' in entry else ''}", flush=True)
        if imu_summary:
            print(f"  imu: {imu_summary['sample_count']} samples, "
                  f"{imu_summary['effective_hz']}Hz, peak {imu_summary['peak_accel_g']}g, "
                  f"haptic {imu_summary['haptic_sample_count']}", flush=True)
            for warning in imu_summary["warnings"]:
                print(f"    warn: {warning}", flush=True)
        if record["ignored_fields"]:
            print(f"  ignored text fields: {record['ignored_fields']}", flush=True)
        self.send_json(200, {"success": True, **record})

    def read_json_body(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return {}
        if length <= 0 or length > 64 * 1024:
            return {}
        body = self.read_body(length)
        if body is None:
            return {}
        try:
            payload = json.loads(body.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return {}
        return payload if isinstance(payload, dict) else {}

    def handle_event(self) -> None:
        if not self.headers.get("Content-Type", "").lower().startswith("application/json"):
            self.send_json(415, {"success": False, "error": "json_required"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        max_bytes = int(os.getenv("MAX_EVENT_BYTES", "65536"))
        if length <= 0:
            self.send_json(400, {"success": False, "error": "empty_body"})
            return
        if length > max_bytes:
            self.send_json(413, {"success": False, "error": "event_too_large",
                                 "max_bytes": max_bytes})
            return
        body = self.read_body(length)
        if body is None:
            return
        try:
            payload = json.loads(body.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            self.send_json(400, {"success": False, "error": "invalid_json",
                                 "detail": str(error)})
            return
        if not isinstance(payload, dict):
            self.send_json(400, {"success": False, "error": "object_required"})
            return
        attempt_id = str(payload.get("attempt_id") or "").strip()
        record = {
            "received_at": datetime.now().isoformat(timespec="milliseconds"),
            "client_ip": self.client_address[0],
            **payload,
            "attempt_id": attempt_id or None,
        }
        destination = event_file(attempt_id)
        line = json.dumps(record, ensure_ascii=False) + "\n"
        with events_lock:  # 追加写入，避免高频上报产生大量小文件
            with destination.open("a", encoding="utf-8") as handle:
                handle.write(line)
        print(f"Event | {record['client_ip']} | attempt={attempt_id or '-'} | "
              f"type={payload.get('type', '-')} | keys={sorted(payload.keys())}", flush=True)
        self.send_json(200, {"success": True, "stored_in": destination.name,
                             "received_at": record["received_at"]})

    def handle_camera_start(self) -> None:
        body = self.read_json_body()
        attempt_id = str(body.get("attempt_id") or "").strip()
        if not attempt_id:
            self.send_json(400, {"success": False, "error": "attempt_id_required"})
            return
        device_id = str(body.get("device_id") or "").strip() or None
        try:
            state = recorder.start(attempt_id, device_id)
        except CameraError as error:
            self.send_json(error.status, {"success": False, "error": error.code})
            return
        self.send_json(200, {"success": True, "recording": True, **state})

    def handle_camera_stop(self) -> None:
        try:
            record = recorder.stop()
        except CameraError as error:
            self.send_json(error.status, {"success": False, "error": error.code})
            return
        self.send_json(200, {"success": True, "recording": False, **record})

    def log_error(self, format: str, *args: object) -> None:
        # 空闲的 keep-alive 连接到点关闭是正常现象，不值得刷屏。
        if "timed out" in (format % args):
            return
        self.log_message(format, *args)

    def log_message(self, format: str, *args: object) -> None:
        print(f"[{datetime.now():%H:%M:%S}] {self.client_address[0]} {format % args}", flush=True)


def main() -> None:
    load_env()
    if not os.getenv("DEVICE_TOKEN"):
        raise SystemExit("DEVICE_TOKEN is missing; create .env from .env.example")
    # 在 load_env() 之后设置：慢连接或半途中断的请求不会永久占用处理线程。
    ReceiverHandler.timeout = int(os.getenv("REQUEST_TIMEOUT_SECONDS", "20"))
    parser = argparse.ArgumentParser(description="Receive WAV uploads and serve a simple page")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    try:
        server = ReceiverServer((args.host, args.port), ReceiverHandler)
    except OSError as error:
        raise SystemExit(f"Port {args.port} is unavailable ({error}). "
                         "Stop the other receiver.py instance first.")
    shown_host = "127.0.0.1" if args.host in ("0.0.0.0", "") else args.host
    print(f"Page:   http://{shown_host}:{args.port}/", flush=True)
    for address in local_addresses():
        print(f"        http://{address}:{args.port}/  <- 硬件和手机用这个", flush=True)
    print(f"Upload: POST {UPLOAD_PATH}", flush=True)
    print("Camera: POST /api/v1/camera/start | POST /api/v1/camera/stop", flush=True)
    print("Events: POST /api/v1/events", flush=True)
    print(f"Socket timeout: {ReceiverHandler.timeout}s | keep-alive: HTTP/1.1", flush=True)
    print(f"Files:  {upload_dir()} | {video_dir()}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping…", flush=True)
    finally:
        recorder.shutdown()
        server.server_close()
        print("Server stopped.", flush=True)


if __name__ == "__main__":
    main()
