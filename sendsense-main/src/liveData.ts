/**
 * 把 hardware-receiver 后端的真实数据合并进现有 mock 数据。
 *
 * 规则：后端只返回**真实可推导**的字段（时长、IMU 峰值、动作节奏、录像地址等），
 * 需要 AI 分析才能得到的字段（评分、六维、难度、岩馆、教练文案）后端返回 null，
 * 这里一律回退到 `mockData.ts`。后端不可用时整体回退到 mock，界面不会空。
 *
 * 注意：`vite.config.ts` 是受保护文件，不能加 dev 代理，所以这里直接请求
 * 后端的绝对地址，跨域由后端放开。
 */

import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import {
  homeAnalysis as mockHomeAnalysis,
  homeGymDashboards as mockGymDashboards,
  profileData as mockProfileData,
  reviewReport as mockReviewReport,
  sessions as mockSessions,
  type HomeAnalysis,
  type HomeGymDashboard,
  type ProfileData,
  type ReviewReport,
  type TrainingSession,
} from "./mockData";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
// 摄像头状态单独快轮询：它的响应很小，而录像可能只持续几秒
const CAMERA_POLL_MS = 500;
const DASHBOARD_POLL_MS = 2000;

export type LiveHighlight = {
  id: string;
  attemptId: string | null;
  attemptIndex: number;
  timestampSeconds: number;
  title: string;
  tag: string;
  metric: string;
  videoUrl: string | null;
  audioUrl: string | null;
};

export type LiveAttempt = {
  id: string;
  attemptId: string | null;
  uploadedAt: string | null;
  durationSeconds: number;
  videoUrl: string | null;
  highlights: LiveHighlight[];
};

/** 录完但没等到上传的尝试；硬件上传失败时这是唯一痕迹 */
export type PendingAttempt = {
  attemptId: string | null;
  recordedAt: string | null;
  durationSeconds: number;
  videoUrl: string | null;
};

export type LiveSession = {
  id: string;
  date: string;
  /** 当天最新一次尝试；它的 id 每次上传都会变化 */
  latestAttempt: LiveAttempt | null;
  latestPendingAttempt: PendingAttempt | null;
  pendingCount: number;
  uploadedCount: number;
  deviceId: string | null;
  startedAt: string | null;
  durationSeconds: number;
  attemptCount: number;
  highlightCount: number;
  highlights: LiveHighlight[];
  videoUrl: string | null;
  /** 全部由 50Hz 六轴数据实测推导，没有估算或占位 */
  metrics: {
    peakAccelG: number | null;
    cadenceSeconds: number | null;
    gyroStabilityDps: number | null;
    hapticCount: number;
    peakJerkGs?: number | null;
    meanJerkGs?: number | null;
    moveCount?: number | null;
    movesPerMinute?: number | null;
    stillRatio?: number | null;
    longestStillSeconds?: number | null;
    motionEnergyGs?: number | null;
    fatigueDropPct?: number | null;
    firstMoveSeconds?: number | null;
    peakGyroDps?: number | null;
    /** 合加速度包络，固定 64 点，供迷你曲线使用 */
    envelope?: number[];
  };
};

export type Dashboard = {
  selectedDate: string;
  weeklyGoal: { sessionsCompleted: number; minutesCompleted: number; highlightCount: number };
  profileSummary: { totalSessions: number; totalMinutes: number };
  analysisDays: { date: string; hasTraining: boolean }[];
  recentSessions: LiveSession[];
  deviceSignals: {
    acceleration: number | null;
    cadence: number | null;
    imuStability: number | null;
    hapticCount: number;
  };
};

export function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE as string | undefined;
  if (configured) return configured.replace(/\/$/, "");
  if (typeof window === "undefined") return "";
  const { protocol, hostname, port } = window.location;
  if (port === "8000") return ""; // 由后端直接托管时同源
  return `${protocol}//${hostname}:8000`; // vite dev 或手机访问局域网都成立
}

const pad = (value: number) => String(value).padStart(2, "0");

const formatClock = (totalSeconds: number) => {
  const seconds = Math.max(0, Math.round(totalSeconds));
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
};

const monthDayLabel = (isoDate: string) => isoDate.slice(5).replace("-", ".");


/** 训练卡片：日期、时长、卡点数用真实值，评分与六维沿用 mock。 */
function mergeSessions(dashboard: Dashboard): TrainingSession[] {
  if (!dashboard.recentSessions.length) return mockSessions;
  const ascending = [...dashboard.recentSessions].reverse(); // Home 要求按日期升序
  return ascending.map((session, index) => {
    const fallback = mockSessions[index % mockSessions.length];
    return {
      id: session.id,
      date: monthDayLabel(session.date),
      title: fallback.title,
      duration: `${Math.max(1, Math.round(session.durationSeconds / 60))}min`,
      moments: session.highlightCount,
      score: fallback.score,
      metrics: fallback.metrics,
    };
  });
}

/** 日历：真实训练日打标，六维与评分沿用 mock。 */
function mergeHomeAnalysis(dashboard: Dashboard): HomeAnalysis {
  const trainedDates = new Set(
    dashboard.analysisDays.filter((day) => day.hasTraining).map((day) => day.date),
  );
  if (!trainedDates.size) return mockHomeAnalysis;

  const reference = dashboard.selectedDate || [...trainedDates][0];
  const [year, month] = reference.split("-").map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();

  const analysisDays = Array.from({ length: daysInMonth }, (_, offset) => {
    const dayNumber = offset + 1;
    const isoDate = `${year}-${pad(month)}-${pad(dayNumber)}`;
    const fallback = mockHomeAnalysis.analysisDays[offset % mockHomeAnalysis.analysisDays.length];
    return {
      id: `${pad(month)}-${pad(dayNumber)}`,
      month,
      day: pad(dayNumber),
      date: `${pad(month)}.${pad(dayNumber)}`,
      weekday: WEEKDAYS[new Date(year, month - 1, dayNumber).getDay()],
      hasTraining: trainedDates.has(isoDate),
      score: fallback.score,
      dimensions: fallback.dimensions,
    };
  });

  return { ...mockHomeAnalysis, analysisDays, sessions: dashboard.profileSummary.totalSessions };
}

/** 岩馆：结构与难度分布沿用 mock，只把「综合馆」的周统计换成真实值。 */
function mergeGyms(dashboard: Dashboard): HomeGymDashboard[] {
  return mockGymDashboards.map((gym) =>
    gym.id === "all"
      ? {
          ...gym,
          weeklySessions: dashboard.weeklyGoal.sessionsCompleted,
          weeklyHighlights: dashboard.weeklyGoal.highlightCount,
          weeklyMinutes: Math.round(dashboard.weeklyGoal.minutesCompleted),
          visits: dashboard.profileSummary.totalSessions,
          analysis: { ...gym.analysis, sessions: dashboard.profileSummary.totalSessions },
        }
      : gym,
  );
}

/** 「我的」页的身体信号：加速度、节奏、姿态稳定性、触觉次数都换成真实测量值。 */
function mergeProfile(dashboard: Dashboard): ProfileData {
  const { acceleration, cadence, imuStability, hapticCount } = dashboard.deviceSignals;
  const signals = mockProfileData.signals.map((signal) => {
    if (signal.id === "acceleration" && acceleration !== null) {
      return { ...signal, value: acceleration.toFixed(2), note: "来自本次 IMU 实测峰值" };
    }
    if (signal.id === "cadence" && cadence !== null) {
      return { ...signal, value: cadence.toFixed(1), note: "相邻发力峰值的平均间隔" };
    }
    if (signal.id === "imu" && imuStability !== null) {
      return { ...signal, note: `角速度波动 ${imuStability.toFixed(0)} °/s` };
    }
    if (signal.id === "haptic") {
      return { ...signal, note: `记录到 ${hapticCount} 个振动样本` };
    }
    return signal;
  });

  const summary = mockProfileData.summary.map((item) =>
    item.label === "到馆"
      ? { ...item, value: String(dashboard.profileSummary.totalSessions) }
      : item.label === "尝试"
        ? {
            ...item,
            value: String(
              dashboard.recentSessions.reduce((total, session) => total + session.attemptCount, 0),
            ),
          }
        : item,
  );

  return { ...mockProfileData, signals, summary };
}

/** 复盘页：卡点时间戳与指标来自真实 IMU 峰值，分析文案沿用 mock 模板。 */
function mergeReview(dashboard: Dashboard, apiBase: string): LiveReviewReport {
  const session = dashboard.recentSessions[0];
  if (!session) return mockReviewReport;
  // 复盘看的是最新一次尝试，而不是当天第一次
  const attempt = session.latestAttempt;
  const source = attempt?.highlights?.length ? attempt.highlights : session.highlights;
  if (!source.length) return mockReviewReport;

  const highlights = source.slice(0, 3);
  const markers = highlights.map((highlight, index) => {
    const fallback = mockReviewReport.markers[index % mockReviewReport.markers.length];
    return {
      ...fallback,
      id: highlight.id,
      seconds: Math.round(highlight.timestampSeconds),
      timestamp: formatClock(highlight.timestampSeconds),
      endTimestamp: formatClock(highlight.timestampSeconds + 4),
      shortLabel: `卡点 ${index + 1}`,
      title: highlight.title,
      metric: highlight.metric,
      videoUrl: mediaUrl(highlight.videoUrl, apiBase),
      audioUrl: mediaUrl(highlight.audioUrl, apiBase),
      startSeconds: highlight.timestampSeconds,
    };
  });

  const clips = highlights.map((highlight, index) => {
    const fallback = mockReviewReport.clips[index % mockReviewReport.clips.length];
    return {
      id: `clip-${highlight.id}`,
      markerIndex: index,
      timestamp: formatClock(highlight.timestampSeconds),
      title: highlight.title,
      thumbnail: fallback.thumbnail,
    };
  });

  return {
    ...mockReviewReport,
    attempt: session.attemptCount,
    duration: Math.max(
      Math.round(attempt?.durationSeconds ?? session.durationSeconds),
      markers[markers.length - 1].seconds + 2,
    ),
    markers,
    clips,
  };
}


/** 卡点额外带上真实录像地址与精确起点，供复盘页定位播放。 */
export type ReviewMarkerWithMedia = ReviewReport["markers"][number] & {
  videoUrl?: string | null;
  audioUrl?: string | null;
  startSeconds?: number;
};

export type LiveReviewReport = Omit<ReviewReport, "markers"> & {
  markers: ReviewMarkerWithMedia[];
};

/** 摄像头由硬件控制，前端只读状态，不下发开始/停止指令。 */
export type CameraStatus = {
  recording: boolean;
  /** starting 表示摄像头正在打开（约 1–2 秒），recording 表示已在录 */
  phase: "idle" | "starting" | "recording";
  attemptId: string | null;
  elapsedSeconds: number;
  maxSeconds: number | null;
};

export type AuraData = {
  camera: CameraStatus;
  sessions: TrainingSession[];
  homeAnalysis: HomeAnalysis;
  homeGymDashboards: HomeGymDashboard[];
  profileData: ProfileData;
  reviewReport: LiveReviewReport;
  /** "mock" 表示后端不可用，界面完全使用 mock 数据 */
  source: "mock" | "live";
  latestSession: LiveSession | null;
  /** 每次新上传都会变，前端靠它判断「有新数据到达」 */
  latestAttemptId: string | null;
  apiBase: string;
};

const IDLE_CAMERA: CameraStatus = {
  recording: false,
  phase: "idle",
  attemptId: null,
  elapsedSeconds: 0,
  maxSeconds: null,
};

const MOCK_DATA: AuraData = {
  camera: IDLE_CAMERA,
  sessions: mockSessions,
  homeAnalysis: mockHomeAnalysis,
  homeGymDashboards: mockGymDashboards,
  profileData: mockProfileData,
  reviewReport: mockReviewReport,
  source: "mock",
  latestSession: null,
  latestAttemptId: null,
  apiBase: "",
};

export function mergeDashboard(
  dashboard: Dashboard,
  apiBase: string,
  camera: CameraStatus = IDLE_CAMERA,
): AuraData {
  return {
    camera,
    sessions: mergeSessions(dashboard),
    homeAnalysis: mergeHomeAnalysis(dashboard),
    homeGymDashboards: mergeGyms(dashboard),
    profileData: mergeProfile(dashboard),
    reviewReport: mergeReview(dashboard, apiBase),
    source: "live",
    latestSession: dashboard.recentSessions[0] ?? null,
    latestAttemptId: dashboard.recentSessions[0]?.latestAttempt?.id ?? null,
    apiBase,
  };
}

const AuraDataContext = createContext<AuraData>(MOCK_DATA);

export function useAuraData(): AuraData {
  return useContext(AuraDataContext);
}

/** 媒体地址是后端的相对路径，播放时要拼上后端地址。 */
export function mediaUrl(path: string | null | undefined, apiBase: string): string | null {
  if (!path) return null;
  return path.startsWith("http") ? path : `${apiBase}${path}`;
}

export function AuraDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AuraData>(MOCK_DATA);

  useEffect(() => {
    const apiBase = resolveApiBase();
    let cancelled = false;

    let lastDashboard: Dashboard | null = null;
    let lastCamera: CameraStatus = IDLE_CAMERA;

    const loadCamera = async () => {
      try {
        const response = await fetch(`${apiBase}/api/v1/camera/status`, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const raw = await response.json();
        lastCamera = {
          recording: Boolean(raw.recording),
          phase: raw.phase ?? (raw.recording ? "recording" : "idle"),
          attemptId: raw.attempt_id ?? null,
          elapsedSeconds: Number(raw.elapsed_seconds ?? 0),
          maxSeconds: raw.max_seconds ?? null,
        };
        // 状态变化要立刻反映，不必等下一次 dashboard 轮询
        if (!cancelled && lastDashboard) {
          setData(mergeDashboard(lastDashboard, apiBase, lastCamera));
        }
      } catch {
        lastCamera = IDLE_CAMERA;
      }
    };

    const loadDashboard = async () => {
      try {
        const response = await fetch(`${apiBase}/api/v1/dashboard`, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        lastDashboard = (await response.json()) as Dashboard;
        if (!cancelled) setData(mergeDashboard(lastDashboard, apiBase, lastCamera));
      } catch {
        lastDashboard = null;
        if (!cancelled) setData(MOCK_DATA); // 后端没开就安静回退，不影响演示
      }
    };

    void loadDashboard().then(loadCamera);
    const cameraTimer = window.setInterval(loadCamera, CAMERA_POLL_MS);
    const dashboardTimer = window.setInterval(loadDashboard, DASHBOARD_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(cameraTimer);
      window.clearInterval(dashboardTimer);
    };
  }, []);

  return createElement(AuraDataContext.Provider, { value: data }, children);
}
