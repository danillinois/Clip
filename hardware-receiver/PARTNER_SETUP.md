# 硬件对接信息

> 仅供当前局域网联调，请勿公开 Token。电脑重连 Wi-Fi 后 IP 可能变化，变化后我会同步新地址。

## 网络

- Wi-Fi SSID：未记录在文档中，请单独索取
- 频段：未记录在文档中，请单独索取
- 服务端 IP：未记录在文档中，请单独索取
- 端口：`8000`
- Wi-Fi 密码：未记录在文档中，请单独索取

硬件需接入同一 Wi-Fi，网络不能开启客户端/AP 隔离。

## Base URL 与协议

```text
http://<服务端IP>:8000
```

- 协议是 **HTTP，不是 HTTPS**，请求内容包括 Token 都是明文。
- 下面示例里的 IP 是当前这台电脑的局域网地址，**重连 Wi-Fi 后可能变化**，变了我会同步；建议固件把地址做成可配置项，不要编译进固件。
- 硬件不能用 `127.0.0.1` 或 `localhost`，那指向硬件自己。

## 认证

所有写接口都要带：

```http
Authorization: Bearer <DEVICE_TOKEN>
```

关于这个 Token，需要明确几点：

- **仅用于开发联调**，不是生产凭据。它不会过期，也没有按设备区分。
- 上传、摄像头开关、数据上报**共用同一个 Token**。
- 它能**远程打开我电脑的摄像头**，所以不只是「能传文件」这么简单，请勿转发或提交到仓库。
- 更换方式是改服务端 `.env` 后重启，换了我会通知。
- 走明文 HTTP，只在局域网内使用，不会做公网端口转发。

## 超时约定

- **服务端** socket 超时 20 秒。声明了 `Content-Length` 却迟迟不发完 body，会收到 `408 Request Timeout`，连接随即关闭。
- 支持 HTTP/1.1 keep-alive，连续请求可复用同一个 TCP 连接。
- **设备端**建议超时值：
  - `camera/start`、`camera/stop`、`events` 这类小请求：3 秒。
  - `attempts/upload`：至少 30 秒，文件大或 Wi-Fi 弱时要更长。50 MiB 在 2.4GHz 下可能要几十秒。
- 重试前请先确认上一次是否已经成功，接口目前没有幂等保护。

## 1. 攀爬结束上传 WAV

```http
POST http://<服务端IP>:8000/api/v1/attempts/upload
Content-Type: multipart/form-data
```

- `audio`：WAV 文件，字段名必须是 `audio`，最大 50 MiB
- 可选文本字段：`device_id`、`attempt_id`、`route_id`、`duration_ms`、`imu_sample_rate_hz`
- 建议必带 `attempt_id`，页面靠它把录音和电脑录像配对
- `imu`：IMU JSON 文件，结构见 `upload.json.schema`，**和 WAV 放在同一个请求里一次发送**
- 其他文件分块也会被一并保存，字段名随意，只要是带 `filename` 的文件分块就行
- 未识别的**文本**字段会被忽略，但会在响应的 `ignored_fields` 里回显，方便你确认字段名有没有写错

```cmd
curl.exe -X POST http://<服务端IP>:8000/api/v1/attempts/upload -H "Authorization: Bearer <DEVICE_TOKEN>" -F "audio=@attempt.wav;type=audio/wav" -F "device_id=clip-001" -F "attempt_id=attempt-local-7"
```

完整成功响应（实测，字段固定，未提供的表单字段为 `null`）：

```json
{
  "success": true,
  "id": "attempt-local-7_20260815_161226_354043",
  "filename": "attempt-local-7_20260815_161226_354043.wav",
  "audio_url": "/api/v1/attempts/attempt-local-7_20260815_161226_354043/audio",
  "size_bytes": 32044,
  "duration_seconds": 1.0,
  "sample_rate_hz": 16000,
  "channels": 1,
  "bit_depth": 16,
  "client_ip": "192.168.x.x",
  "original_filename": "attempt.wav",
  "uploaded_at": "2026-08-15T16:12:26",
  "device_id": "clip-001",
  "attempt_id": "attempt-local-7",
  "route_id": "route-3",
  "duration_ms": null,
  "imu_sample_rate_hz": null,
  "ignored_fields": ["battery_pct"],
  "attachments": [
    {
      "field": "timestamps",
      "original_filename": "clip-timestamps.json",
      "filename": "attempt-local-7_20260815_161226_354043__timestamps_clip-timestamps.json",
      "size_bytes": 140,
      "url": "/api/v1/attempts/attempt-local-7_20260815_161226_354043/files/attempt-local-7_20260815_161226_354043__timestamps_clip-timestamps.json",
      "json": {"started_at_ms": 0, "ended_at_ms": 11180}
    }
  ]
}
```

附件可通过 `url` 直接下载。JSON 附件解析失败时不会导致上传失败，只会在该条目上多一个 `json_error` 字段，页面也会标黄提示。

错误响应统一是这个结构：

```json
{"success": false, "error": "invalid_wav"}
```

| 状态码 | error | 含义 |
| --- | --- | --- |
| 401 | `invalid_token` | Token 缺失或错误 |
| 400 | `audio_field_required` | 没有名为 `audio` 的分块 |
| 400 | `invalid_wav` | 内容不是合法 WAV |
| 413 | `invalid_upload_size` | 超过 50 MiB 或 `Content-Length` 为 0 |
| 415 | `multipart_required` | 不是 `multipart/form-data` |
| 408 | `request_timeout` | body 发送中断超过 20 秒 |

时间戳这类信息有两种传法，任选其一：跟着 WAV 一起作为文件分块发（推荐，同一请求原子完成），或者单独调 `POST /api/v1/events` 发 JSON。

## 2. 开始录像（攀爬开始时调用）

```http
POST http://<服务端IP>:8000/api/v1/camera/start
Content-Type: application/json

{"attempt_id": "attempt-local-7", "device_id": "clip-001"}
```

`attempt_id` 必填，且必须与稍后上传 WAV 用的一致。接口立即返回，不会阻塞。

成功响应：

```json
{
  "success": true,
  "recording": true,
  "video_id": "attempt-local-7_20260815_165004",
  "filename": "attempt-local-7_20260815_165004.mp4",
  "attempt_id": "attempt-local-7",
  "device_id": "clip-001",
  "video_url": "/api/v1/videos/attempt-local-7_20260815_165004/video",
  "resolution": "1280x720",
  "declared_fps": 10.2,
  "codec": "h264",
  "started_at": "2026-08-15T16:50:04",
  "max_seconds": 600
}
```

`400 attempt_id_required` 表示没带 `attempt_id`。

**摄像头是全局单例，不是按设备区分的。** 同一时间只能有一路录像，第二台设备调用会直接收到 `409 already_recording`。多设备联调前需要先约定由谁控制。

## 3. 停止录像（攀爬结束时调用）

```http
POST http://<服务端IP>:8000/api/v1/camera/stop
```

成功响应（在 start 的字段基础上追加收尾信息）：

```json
{
  "success": true,
  "recording": false,
  "video_id": "attempt-local-7_20260815_165004",
  "attempt_id": "attempt-local-7",
  "stopped_at": "2026-08-15T16:50:16",
  "stop_reason": "stopped",
  "frames": 124,
  "duration_seconds": 12.22,
  "actual_fps": 10.15,
  "size_bytes": 7015469,
  "encoder_exit_code": 0,
  "encoder_errors": []
}
```

`stop_reason` 可能是 `stopped`、`max_duration_reached`、`camera_disconnected`、`encoder_failed`、`encoder_timeout`。后三种表示录像可能不完整。

错误：`409 already_recording` 已在录像、`409 not_recording` 当前没在录、`503 camera_unavailable` 摄像头被占用或系统禁止访问、`500 ffmpeg_not_found` 服务端缺 ffmpeg。

录像为 H.264 MP4，浏览器可直接播放。录制中的文件不可播放，`stop` 之后才完成。

超过 10 分钟会自动停止并保存，但请正常调用 `stop`。

## 4. 上报结构化数据

```http
POST http://<服务端IP>:8000/api/v1/events
Content-Type: application/json

{"attempt_id": "attempt-local-7", "device_id": "clip-001", "type": "imu_summary",
 "data": {"peak_g": 1.42, "samples": 751}}
```

body 必须是 JSON 对象，字段自由，单条最大 64 KiB。建议带 `attempt_id`，这样数据会和同一次攀爬的录音、录像显示在一起。适合上报统计值、事件、状态、日志。

成功响应：

```json
{"success": true, "stored_in": "attempt-local-7.jsonl", "received_at": "2026-08-15T17:06:49.254"}
```

错误：`415 json_required`、`400 invalid_json`（带 `detail` 指出出错位置）、`400 object_required`（顶层不是对象）、`413 event_too_large`。

### IMU JSON 的处理方式

服务端会解析 `imu` 附件并按 `upload.json.schema` 做校验，结果放在响应的 `imu` 字段里：

```json
{
  "imu": {
    "sample_count": 6000,
    "sample_rate_hz": 50,
    "effective_hz": 50.0,
    "t_span_ms": 119980,
    "duration_ms": 120000,
    "haptic_sample_count": 22,
    "peak_accel_g": 2.098,
    "mean_accel_g": 0.905,
    "peak_gyro_dps": 40.0,
    "t_ms_monotonic": true,
    "warnings": [],
    "url": "/api/v1/attempts/<id>/files/<id>__imu_clip-imu.json"
  }
}
```

**校验不通过不会导致上传失败**，只会在 `warnings` 里列出问题并在页面上标黄，因为 WAV 不能因为 JSON 有瑕疵就丢掉。会检查的项目：

- 五个必填字段是否齐全，是否有 schema 未定义的多余字段
- `sample_rate_hz` 是否为 50
- 样本数是否超过 6000、单条样本字段是否齐全、数值是否超出量程
- `t_ms` 是否单调非递减（schema 明确要求后端额外校验这一项）
- IMU 内的 `attempt_id` 与表单是否一致、`duration_ms` 与实际 WAV 时长是否接近

完整 `samples` **不会**出现在 `/api/v1/attempts` 列表里，只能通过上面的 `url` 单独下载。原因是 6000 条样本约 1 MB，页面每 3 秒轮询一次列表，全量返回会把前端拖垮。实测 1.1 MB 的满载上传处理正常，列表响应仍只有 2.4 KiB。

单个 JSON 附件解析上限 8 MiB（`MAX_IMU_JSON_BYTES`），超过则只存文件不解析。

## 6. 查询（无需 Token）

- `GET /health`
- `GET /api/v1/camera/status`
- `GET /api/v1/attempts`
- `GET /api/v1/videos`
- `GET /api/v1/events?attempt_id=<id>&limit=50`

**这些读接口没有鉴权**，同一 Wi-Fi 下任何人都能列出并播放已上传的录音和录像。演示环境请注意。

## 注意

- 电脑录像只有画面，声音由硬件录制后上传，两者靠 `attempt_id` 对应。
- 网络失败不应影响硬件本地录制，请自行重试上传。
- **所有写接口都没有幂等保护**：上传重试会产生两条录音记录，`events` 重试会产生重复行。如果需要去重，我可以按 `attempt_id` 或你提供的请求 ID 加。
- 服务是单进程本地服务，我的电脑休眠或关机就不可用，不保证长期在线。
