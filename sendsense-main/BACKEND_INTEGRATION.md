# AURA 后端对接契约

> 本文件是前后端对接的单一入口。当前页面数据来自 `src/mockData.ts`；后端就绪后，前端按本文接口替换 mock 数据即可，不需要改页面结构。

## 1. 通用约定

- API 前缀：`/api/v1`
- 请求和响应：除视频上传外均为 `application/json; charset=utf-8`
- 时间：ISO 8601，例如 `2026-09-04T10:30:00+08:00`
- 日期：`YYYY-MM-DD`
- 用户身份：正式环境通过 `Authorization: Bearer <token>` 传递；联调阶段可由网关注入固定用户
- 所有数值字段返回数字，不返回带单位的字符串；分钟、秒数和分数的单位写在字段名中
- 资源 URL 可以是同源相对地址或完整 HTTPS 地址

成功响应直接返回业务对象。失败响应统一为：

```json
{
  "error": {
    "code": "INVALID_VIDEO_FORMAT",
    "message": "仅支持 MP4 或 MOV 视频",
    "requestId": "req_01J...",
    "details": null
  }
}
```

建议状态码：`400` 参数错误、`401` 未登录、`403` 无权限、`404` 资源不存在、`409` 状态冲突、`413` 文件过大、`422` 视频无法分析、`429` 请求过频、`500` 服务异常。

## 2. 页面初始化

### `GET /api/v1/dashboard?date=2026-09-04`

首页与“我的”页共用这一份响应，避免首屏发起多个请求。`date` 表示当前选中的分析日期。

```json
{
  "user": {
    "id": "user_001",
    "displayName": "Ming",
    "avatarUrl": null,
    "level": 4,
    "motto": "练习，是和身体重新相遇。"
  },
  "weeklyGoal": {
    "sessionsTarget": 4,
    "minutesTarget": 240,
    "sessionsCompleted": 3,
    "minutesCompleted": 88,
    "highlightCount": 6
  },
  "monthlySummary": {
    "sessionCount": 10,
    "completedRoutes": 212,
    "completedRoutesChange": 18,
    "topGrade": "V4",
    "dominantGrade": "V2",
    "gradeMix": [
      { "grade": "V4", "count": 11 },
      { "grade": "V3", "count": 52 },
      { "grade": "V2", "count": 68 },
      { "grade": "V1", "count": 44 },
      { "grade": "V0", "count": 37 }
    ],
    "terrainSkills": [
      { "key": "vertical", "label": "垂直", "score": 4.0 },
      { "key": "slab", "label": "斜板", "score": 3.6 },
      { "key": "overhang", "label": "仰角", "score": 3.0 },
      { "key": "roof", "label": "屋檐", "score": 3.0 },
      { "key": "overall", "label": "综合", "score": 3.0 }
    ]
  },
  "analysisDays": [
    {
      "date": "2026-09-04",
      "hasTraining": true,
      "score": 83,
      "dimensions": {
        "technique": 92,
        "strength": 86,
        "endurance": 74,
        "flexibility": 80,
        "balance": 88,
        "strategy": 84
      }
    }
  ],
  "profileSummary": {
    "totalSessions": 12,
    "totalMinutes": 252,
    "averageScore": 83
  },
  "recentSessions": [
    {
      "id": "session_0904",
      "startedAt": "2026-09-04T19:30:00+08:00",
      "title": "节奏与爆发",
      "durationSeconds": 1680,
      "highlightCount": 2,
      "score": 86,
      "dimensions": {
        "technique": 90,
        "strength": 86,
        "endurance": 74,
        "flexibility": 88,
        "balance": 78,
        "strategy": 82
      }
    }
  ]
}
```

字段规则：

- 综合分和六维分均为 `0–100` 的整数；前端绘制雷达图时自行除以 `100`
- 墙型能力分为 `0–5`，允许一位小数
- `analysisDays` 建议返回查询日期所在自然月的数据，并按日期升序排列
- `recentSessions` 按 `startedAt` 降序，首屏建议最多返回 20 条
- 无训练日期也应返回最近一次有效能力分；如果从未训练，六维分与综合分返回 `null`

## 3. 保存每周训练目标

### `PUT /api/v1/me/weekly-goal`

请求：

```json
{
  "sessionsTarget": 4,
  "minutesTarget": 240
}
```

校验：`sessionsTarget` 为 `1–7` 的整数；`minutesTarget` 为 `60–420` 的整数且必须是 `30` 的倍数。

响应：

```json
{
  "sessionsTarget": 4,
  "minutesTarget": 240,
  "updatedAt": "2026-09-04T20:00:00+08:00"
}
```

## 4. 上传训练视频并创建分析任务

### `POST /api/v1/training-sessions`

使用 `multipart/form-data`：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `video` | File | 是 | MP4 或 MOV，最长 30 分钟 |
| `recordedAt` | String | 是 | ISO 8601 时间 |
| `source` | String | 是 | `camera` 或 `upload` |
| `timezone` | String | 是 | 例如 `Asia/Shanghai` |

建议限制：文件不超过 2 GB；服务端必须校验实际媒体类型、时长和可解码性，不能只信文件扩展名。

响应 `202 Accepted`：

```json
{
  "sessionId": "session_0904",
  "analysisJobId": "job_0904",
  "status": "queued"
}
```

如果视频较大，生产环境也可改为“申请直传地址 → 上传对象存储 → 创建训练记录”的三步方式；对前端仍建议封装成同一个 `createTrainingSession(video, metadata)` 方法。

## 5. 查询分析进度

### `GET /api/v1/analysis-jobs/{analysisJobId}`

```json
{
  "id": "job_0904",
  "sessionId": "session_0904",
  "status": "processing",
  "progress": 62,
  "stage": "pose_analysis",
  "message": "正在分析动作稳定性",
  "updatedAt": "2026-09-04T20:02:10+08:00"
}
```

`status` 枚举：`queued | uploading | processing | completed | failed`。前端可每 2 秒轮询一次，完成或失败后停止；后续也可平滑替换成 SSE/WebSocket。

失败时额外返回：

```json
{
  "id": "job_0904",
  "sessionId": "session_0904",
  "status": "failed",
  "progress": 100,
  "error": {
    "code": "PERSON_NOT_FULLY_VISIBLE",
    "message": "未能持续识别完整身体，请重新拍摄"
  }
}
```

## 6. 训练分析详情

### `GET /api/v1/training-sessions/{sessionId}`

```json
{
  "id": "session_0904",
  "startedAt": "2026-09-04T19:30:00+08:00",
  "title": "爆发训练",
  "durationSeconds": 1680,
  "status": "completed",
  "videoUrl": "https://cdn.example.com/sessions/session_0904/source.mp4",
  "score": 86,
  "scoreChange": 4,
  "rating": "excellent",
  "dimensions": {
    "technique": 92,
    "strength": 78,
    "endurance": 70,
    "flexibility": 88,
    "balance": 74,
    "strategy": 84
  },
  "coachSummary": {
    "title": "动作更稳，也更有力量了",
    "content": "你的启动速度比上次提升明显。下一次重点留意落地时的重心，身体会更轻盈。"
  },
  "highlights": [
    {
      "id": "clip_0512",
      "timestampSeconds": 312,
      "title": "转髋时机很漂亮",
      "tag": "节奏亮点",
      "thumbnailUrl": "https://cdn.example.com/sessions/session_0904/clip_0512.jpg",
      "clipUrl": "https://cdn.example.com/sessions/session_0904/clip_0512.mp4"
    },
    {
      "id": "clip_1153",
      "timestampSeconds": 713,
      "title": "重心再向前一点",
      "tag": "动作建议",
      "thumbnailUrl": "https://cdn.example.com/sessions/session_0904/clip_1153.jpg",
      "clipUrl": "https://cdn.example.com/sessions/session_0904/clip_1153.mp4"
    }
  ]
}
```

`rating` 枚举建议：`needs_work | fair | good | excellent`，展示文案由前端本地化。尚未分析完成时本接口返回 `409 ANALYSIS_NOT_READY`，并在 `details.analysisJobId` 中带回任务 ID。

## 7. 删除训练记录（后续“管理”功能）

### `DELETE /api/v1/training-sessions/{sessionId}`

成功返回 `204 No Content`。删除应同时清理原视频、缩略图、关键片段及派生分析数据；如采用软删除，资源 URL 必须立即失效。

## 8. 前端字段映射

当前 mock 字段与接口字段的主要差异：

| 当前前端字段 | 接口字段 | 前端转换 |
| --- | --- | --- |
| `session.date` | `startedAt` | 按用户时区格式化为 `MM.DD` |
| `session.duration` | `durationSeconds` | 格式化为分钟 |
| `session.moments` | `highlightCount` | 无 |
| `session.metrics` | `dimensions` | 按固定六维顺序取值并除以 100 |
| `analysisDay.id` | `date` | 直接使用完整日期作为选择 ID |
| `gradeMix.value` | 不需要后端返回 | 前端以最大 `count` 为 100 计算进度条 |
| `highlight.time` | `timestampSeconds` | 格式化为 `mm:ss` |

六维字段固定顺序：`technique` 技术、`strength` 力量、`endurance` 耐力、`flexibility` 柔韧、`balance` 平衡、`strategy` 策略。

## 9. 联调验收清单

- dashboard 在有训练、无训练和新用户三种情况下字段完整
- 所有日期和“本周/本月”统计以用户时区为准
- 保存训练目标后重新请求 dashboard 能得到新值
- MP4、MOV 可上传；超长、损坏、格式伪装的视频返回明确错误
- 分析任务的成功、失败和超时状态都能稳定查询
- 训练详情中的分数、关键片段数量与列表一致
- 用户只能读取、修改和删除自己的训练数据
- 日志中不记录 Bearer Token、原始视频内容或带签名的长期资源 URL

