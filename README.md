# Clip

攀岩训练记录系统。硬件（Seeed XIAO 岩夹）负责采集，本仓库包含接收数据的后端与展示数据的手机端原型。

```text
岩夹硬件 ──HTTP──▶ hardware-receiver ──HTTP──▶ sendsense-main
 录音 + IMU          接收 / 校验 / 推导        手机端界面（React）
                     控制电脑摄像头录像
```

| 目录 | 说明 | 技术栈 |
| --- | --- | --- |
| [`hardware-receiver/`](hardware-receiver/) | 接收硬件上传、控制摄像头录像、推导运动指标、提供只读展示接口 | Python 标准库 + OpenCV + ffmpeg |
| [`sendsense-main/`](sendsense-main/) | 手机端界面原型，展示训练记录与动作复盘 | React 19 + TypeScript + Vite |

## 整体链路

1. 攀爬开始，硬件调用 `POST /api/v1/camera/start`，后端打开电脑摄像头开始录像。
2. 攀爬中，硬件本地采集录音与 50 Hz IMU，不做实时上传。
3. 攀爬结束，硬件调用 `POST /api/v1/camera/stop`，随后用一个 `multipart/form-data` 请求把 WAV 与 IMU JSON 一起上传。
4. 后端校验 IMU（结构见 [`hardware-receiver/upload.json.schema`](hardware-receiver/upload.json.schema)），推导发力峰值、节奏、静止占比等指标。
5. 前端轮询后端，自动显示录像状态，并在上传完成后打开这次的复盘。

拍摄由硬件控制，前端只读状态，不提供开始/停止按钮。

## 快速开始

两个服务分别启动，前端通过 CORS 访问后端。

后端（默认 `:8000`）：

```bash
cd hardware-receiver
pip install -r requirements.txt
cp .env.example .env        # 然后填入自己的 DEVICE_TOKEN
python receiver.py
```

需要 ffmpeg 在 PATH 中（录像编码用），否则 `camera/start` 会返回 `500 ffmpeg_not_found`。

前端（默认 `:5173`）：

```bash
cd sendsense-main
npm install
npm run dev
```

前端会自动把 API 地址推导为 `当前主机名:8000`，本机开发和手机访问局域网都无需额外配置；也可用 `VITE_API_BASE` 显式指定。

后端另外自带一个调试页面（`http://127.0.0.1:8000/`），可以直接查看原始上传、播放录音录像、绘制 IMU 曲线。

## 数据的真实性边界

界面里的数据分两类，做了明确区分：

- **真实**：录音与录像时长、上传时间、IMU 推导出的发力峰值 / 爆发指数 / 动作节奏 / 静止占比 / 姿态波动、卡点时间戳、录像播放。这些标注为「IMU 50Hz 实测」。
- **占位**：六维评分、难度等级、岩馆、教练点评文案、缩略图。这些来自 `sendsense-main/src/mockData.ts`，需要接入姿态分析与语言模型后才能变成真实值。

后端只返回真实可推导的字段，算不出来的返回 `null`，由前端回退到占位数据。后端不可用时前端整体回退，界面不会空白。

## 文档

- [`hardware-receiver/README.md`](hardware-receiver/README.md) — 后端接口、配置项、实现取舍
- [`hardware-receiver/PARTNER_SETUP.md`](hardware-receiver/PARTNER_SETUP.md) — 给硬件同学的对接说明
- [`hardware-receiver/upload.json.schema`](hardware-receiver/upload.json.schema) — IMU 上传数据结构
- [`sendsense-main/BACKEND_INTEGRATION.md`](sendsense-main/BACKEND_INTEGRATION.md) — 前端期望的接口契约
- [`sendsense-main/AGENTS.md`](sendsense-main/AGENTS.md) — 前端原型的设计与运行时约定

## 安全说明

这套服务面向局域网联调，**不适合直接暴露到公网**：

- 全程 HTTP 明文，Token 也是明文传输。
- `POST /api/v1/camera/start` 能通过网络打开运行后端那台电脑的摄像头。
- 读接口没有鉴权，同一局域网内任何人都能列出并播放已上传的录音与录像。

`DEVICE_TOKEN` 只放在本地 `.env`（已被忽略），不要提交。采集到的录音、录像与 IMU 数据同样不入库。

> 这是实验性的教练/风险提示工具，不是经过认证的安全设备。
