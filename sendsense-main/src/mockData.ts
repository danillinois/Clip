export type TrainingSession = {
  id: string;
  date: string;
  title: string;
  duration: string;
  moments: number;
  score: number;
  metrics: [number, number, number, number, number, number];
};

export type HighlightClip = {
  id: string;
  time: string;
  title: string;
  tag: string;
  thumbnail: string;
};

export type ReviewMarker = {
  id: string;
  seconds: number;
  timestamp: string;
  endTimestamp: string;
  shortLabel: string;
  title: string;
  observation: string;
  reason: string;
  coaching: string;
  metric: string;
  voice?: string;
};

export type ReviewClip = {
  id: string;
  markerIndex: number;
  timestamp: string;
  title: string;
  thumbnail: string;
};

export type ReviewReport = {
  project: string;
  grade: string;
  attempt: number;
  result: string;
  duration: number;
  headline: string;
  subline: string;
  nextTry: string;
  markers: ReviewMarker[];
  clips: ReviewClip[];
};

export type HomeAnalysis = {
  analysisDays: {
    id: string;
    month: number;
    day: string;
    date: string;
    weekday: string;
    hasTraining: boolean;
    score: number;
    dimensions: { label: string; value: number }[];
  }[];
  sessions: number;
  completedMoves: number;
  topGrade: string;
  gradeMix: { grade: string; count: number; value: number }[];
  terrainSkills: { label: string; score: number }[];
};

export type HomeGymDashboard = {
  id: string;
  name: string;
  location: string;
  visits: number;
  weeklySessions: number;
  weeklyHighlights: number;
  weeklyMinutes: number;
  analysis: Pick<HomeAnalysis, "sessions" | "completedMoves" | "topGrade" | "gradeMix" | "terrainSkills"> & {
    attempts: number;
    completedRoutes: number;
    completionRate: number;
    flowScore: number;
    abilityStage: {
      headline: string;
      archetype: string;
      currentGrade: string;
      nextGrade: string;
      progress: number;
      insight: string;
    };
  };
};

export type ProfileData = {
  name: string;
  level: string;
  motto: string;
  personality: { code: string; name: string; caption: string };
  summary: { label: string; value: string }[];
  facts: { label: string; value: string; note: string }[];
  portrait: { label: string; title: string; copy: string; tone: "good" | "focus" | "prefer" }[];
  signals: { id: "context" | "reflection" | "haptic" | "imu" | "acceleration" | "cadence"; label: string; value: string; unit?: string; note: string; score: number }[];
};

// Replace these exports with API query results when the backend is ready.
export const sessions: TrainingSession[] = [
  { id: "session-0901", date: "09.01", title: "基础协调", duration: "28min", moments: 2, score: 83, metrics: [0.84, 0.78, 0.72, 0.86, 0.66, 0.8] },
  { id: "session-0903", date: "09.03", title: "力量稳定性", duration: "16min", moments: 1, score: 81, metrics: [0.76, 0.88, 0.68, 0.75, 0.82, 0.71] },
  { id: "session-0904", date: "09.04", title: "节奏与爆发", duration: "28min", moments: 2, score: 86, metrics: [0.9, 0.86, 0.74, 0.88, 0.78, 0.82] },
];

export const highlights: HighlightClip[] = [
  { id: "clip-0512", time: "05:12", title: "转髋时机很漂亮", tag: "节奏亮点", thumbnail: "/assets/aura/climber-power-moment.png" },
  { id: "clip-1153", time: "11:53", title: "重心再向前一点", tag: "动作建议", thumbnail: "/assets/aura/climber-balance-moment.png" },
];

export const profileData: ProfileData = {
  name: "Ming",
  level: "LEVEL 04",
  motto: "练习，是和身体重新相遇。",
  personality: { code: "BETA", name: "路线解题家", caption: "先看懂，再行动" },
  summary: [
    { label: "到馆", value: "23" },
    { label: "尝试", value: "46" },
    { label: "完成度", value: "61%" },
  ],
  facts: [
    { label: "攀岩经验", value: "2 年", note: "每周 2 次" },
    { label: "难度区间", value: "V2 → V4", note: "舒适区 / 项目线" },
    { label: "身高与臂展", value: "165 / 169", note: "臂展差 +4 cm" },
    { label: "动作习惯", value: "右侧主导", note: "核心稳定 · 柔韧良好" },
  ],
  portrait: [
    { label: "你很擅长", title: "用脚与平衡节省力量", copy: "旗式和高脚动作明显优于同级平均。", tone: "good" },
    { label: "目前卡在", title: "发力前的路线决策", copy: "长停顿多发生在上肢发力后寻找脚点。", tone: "focus" },
    { label: "你可能偏好", title: "技术型垂壁与小角度仰角", copy: "读线和连续重心转移更容易让你进入状态。", tone: "prefer" },
  ],
  signals: [
    { id: "context", label: "攀爬语言偏好", value: "短句指令", note: "习惯说“先看脚”“稳住”", score: 88 },
    { id: "reflection", label: "复盘表达方式", value: "体感型", note: "先描述感受，再寻找原因", score: 82 },
    { id: "haptic", label: "触觉反馈响应", value: "0.24", unit: "s", note: "提示后能快速调整动作", score: 91 },
    { id: "imu", label: "身体运动状态", value: "稳定", note: "横摆幅度控制在 12°", score: 86 },
    { id: "acceleration", label: "加速度峰值", value: "2.8", unit: "g", note: "爆发集中在关键上探", score: 72 },
    { id: "cadence", label: "动作节奏状态", value: "4.6", unit: "s", note: "平均每个动作的间隔", score: 64 },
  ],
};

export const reviewReport: ReviewReport = {
  project: "Blue Project",
  grade: "V4",
  attempt: 3,
  result: "Fall",
  duration: 50,
  headline: "这把有 3 个时刻值得回看",
  subline: "先看发生了什么，再决定下一把只改什么。",
  nextTry: "先看清高右脚，踩稳后再完成左手动作。",
  markers: [
    {
      id: "crux-1",
      seconds: 18,
      timestamp: "00:18",
      endTimestamp: "00:23",
      shortLabel: "卡点 1",
      title: "髋部提前离墙",
      observation: "准备左手上探时，髋部先向外打开，重心离开右脚支撑区。",
      reason: "右脚建立得偏低，身体需要额外用手臂拉住重心。",
      coaching: "先把右脚踩高并压实，再保持右髋靠墙完成左手动作。",
      metric: "HIP 46°",
    },
    {
      id: "crux-2",
      seconds: 31,
      timestamp: "00:31",
      endTimestamp: "00:38",
      shortLabel: "卡点 2",
      title: "脚点搜索造成长停顿",
      observation: "你连续试探两个脚点，动作在中段停顿 7.8 秒。",
      reason: "视线在发力后才开始找脚，脚点决策晚于上肢动作。",
      coaching: "左手发力前先看清高右脚；下一把只验证「先看脚，再动手」。",
      metric: "PAUSE 7.8s",
      voice: "“右脚在哪？”",
    },
    {
      id: "crux-3",
      seconds: 46,
      timestamp: "00:46",
      endTimestamp: "00:50",
      shortLabel: "卡点 3",
      title: "左手动作后重心外移",
      observation: "左手触碰目标点后，右脚脱离，身体向外摆并掉落。",
      reason: "上肢先拉、下肢支撑还未稳定，动作链条发生断点。",
      coaching: "降低出手速度，确认右脚受力后再完成左手锁定。",
      metric: "FALL",
    },
  ],
  clips: [
    { id: "reel-1", markerIndex: 0, timestamp: "00:18", title: "髋部回正的关键一刻", thumbnail: "/assets/aura/climber-camera-session.png" },
    { id: "reel-2", markerIndex: 1, timestamp: "00:31", title: "脚点搜索与长停顿", thumbnail: "/assets/aura/climber-balance-moment.png" },
    { id: "reel-3", markerIndex: 2, timestamp: "00:46", title: "重心外移前的动作", thumbnail: "/assets/aura/climber-power-moment.png" },
    { id: "reel-4", markerIndex: 0, timestamp: "00:21", title: "右脚建立支撑位置", thumbnail: "/assets/aura/climber-camera-session.png" },
  ],
};

export const homeAnalysis: HomeAnalysis = {
  analysisDays: [
    { id: "09-01", month: 9, day: "01", date: "09.01", weekday: "二", hasTraining: true, score: 81, dimensions: [{ label: "技术", value: .84 }, { label: "力量", value: .78 }, { label: "耐力", value: .72 }, { label: "柔韧", value: .79 }, { label: "平衡", value: .86 }, { label: "策略", value: .8 }] },
    { id: "09-02", month: 9, day: "02", date: "09.02", weekday: "三", hasTraining: false, score: 81, dimensions: [{ label: "技术", value: .84 }, { label: "力量", value: .78 }, { label: "耐力", value: .72 }, { label: "柔韧", value: .79 }, { label: "平衡", value: .86 }, { label: "策略", value: .8 }] },
    { id: "09-03", month: 9, day: "03", date: "09.03", weekday: "四", hasTraining: true, score: 82, dimensions: [{ label: "技术", value: .88 }, { label: "力量", value: .82 }, { label: "耐力", value: .73 }, { label: "柔韧", value: .8 }, { label: "平衡", value: .86 }, { label: "策略", value: .82 }] },
    { id: "09-04", month: 9, day: "04", date: "09.04", weekday: "五", hasTraining: true, score: 83, dimensions: [{ label: "技术", value: .92 }, { label: "力量", value: .86 }, { label: "耐力", value: .74 }, { label: "柔韧", value: .8 }, { label: "平衡", value: .88 }, { label: "策略", value: .84 }] },
    { id: "09-05", month: 9, day: "05", date: "09.05", weekday: "六", hasTraining: false, score: 83, dimensions: [{ label: "技术", value: .92 }, { label: "力量", value: .86 }, { label: "耐力", value: .74 }, { label: "柔韧", value: .8 }, { label: "平衡", value: .88 }, { label: "策略", value: .84 }] },
    { id: "09-06", month: 9, day: "06", date: "09.06", weekday: "日", hasTraining: true, score: 84, dimensions: [{ label: "技术", value: .91 }, { label: "力量", value: .88 }, { label: "耐力", value: .78 }, { label: "柔韧", value: .81 }, { label: "平衡", value: .89 }, { label: "策略", value: .85 }] },
    { id: "09-07", month: 9, day: "07", date: "09.07", weekday: "一", hasTraining: false, score: 84, dimensions: [{ label: "技术", value: .91 }, { label: "力量", value: .88 }, { label: "耐力", value: .78 }, { label: "柔韧", value: .81 }, { label: "平衡", value: .89 }, { label: "策略", value: .85 }] },
    { id: "09-08", month: 9, day: "08", date: "09.08", weekday: "二", hasTraining: true, score: 86, dimensions: [{ label: "技术", value: .93 }, { label: "力量", value: .9 }, { label: "耐力", value: .81 }, { label: "柔韧", value: .83 }, { label: "平衡", value: .91 }, { label: "策略", value: .88 }] },
    { id: "09-09", month: 9, day: "09", date: "09.09", weekday: "三", hasTraining: false, score: 86, dimensions: [{ label: "技术", value: .93 }, { label: "力量", value: .9 }, { label: "耐力", value: .81 }, { label: "柔韧", value: .83 }, { label: "平衡", value: .91 }, { label: "策略", value: .88 }] },
    { id: "09-10", month: 9, day: "10", date: "09.10", weekday: "四", hasTraining: true, score: 87, dimensions: [{ label: "技术", value: .94 }, { label: "力量", value: .91 }, { label: "耐力", value: .83 }, { label: "柔韧", value: .85 }, { label: "平衡", value: .92 }, { label: "策略", value: .9 }] },
  ],
  sessions: 10,
  completedMoves: 212,
  topGrade: "V4",
  gradeMix: [
    { grade: "V4", count: 11, value: 22 },
    { grade: "V3", count: 52, value: 82 },
    { grade: "V2", count: 68, value: 100 },
    { grade: "V1", count: 44, value: 68 },
    { grade: "V0", count: 37, value: 58 },
  ],
  terrainSkills: [
    { label: "垂直", score: 4.0 },
    { label: "斜板", score: 3.6 },
    { label: "仰角", score: 3.0 },
    { label: "屋檐", score: 3.0 },
    { label: "综合", score: 3.0 },
  ],
};

// Home gym data is intentionally presentation-ready so the picker can later be
// wired to a gym-performance endpoint without changing the screen components.
export const homeGymDashboards: HomeGymDashboard[] = [
  {
    id: "all",
    name: "综合馆",
    location: "全部训练数据",
    visits: 23,
    weeklySessions: 3,
    weeklyHighlights: 6,
    weeklyMinutes: 88,
    analysis: {
      sessions: homeAnalysis.sessions,
      completedMoves: homeAnalysis.completedMoves,
      topGrade: homeAnalysis.topGrade,
      gradeMix: homeAnalysis.gradeMix,
      terrainSkills: homeAnalysis.terrainSkills,
      attempts: 46,
      completedRoutes: 18,
      completionRate: 61,
      flowScore: 78,
      abilityStage: {
        headline: "稳定解题中",
        archetype: "平衡型 · 舒适区 V4",
        currentGrade: "V4",
        nextGrade: "V5",
        progress: 68,
        insight: "你已在 V4 形成稳定动作模式，下一阶段重点是更早完成脚点决策。",
      },
    },
  },
  {
    id: "flow",
    name: "Flow 岩馆",
    location: "静安店",
    visits: 12,
    weeklySessions: 2,
    weeklyHighlights: 4,
    weeklyMinutes: 62,
    analysis: {
      sessions: 6,
      completedMoves: 118,
      topGrade: "V4",
      gradeMix: [
        { grade: "V4", count: 8, value: 32 },
        { grade: "V3", count: 31, value: 88 },
        { grade: "V2", count: 39, value: 100 },
        { grade: "V1", count: 24, value: 62 },
        { grade: "V0", count: 16, value: 42 },
      ],
      terrainSkills: [
        { label: "垂直", score: 4.3 },
        { label: "斜板", score: 3.8 },
        { label: "仰角", score: 3.2 },
        { label: "屋檐", score: 2.7 },
        { label: "综合", score: 3.5 },
      ],
      attempts: 28,
      completedRoutes: 12,
      completionRate: 64,
      flowScore: 82,
      abilityStage: {
        headline: "稳定解题中",
        archetype: "技术型 · 舒适区 V4",
        currentGrade: "V4",
        nextGrade: "V5",
        progress: 72,
        insight: "你在 Flow 的垂壁线路表现稳定，向 V5 探索时优先减少中段找脚停顿。",
      },
    },
  },
  {
    id: "beta",
    name: "Beta Lab",
    location: "徐汇店",
    visits: 7,
    weeklySessions: 1,
    weeklyHighlights: 2,
    weeklyMinutes: 26,
    analysis: {
      sessions: 3,
      completedMoves: 61,
      topGrade: "V3",
      gradeMix: [
        { grade: "V4", count: 2, value: 14 },
        { grade: "V3", count: 14, value: 72 },
        { grade: "V2", count: 23, value: 100 },
        { grade: "V1", count: 15, value: 66 },
        { grade: "V0", count: 7, value: 34 },
      ],
      terrainSkills: [
        { label: "垂直", score: 3.5 },
        { label: "斜板", score: 4.1 },
        { label: "仰角", score: 2.8 },
        { label: "屋檐", score: 2.5 },
        { label: "综合", score: 3.1 },
      ],
      attempts: 11,
      completedRoutes: 4,
      completionRate: 55,
      flowScore: 76,
      abilityStage: {
        headline: "节奏建立中",
        archetype: "协调型 · 舒适区 V3",
        currentGrade: "V3",
        nextGrade: "V4",
        progress: 56,
        insight: "斜板上的动作衔接正在变得稳定，下一步是把读线提前到离地前完成。",
      },
    },
  },
  {
    id: "up",
    name: "UP Climb",
    location: "浦东店",
    visits: 4,
    weeklySessions: 0,
    weeklyHighlights: 0,
    weeklyMinutes: 0,
    analysis: {
      sessions: 1,
      completedMoves: 33,
      topGrade: "V3",
      gradeMix: [
        { grade: "V4", count: 1, value: 10 },
        { grade: "V3", count: 7, value: 54 },
        { grade: "V2", count: 12, value: 92 },
        { grade: "V1", count: 9, value: 70 },
        { grade: "V0", count: 4, value: 35 },
      ],
      terrainSkills: [
        { label: "垂直", score: 3.1 },
        { label: "斜板", score: 2.9 },
        { label: "仰角", score: 3.6 },
        { label: "屋檐", score: 3.3 },
        { label: "综合", score: 2.8 },
      ],
      attempts: 7,
      completedRoutes: 2,
      completionRate: 43,
      flowScore: 69,
      abilityStage: {
        headline: "场地适应中",
        archetype: "力量型 · 舒适区 V3",
        currentGrade: "V3",
        nextGrade: "V4",
        progress: 41,
        insight: "仰角力量是当前优势，多熟悉脚点风格会让动作链条更完整。",
      },
    },
  },
];
