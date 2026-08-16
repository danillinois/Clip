# 攀爬录音与录像接收服务

单进程、同源服务：硬件上传 WAV，电脑摄像头按接口指令录像，H5 页面按 `attempt_id` 把两者配对展示。页面和 API 同域，无跨域配置。

## 安装与启动

需要 Python 依赖和 ffmpeg（录像编码用）：

```cmd
cd /d D:\projects\kiro\hardware-receiver
pip install -r requirements.txt
ffmpeg -version
python receiver.py
```

ffmpeg 不在 PATH 时，在 `.env` 里用 `FFMPEG_PATH` 指定完整路径。缺少 ffmpeg 时 `camera/start` 会返回 `500 ffmpeg_not_found`，不会占用摄像头。

浏览器打开：

- 本机：`http://127.0.0.1:8000/`
- 同一 Wi-Fi 的其他设备：`http://<服务端IP>:8000/`

`0.0.0.0` 只是监听所有网卡的写法，不能在浏览器里直接访问。端口被占用时启动会直接报错退出，不会静默出现两个实例。按 `Ctrl+C` 停止，退出前会自动结束正在进行的录像。

## 接口

需要 Token（`Authorization: Bearer <DEVICE_TOKEN>`）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/v1/attempts/upload` | `multipart/form-data`，必须含 `audio` WAV 字段 |
| POST | `/api/v1/events` | `application/json`，上报结构化数据 |

| POST | `/api/v1/camera/start` | JSON，必须含 `attempt_id`，可选 `device_id` |
| POST | `/api/v1/camera/stop` | 停止并保存录像 |

无需 Token（供页面读取）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/` | H5 页面 |
| GET | `/health` | 健康检查 |
| GET | `/api/v1/attempts` | 录音列表 |
| GET | `/api/v1/attempts/{id}/audio` | 播放 WAV，支持 Range |
| GET | `/api/v1/attempts/{id}/files/{filename}` | 下载上传附件 |
| GET | `/api/v1/videos` | 录像列表 |
| GET | `/api/v1/videos/{id}/video` | 播放 MP4，支持 Range |
| GET | `/api/v1/camera/status` | 是否正在录像及已录秒数 |
| GET | `/api/v1/events` | 结构化数据，支持 `attempt_id` 和 `limit` |

WAV 存在 `uploads/`，录像存在 `videos/`，各自附带一份同名 JSON 元数据。

## 上传附件

`/api/v1/attempts/upload` 除 `audio` 外，**任意带文件名的分块都会被保存**，用于接收硬件的时间戳 JSON、IMU CSV 等。

- 附件存在 `uploads/files/`，文件名前缀是所属记录 ID。放子目录是为了避免被 `uploads/*.json` 的元数据扫描误当成记录。
- `.json` 且不超过 256 KiB 的附件会被解析进元数据的 `attachments[].json`，页面直接展示内容；解析失败只记 `json_error`，不影响上传成功。
- 下载：`GET /api/v1/attempts/{id}/files/{filename}`，MIME 类型按扩展名推断，支持 Range。
- 未识别的**文本**字段仍然忽略，但会在响应和元数据的 `ignored_fields` 里回显，页面上标黄提示，避免字段名写错却静默丢失。

## 结构化数据接口

```http
POST /api/v1/events
Content-Type: application/json

{"attempt_id": "attempt-local-7", "type": "imu_summary", "data": {"peak_g": 1.42}}
```

body 必须是 JSON 对象，字段不限，服务端会原样保存并补上 `received_at` 和 `client_ip`。`attempt_id` 可选，填了页面就会把这条数据和同一次攀爬的录音、录像显示在一张卡片里。

按 `attempt_id` 追加写入 `events/{attempt_id}.jsonl`，一行一条，适合高频上报；没有 `attempt_id` 的进 `_no_attempt.jsonl`。文件名会做字符清洗，不会被 `../` 写到目录外。

查询：`GET /api/v1/events?attempt_id=attempt-local-7&limit=50`，默认 50 条，最多 500 条，按时间正序返回最新的若干条。

错误：`415 json_required` 不是 JSON、`400 invalid_json` 解析失败（含具体位置）、`400 object_required` 顶层不是对象、`413 event_too_large` 超过 `MAX_EVENT_BYTES`（默认 64 KiB）。

注意查询是把整个 jsonl 读进内存再取尾部，长时间高频上报后会变慢，需要时应改为按行倒读或换 SQLite。

## 摄像头行为

`start` 立即返回，录制在后台线程进行，不影响 WAV 上传和页面访问。`attempt_id` 是必填项，页面靠它把录像和硬件录音归到同一条记录。

- 重复 `start` 返回 `409 already_recording`；未录像时 `stop` 返回 `409 not_recording`。
- 摄像头被其他程序占用或系统禁止访问时返回 `503 camera_unavailable`。
- 达到 `CAMERA_MAX_SECONDS`（默认 600 秒）自动停止并保存，避免忘记调用 `stop` 写满磁盘。
- 写入按墙钟时间定速，回放时长与真实时长基本一致（实测 12.22 秒录制、12.18 秒回放）。
- 录像只有画面没有声音，声音由硬件录制后上传；两者是独立时钟，对齐依据是 `attempt_id` 和时间戳。
- 720p 约每分钟 35 MB，10 分钟约 350 MB。

## 为什么用 ffmpeg 编码

OpenCV 只负责采集，编码交给 ffmpeg 管道输出 H.264（`yuv420p`、Constrained Baseline、`+faststart`）。

OpenCV 自带的 FFmpeg 不含 H.264 编码器，它的 `mp4v` 回退是 MPEG-4 Part 2，**没有任何浏览器能解码**，页面上表现为一直转圈。VP8/WebM 浏览器支持，但实测 720p 真实画面只有 2.4 fps，跟不上采集。所以走 ffmpeg 是唯一能同时满足「720p、实时、浏览器能播」的方案。

`stop` 时会关闭 ffmpeg 的 stdin 并等它退出，MP4 索引在这一步写入，因此录制中的文件不能播放，元数据也是收尾时才写。

## 超时与连接

`REQUEST_TIMEOUT_SECONDS`（默认 20 秒）是 socket 超时。客户端声明了 `Content-Length` 却不发完 body 时，服务端返回 `408 request_timeout` 并关闭连接，处理线程不会被占死。超时是按每次读取计算的，因此上传只要持续有数据就不会被中断。

`protocol_version` 为 HTTP/1.1，支持 keep-alive。媒体响应中途被浏览器中断时会主动关闭连接，因为已声明的 `Content-Length` 无法兑现，不能复用。

## IMU JSON

硬件在攀爬结束后用 `imu` 字段和 WAV 一起上传，结构见 `upload.json.schema`。服务端会解析并按 schema 校验，结果写进元数据的 `imu` 字段：样本数、实测频率、时间跨度、振动样本数、加速度与角速度峰值、`t_ms` 单调性，以及 `warnings` 列表。

校验失败不会让上传失败，只记 `warnings` 并在页面标黄。除 schema 本身的约束外，还会交叉校验 IMU 内的 `attempt_id` 与表单是否一致、`duration_ms` 与实际 WAV 时长是否接近。

**完整 `samples` 不进列表接口**，只能通过 `attachments[].url` 单独下载。6000 条样本约 1 MB，而页面每 3 秒轮询一次列表。页面上的「绘制 IMU 曲线」按钮才会按需拉取完整数据，画出合加速度曲线并把振动区间标红。

解析上限 `MAX_IMU_JSON_BYTES`（默认 8 MiB），超过则只存文件不解析。

## 已移除的接口

`POST /api/v1/realtime/analyze` 已删除，返回 404。服务端没有向硬件下发告警的通道。若要恢复，判断逻辑的入口仍保留在 `analysis.py`。

`analysis.py` 保留了当时的判断入口 `analyze_window()`，目前没有任何调用方。要恢复实时告警，需要把接口重新接上；不打算恢复的话可以直接删掉这个文件。

## 配置

`.env` 可调项：`DEVICE_TOKEN`、`MAX_UPLOAD_BYTES`、`MAX_EVENT_BYTES`、`MAX_IMU_JSON_BYTES`、`REQUEST_TIMEOUT_SECONDS`、`UPLOAD_DIR`、`VIDEO_DIR`、`EVENT_DIR`、`CAMERA_INDEX`、`CAMERA_WIDTH`、`CAMERA_HEIGHT`、`CAMERA_MAX_SECONDS`、`FFMPEG_PATH`、`VIDEO_ENCODER`、`VIDEO_PRESET`。

`VIDEO_ENCODER` 默认 `libx264`（CPU）。这台机器还可用 `h264_qsv`、`h264_nvenc`、`h264_amf` 硬件编码，CPU 吃紧时可以换。

## 本机自测

```cmd
python -c "import wave,struct,math; w=wave.open('test.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes(b''.join(struct.pack('<h', int(12000*math.sin(i*0.05))) for i in range(16000))); w.close()"
curl.exe -X POST http://127.0.0.1:8000/api/v1/attempts/upload -H "Authorization: Bearer %DEVICE_TOKEN%" -F "audio=@test.wav;type=audio/wav" -F "device_id=clip-001" -F "attempt_id=attempt-local-7"
```

摄像头（PowerShell 对内联 JSON 的转义不可靠，建议用文件传 body）：

```cmd
echo {"attempt_id":"attempt-local-7","device_id":"clip-001"} > body.json
curl.exe -X POST http://127.0.0.1:8000/api/v1/camera/start -H "Authorization: Bearer %DEVICE_TOKEN%" -H "Content-Type: application/json" --data "@body.json"
curl.exe -X POST http://127.0.0.1:8000/api/v1/camera/stop -H "Authorization: Bearer %DEVICE_TOKEN%"
```

## 安全说明

`/api/v1/camera/start` 能被网络请求远程打开本机摄像头。Token 目前与上传共用，且 HTTP 明文传输，请只在局域网使用，不要做端口转发到公网。页面刻意不放开关按钮，避免把 Token 写进前端。现场录像会拍到他人，需要事先告知。`.env`、`uploads/`、`videos/` 已在 `.gitignore` 中。
