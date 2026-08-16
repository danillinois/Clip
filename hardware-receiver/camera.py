"""Webcam recording controlled by HTTP start/stop requests.

OpenCV only captures frames; encoding is delegated to ffmpeg through a pipe so the
result is browser-playable H.264. OpenCV's bundled FFmpeg cannot encode H.264, and
its `mp4v` fallback is MPEG-4 Part 2, which no browser can decode.
"""

import json
import os
import re
import shutil
import subprocess
import threading
import time
from collections import deque
from datetime import datetime
from pathlib import Path

import cv2

ROOT = Path(__file__).resolve().parent
CREATE_NO_WINDOW = 0x08000000


class CameraError(RuntimeError):
    """Raised when the camera or encoder cannot be used as requested."""

    def __init__(self, code: str, status: int = 409, detail: str = "") -> None:
        super().__init__(detail or code)
        self.code = code
        self.status = status
        self.detail = detail


def safe_name(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]", "_", value)[:80] or "attempt"


def video_dir() -> Path:
    directory = ROOT / os.getenv("VIDEO_DIR", "videos")
    directory.mkdir(parents=True, exist_ok=True)
    return directory


def ffmpeg_path() -> str:
    configured = os.getenv("FFMPEG_PATH", "ffmpeg")
    resolved = shutil.which(configured)
    if not resolved:
        raise CameraError("ffmpeg_not_found", 500,
                          f"'{configured}' is not on PATH; set FFMPEG_PATH in .env")
    return resolved


def list_videos() -> list[dict]:
    records = []
    for meta_file in video_dir().glob("*.json"):
        try:
            records.append(json.loads(meta_file.read_text(encoding="utf-8")))
        except (json.JSONDecodeError, OSError):
            continue
    records.sort(key=lambda item: item.get("started_at", ""), reverse=True)
    return records


def measure_fps(capture: "cv2.VideoCapture") -> float:
    """Estimate the real capture rate; the declared value is often wrong on webcams."""
    for _ in range(3):  # 丢掉启动阶段的慢帧，否则会低估帧率
        capture.read()
    started = time.monotonic()
    frames = 0
    for _ in range(8):  # 帧数够估算即可，多读一帧就多等 100ms
        if not capture.read()[0]:
            break
        frames += 1
    elapsed = time.monotonic() - started
    if frames < 2 or elapsed <= 0:
        return 20.0
    return min(max(frames / elapsed, 5.0), 30.0)


def start_encoder(path: Path, size: tuple[int, int], fps: float) -> subprocess.Popen:
    command = [
        ffmpeg_path(), "-hide_banner", "-loglevel", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "bgr24",
        "-s", f"{size[0]}x{size[1]}", "-r", f"{fps:.3f}", "-i", "pipe:0",
        "-an",
        "-c:v", os.getenv("VIDEO_ENCODER", "libx264"),
        "-preset", os.getenv("VIDEO_PRESET", "ultrafast"),
        "-pix_fmt", "yuv420p",          # 浏览器只可靠支持 yuv420p
        "-movflags", "+faststart",      # 索引前置，便于边下边播
        str(path),
    ]
    return subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                            stderr=subprocess.PIPE, creationflags=CREATE_NO_WINDOW)


class CameraRecorder:
    """Records webcam video in a background thread so HTTP requests never block."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._state: dict | None = None
        self._last_record: dict | None = None
        # 打开摄像头 + 估算帧率要一两秒，这期间也要让前端看到「正在启动」
        self._pending: dict | None = None

    @property
    def max_seconds(self) -> int:
        return int(os.getenv("CAMERA_MAX_SECONDS", "600"))

    def start(self, attempt_id: str, device_id: str | None) -> dict:
        with self._lock:
            if (self._thread and self._thread.is_alive()) or self._pending:
                raise CameraError("already_recording")
            # 先登记「正在启动」，让 /camera/status 立刻能报告，而不是等到全部就绪
            self._pending = {
                "attempt_id": attempt_id,
                "device_id": device_id,
                "started_at": datetime.now().isoformat(timespec="seconds"),
            }
            try:
                return self._open(attempt_id, device_id)
            except Exception:
                self._pending = None
                raise

    def _open(self, attempt_id: str, device_id: str | None) -> dict:
        """打开摄像头、估算帧率、拉起编码器。调用方已持有锁并登记了 pending。"""
        ffmpeg_path()  # 先确认编码器可用，避免占用摄像头后才失败
        capture = cv2.VideoCapture(int(os.getenv("CAMERA_INDEX", "0")), cv2.CAP_DSHOW)
        capture.set(cv2.CAP_PROP_FRAME_WIDTH, int(os.getenv("CAMERA_WIDTH", "1280")))
        capture.set(cv2.CAP_PROP_FRAME_HEIGHT, int(os.getenv("CAMERA_HEIGHT", "720")))
        if not capture.isOpened() or not capture.read()[0]:
            capture.release()
            raise CameraError("camera_unavailable", 503,
                              "camera is busy or blocked by Windows privacy settings")
        fps = measure_fps(capture)
        size = (int(capture.get(cv2.CAP_PROP_FRAME_WIDTH)),
                int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT)))
        video_id = f"{safe_name(attempt_id)}_{datetime.now():%Y%m%d_%H%M%S}"
        path = video_dir() / f"{video_id}.mp4"
        try:
            encoder = start_encoder(path, size, fps)
        except OSError as error:
            capture.release()
            raise CameraError("encoder_unavailable", 500, str(error)) from error
        self._state = {
            "video_id": video_id,
            "filename": path.name,
            "attempt_id": attempt_id,
            "device_id": device_id,
            "video_url": f"/api/v1/videos/{video_id}/video",
            "resolution": f"{size[0]}x{size[1]}",
            "declared_fps": round(fps, 2),
            "codec": "h264",
            "started_at": datetime.now().isoformat(timespec="seconds"),
            "max_seconds": self.max_seconds,
        }
        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._record, args=(capture, encoder, dict(self._state), path), daemon=True)
        self._thread.start()
        self._pending = None
        print(f"\nCamera ON  | {video_id} | attempt={attempt_id} | "
              f"{size[0]}x{size[1]} @ {fps:.1f}fps -> h264", flush=True)
        return dict(self._state)

    def _record(self, capture, encoder: subprocess.Popen, state: dict, path: Path) -> None:
        fps = state["declared_fps"]
        errors: deque[str] = deque(maxlen=5)
        stderr_reader = threading.Thread(
            target=lambda: [errors.append(line.decode("utf-8", "replace").strip())
                            for line in encoder.stderr],
            daemon=True)
        stderr_reader.start()

        started = time.monotonic()
        frames = 0
        reason = "stopped"
        last_frame = None
        try:
            while not self._stop_event.is_set():
                if time.monotonic() - started >= self.max_seconds:
                    reason = "max_duration_reached"
                    break
                ok, frame = capture.read()
                if not ok:
                    reason = "camera_disconnected"
                    break
                last_frame = frame
                # 按墙钟时间定速写入：偏快则丢帧，偏慢则补帧，保证回放时长等于真实时长。
                expected = int((time.monotonic() - started) * fps)
                while frames < expected:
                    encoder.stdin.write(frame.tobytes())
                    frames += 1
        except (BrokenPipeError, OSError):
            reason = "encoder_failed"
        finally:
            elapsed = time.monotonic() - started
            try:  # 补齐停止瞬间的尾部空档
                if last_frame is not None and reason != "encoder_failed":
                    while frames < int(elapsed * fps):
                        encoder.stdin.write(last_frame.tobytes())
                        frames += 1
            except (BrokenPipeError, OSError):
                reason = "encoder_failed"
            capture.release()
            # 必须关闭 stdin 并等待 ffmpeg 退出，否则 MP4 索引不会写入，文件无法播放。
            try:
                encoder.stdin.close()
            except OSError:
                pass
            try:
                encoder.wait(timeout=30)
            except subprocess.TimeoutExpired:
                encoder.kill()
                reason = "encoder_timeout"
            stderr_reader.join(timeout=2)
            if encoder.returncode not in (0, None) and reason == "stopped":
                reason = "encoder_failed"
            record = {
                **state,
                "stopped_at": datetime.now().isoformat(timespec="seconds"),
                "stop_reason": reason,
                "frames": frames,
                "duration_seconds": round(elapsed, 2),
                "actual_fps": round(frames / elapsed, 2) if elapsed > 0 else 0,
                "size_bytes": path.stat().st_size if path.exists() else 0,
                "encoder_exit_code": encoder.returncode,
                "encoder_errors": [line for line in errors if line],
            }
            (video_dir() / f"{state['video_id']}.json").write_text(
                json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
            self._last_record = record
            print(f"Camera OFF | {state['video_id']} | {reason} | {frames} frames | "
                  f"{record['duration_seconds']}s | {record['size_bytes']} bytes", flush=True)
            for line in record["encoder_errors"]:
                print(f"  ffmpeg: {line}", flush=True)

    def stop(self) -> dict:
        with self._lock:
            thread, state = self._thread, self._state
            if not thread or not state:
                raise CameraError("not_recording")
            self._stop_event.set()
            thread.join(timeout=40)  # 等 ffmpeg 写完索引
            self._thread = None
            self._state = None
        if thread.is_alive():
            raise CameraError("stop_timeout", 500)
        return self._last_record or state

    def status(self) -> dict:
        pending = self._pending
        if pending:  # 摄像头还在打开中，但对使用者来说已经处于「录制流程」里
            return {"recording": True, "phase": "starting",
                    "elapsed_seconds": 0.0, "max_seconds": self.max_seconds, **pending}
        state = self._state
        if not state or not (self._thread and self._thread.is_alive()):
            return {"recording": False, "phase": "idle", "last_record": self._last_record,
                    "max_seconds": self.max_seconds}
        started = datetime.fromisoformat(state["started_at"])
        return {
            "recording": True,
            "phase": "recording",
            "elapsed_seconds": round((datetime.now() - started).total_seconds(), 1),
            **state,
        }

    def shutdown(self) -> None:
        if self._thread and self._thread.is_alive():
            self._stop_event.set()
            self._thread.join(timeout=40)
