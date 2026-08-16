"""实时告警判断逻辑。

===============================================================================
                        这里就是唯一需要修改的地方
===============================================================================

要接入 AI 或自定义规则，只改 `analyze_window()` 一个函数：
返回 None 表示安全，返回 `make_alert(...)` 表示需要硬件报警。

外层（receiver.py）已经帮你处理好这些，不必在本文件里重复：

- 请求体校验、`sequence` 回退与重试去重；
- 剔除 `haptic_active=true` 的样本（那些样本混入了硬件自身的振动）；
- 告警冷却（`ALERT_COOLDOWN_SECONDS`，默认 5 秒），避免连续震个不停；
- 生成 `alert.id`、落盘留痕、控制台打印。

注意：本模块在 HTTP 请求线程里同步执行，硬件正在等这个响应。请保持快速，
耗时的模型推理应放到后台线程，这里只读取最新的推理结果。

免责：这是实验性的教练/风险提示信号，不是经过认证的安全系统，漏报必然发生。
"""

import secrets

# 契约约定的振动模式：220ms 开、120ms 关、220ms 开
PATTERN_WARNING = "warning_double_long"


def make_alert(alert_type: str, message: str, level: str = "warning",
               pattern: str = PATTERN_WARNING) -> dict:
    """构造一条符合契约的告警命令。`id` 由硬件用来去重。"""
    return {
        "id": f"alert-{secrets.token_hex(2)}",
        "type": alert_type,
        "level": level,
        "pattern": pattern,
        "message": message,
    }


def analyze_window(window: dict, samples: list[dict]) -> dict | None:
    """判断当前这一小段运动是否需要报警。

    参数
    ----
    window: 本次请求的元信息，含 `device_id`、`attempt_id`、`sequence`、
            `sample_rate_hz`、`window_started_ms`。
    samples: 已剔除 `haptic_active=true` 的样本列表，每条形如
             `{"t_ms": 4250, "ax_g": -0.021, "ay_g": 0.552, "az_g": 0.858,
               "gx_dps": 2.8, "gy_dps": -3.1, "gz_dps": 0.4}`。
             正常一批约 12–13 条，也可能为空（整批都在振动期间）。

    返回
    ----
    None 表示安全；或 `make_alert(...)` 返回的 dict 表示要硬件报警。

    示例：合加速度突变超过阈值就报警（默认不启用，按需打开并用真实数据校准）

        peaks = [
            (s.get("ax_g", 0) ** 2 + s.get("ay_g", 0) ** 2 + s.get("az_g", 0) ** 2) ** 0.5
            for s in samples
        ]
        if peaks and max(peaks) > 2.5:
            return make_alert("unusual_motion", "Unusual motion pattern detected")

    接 AI 时，建议在别处的后台线程里跑推理并把结论写进共享变量，这里只做读取：

        if ai_state.danger_score > 0.8:
            return make_alert("unusual_motion", "AI detected a risky posture")
    """
    return None  # 默认一律返回安全
