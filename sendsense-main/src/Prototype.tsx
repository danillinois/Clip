import { useEffect, useRef, useState } from "react";
import {
  ActivityLogIcon, ArrowLeftIcon, CameraIcon, ChatBubbleIcon, CheckIcon, Cross1Icon, FileIcon,
  ChevronDownIcon, EnterFullScreenIcon, HomeIcon, MagicWandIcon, MinusIcon, PauseIcon, Pencil1Icon, PersonIcon, PlayIcon,
  PlusIcon, RocketIcon, Share1Icon, SpeakerLoudIcon, LapTimerIcon, LightningBoltIcon, UploadIcon,
} from "@radix-ui/react-icons";
import { Carousel, MobileScroll } from "./mobile";
import { AuraDataProvider, useAuraData } from "./liveData";
import type { HomeAnalysis, TrainingSession } from "./mockData";

type Tab = "home" | "create" | "profile";
type Screen = Tab | "result" | "goal";
type WeeklyGoal = { sessions: number; minutes: number };

function ClimberIcon({ width = 21, height = 21 }: { width?: number; height?: number }) {
  return (
    <svg width={width} height={height} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11.75" cy="4.5" r="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10.8 7 8.4 11.8m2.4-4.8 4.1 2.7 3.2-3.8M8.4 11.8l3.4 3.1 3.7 4.1M8.4 11.8 5.7 17.7 2.8 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m8.7 8.5-3.6-.8-2.2-2.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="2.4" cy="3.4" r="1.15" fill="currentColor" />
      <circle cx="19.4" cy="4.4" r="1.15" fill="currentColor" />
      <circle cx="16.8" cy="20.3" r="1.15" fill="currentColor" />
      <circle cx="1.8" cy="18.2" r="1.15" fill="currentColor" />
    </svg>
  );
}

function ProgressOrb({ currentMinutes, targetMinutes }: { currentMinutes: number; targetMinutes: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = 2;
    canvas.width = 136 * dpr;
    canvas.height = 136 * dpr;
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineWidth = 11;
    ctx.strokeStyle = "rgba(255,255,255,.16)";
    ctx.beginPath();
    ctx.arc(68, 68, 55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#ff792e";
    ctx.beginPath();
    ctx.arc(68, 68, 55, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(currentMinutes / targetMinutes, 1));
    ctx.stroke();
  }, [currentMinutes, targetMinutes]);
  return (
    <div className="progress-orb" aria-label={`本周已完成 ${currentMinutes} 分钟，共 ${targetMinutes} 分钟`}>
      <canvas ref={ref} aria-hidden="true" />
      <div className="orb-copy"><strong>{currentMinutes}</strong><span>/ {targetMinutes} min</span></div>
    </div>
  );
}

function RadarChart() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = 2;
    canvas.width = 310 * dpr;
    canvas.height = 250 * dpr;
    ctx.scale(dpr, dpr);
    const cx = 155, cy = 120, radius = 76, axes = 6;
    const values = [0.92, 0.78, 0.7, 0.88, 0.74, 0.84];
    const point = (i: number, scale: number) => {
      const angle = -Math.PI / 2 + (Math.PI * 2 * i) / axes;
      return [cx + Math.cos(angle) * radius * scale, cy + Math.sin(angle) * radius * scale];
    };
    ctx.lineWidth = 1;
    [0.33, 0.66, 1].forEach((scale) => {
      ctx.beginPath();
      for (let i = 0; i < axes; i += 1) {
        const [x, y] = point(i, scale);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = "rgba(17,24,39,.12)";
      ctx.stroke();
    });
    for (let i = 0; i < axes; i += 1) {
      const [x, y] = point(i, 1);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y);
      ctx.strokeStyle = "rgba(17,24,39,.065)"; ctx.stroke();
    }
    ctx.beginPath();
    values.forEach((value, i) => {
      const [x, y] = point(i, value);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath(); ctx.fillStyle = "rgba(255,121,46,.22)"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "#ff792e"; ctx.stroke();
    values.forEach((value, i) => {
      const [x, y] = point(i, value);
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffad75"; ctx.fill();
    });
  }, []);
  return <canvas className="radar-canvas" ref={ref} aria-label="综合能力雷达图，综合得分 86" />;
}

function HomeRadar({ dimensions, score }: { dimensions: { label: string; value: number }[]; score: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = 2;
    const width = 320, height = 258, cx = 160, cy = 132, radius = 82, axes = 6;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    const point = (index: number, scale: number, pointRadius = radius) => {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / axes;
      return [cx + Math.cos(angle) * pointRadius * scale, cy + Math.sin(angle) * pointRadius * scale] as const;
    };

    [0.25, 0.5, 0.75, 1].forEach((scale) => {
      ctx.beginPath();
      for (let index = 0; index < axes; index += 1) {
        const [x, y] = point(index, scale);
        index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = scale === 1 ? "rgba(13,13,14,.16)" : "rgba(13,13,14,.08)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    for (let index = 0; index < axes; index += 1) {
      const [x, y] = point(index, 1);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y);
      ctx.strokeStyle = "rgba(13,13,14,.065)"; ctx.stroke();
    }

    ctx.beginPath();
    dimensions.forEach((dimension, index) => {
      const [x, y] = point(index, dimension.value);
      index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = "rgba(255,121,46,.18)";
    ctx.fill();
    ctx.strokeStyle = "#ff792e";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    dimensions.forEach((dimension, index) => {
      const [x, y] = point(index, dimension.value);
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#ff792e"; ctx.fill();

      const [labelX, labelY] = point(index, 1, 111);
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / axes;
      ctx.font = '700 12px Roboto, "PingFang SC", sans-serif';
      ctx.fillStyle = "#667085";
      ctx.textAlign = Math.cos(angle) > .2 ? "left" : Math.cos(angle) < -.2 ? "right" : "center";
      ctx.textBaseline = Math.sin(angle) > .2 ? "top" : Math.sin(angle) < -.2 ? "bottom" : "middle";
      ctx.fillText(dimension.label, labelX, labelY);
    });

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#101318";
    ctx.font = "900 34px Roboto, sans-serif";
    ctx.fillText(String(score), cx, cy - 4);
    ctx.fillStyle = "#667085";
    ctx.font = '600 12px Roboto, "PingFang SC", sans-serif';
    ctx.fillText("综合", cx, cy + 23);
  }, [dimensions, score]);

  return <canvas className="home-radar-canvas" ref={ref} aria-label={`六维能力雷达图，综合得分 ${score}`} />;
}

function TerrainRadar({ skills }: { skills: { label: string; score: number }[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = 2;
    const width = 154, height = 154, cx = 77, cy = 78, radius = 42, axes = 5;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    const point = (index: number, scale: number, pointRadius = radius) => {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / axes;
      return [cx + Math.cos(angle) * pointRadius * scale, cy + Math.sin(angle) * pointRadius * scale] as const;
    };

    [0.25, 0.5, 0.75, 1].forEach((scale) => {
      ctx.beginPath();
      for (let index = 0; index < axes; index += 1) {
        const [x, y] = point(index, scale);
        index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = scale === 1 ? "rgba(13,13,14,.14)" : "rgba(13,13,14,.07)";
      ctx.lineWidth = 1; ctx.stroke();
    });

    skills.forEach((_, index) => {
      const [x, y] = point(index, 1);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y);
      ctx.strokeStyle = "rgba(13,13,14,.055)"; ctx.stroke();
    });

    ctx.beginPath();
    skills.forEach((skill, index) => {
      const [x, y] = point(index, skill.score / 5);
      index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = "rgba(255,121,46,.18)"; ctx.fill();
    ctx.strokeStyle = "#ff792e"; ctx.lineWidth = 2; ctx.stroke();

    skills.forEach((skill, index) => {
      const [x, y] = point(index, skill.score / 5);
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#ff792e"; ctx.fill();
      const [labelX, labelY] = point(index, 1, 52);
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / axes;
      ctx.font = '700 12px Roboto, "PingFang SC", sans-serif';
      ctx.fillStyle = "#667085";
      ctx.textAlign = Math.cos(angle) > .25 ? "left" : Math.cos(angle) < -.25 ? "right" : "center";
      ctx.textBaseline = Math.sin(angle) > .25 ? "top" : Math.sin(angle) < -.25 ? "bottom" : "middle";
      ctx.fillText(skill.label, labelX, labelY);
    });
  }, [skills]);

  return <canvas className="terrain-radar-canvas" ref={ref} aria-label="墙型能力五维雷达图" />;
}

function MiniRadar({ values, score }: { values: number[]; score: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = 2;
    const width = 132, height = 104, cx = 66, cy = 52, radius = 38, axes = 6;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    const point = (index: number, scale: number) => {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / axes;
      return [cx + Math.cos(angle) * radius * scale, cy + Math.sin(angle) * radius * scale];
    };
    [0.5, 1].forEach((scale) => {
      ctx.beginPath();
      for (let index = 0; index < axes; index += 1) {
        const [x, y] = point(index, scale);
        index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = "rgba(16,19,24,.12)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    for (let index = 0; index < axes; index += 1) {
      const [x, y] = point(index, 1);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y);
      ctx.strokeStyle = "rgba(16,19,24,.06)"; ctx.stroke();
    }
    ctx.beginPath();
    values.forEach((value, index) => {
      const [x, y] = point(index, value);
      index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = "rgba(255,121,46,.22)"; ctx.fill();
    ctx.strokeStyle = "#ff792e"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#101318";
    ctx.font = "500 14px Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(score), cx, cy + 1);
  }, [score, values]);
  return <canvas ref={ref} width={132} height={104} aria-label={`能力六边形数据图，综合得分 ${score}`} />;
}

function RecentSessionCard({ session, index, onOpen }: { session: TrainingSession; index: number; onOpen: () => void }) {
  return (
    <button className="session-card session-card-report" onClick={onOpen}>
      <span className="session-report-copy">
        <span className="session-index">第 {String(index + 1).padStart(2, "0")} 次</span>
        <strong className="session-date">{session.date}</strong>
        <span className="session-meta"><span>时长</span><b>{session.duration}</b></span>
        <span className="session-meta"><span>卡点</span><b>{session.moments} 处</b></span>
      </span>
      <span className="session-radar"><MiniRadar values={session.metrics} score={session.score} /></span>
    </button>
  );
}

function BottomNav({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  const items = [
    { key: "home" as Tab, label: "首页", icon: HomeIcon },
    { key: "create" as Tab, label: "上墙", icon: ClimberIcon },
    { key: "profile" as Tab, label: "我的", icon: PersonIcon },
  ];
  return (
    <nav className="bottom-nav" aria-label="主导航">
      {items.map(({ key, label, icon: Icon }) => (
        <button key={key} className={active === key ? "nav-item active" : "nav-item"} onClick={() => onChange(key)}>
          <Icon width={21} height={21} /><span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

function HomeScreen({ openResult, openGoalSettings, weeklyGoal, selectedDayId, onSelectDay, selectedGymId, onSelectGym }: { openResult: () => void; openGoalSettings: () => void; weeklyGoal: WeeklyGoal; selectedDayId: string; onSelectDay: (dayId: string) => void; selectedGymId: string; onSelectGym: (gymId: string) => void }) {
  const { homeAnalysis, homeGymDashboards, sessions } = useAuraData();
  const [gymPickerOpen, setGymPickerOpen] = useState(false);
  const selectedDay = homeAnalysis.analysisDays.find((day) => day.id === selectedDayId) ?? homeAnalysis.analysisDays[0];
  const selectedGym = homeGymDashboards.find((gym) => gym.id === selectedGymId) ?? homeGymDashboards[0];
  const gymAnalysis = selectedGym.analysis;
  const strongestTerrain = [...gymAnalysis.terrainSkills].sort((a, b) => b.score - a.score)[0];
  const dimensionValue = (label: string) => selectedDay.dimensions.find((dimension) => dimension.label === label)?.value ?? .75;
  const abilityTraits = [
    { label: "脚步效率", value: Math.round((dimensionValue("技术") + dimensionValue("平衡")) * 50), note: "身体最信任的能力" },
    { label: "重心控制", value: Math.round((dimensionValue("平衡") + dimensionValue("柔韧")) * 50), note: "高脚与旗式更自然" },
    { label: "动作流畅", value: gymAnalysis.flowScore, note: "正在形成个人节奏" },
    { label: "路线阅读", value: Math.round(dimensionValue("策略") * 100), note: "下一阶段的重点" },
  ].map((trait) => ({ ...trait, status: trait.value >= 90 ? "突出" : trait.value >= 85 ? "有优势" : trait.value >= 78 ? "稳定" : "提升中" }));
  const stageSteps = ["V1", "V2", "V3", "V4", "V5", "V6"];
  return (
    <MobileScroll className="app-screen">
      <main className="screen-content home-screen">
        <div className="home-atmosphere" aria-hidden="true">
          <img src="/assets/aura/climber-camera-session.png" alt="" draggable={false} />
        </div>
        <header className={gymPickerOpen ? "hero-header gym-picker-open" : "hero-header"}>
          {gymPickerOpen && <button className="gym-picker-scrim" aria-label="关闭岩馆选择" onClick={() => setGymPickerOpen(false)} />}
          <div className="gym-picker-wrap">
            <button className="gym-picker-trigger" onClick={() => setGymPickerOpen((open) => !open)} aria-haspopup="menu" aria-expanded={gymPickerOpen}>
              <span>{selectedGym.name}</span><ChevronDownIcon aria-hidden="true" />
            </button>
            {selectedGym.id !== "all" && <span className="gym-picker-context">{selectedGym.location} · 到访 {selectedGym.visits} 次</span>}
            {gymPickerOpen && (
              <div className="gym-picker-menu" role="menu" aria-label="切换岩馆">
                <div className="gym-picker-menu-head"><strong>选择岩馆</strong><span>查看对应训练表现</span></div>
                {homeGymDashboards.map((gym) => (
                  <button key={gym.id} role="menuitemradio" aria-checked={gym.id === selectedGym.id} className={gym.id === selectedGym.id ? "active" : ""} onClick={() => { onSelectGym(gym.id); setGymPickerOpen(false); }}>
                    <span><strong>{gym.name}</strong><small>{gym.location}{gym.id === "all" ? "" : ` · ${gym.visits} 次`}</small></span>
                    <i>{gym.id === selectedGym.id && <CheckIcon />}</i>
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>
        <section className="weekly-card">
          <div className="weekly-top weekly-top-edit">
            <strong>本周进度</strong>
            <button className="goal-edit-button" onClick={openGoalSettings} aria-label="编辑本周训练目标"><Pencil1Icon /></button>
          </div>
          <div className="weekly-body">
            <ProgressOrb currentMinutes={selectedGym.weeklyMinutes} targetMinutes={weeklyGoal.minutes} />
            <div className="weekly-stats">
              <div><strong>{selectedGym.weeklySessions}</strong><span>次练习</span></div>
              <div><strong>{selectedGym.weeklyHighlights}</strong><span>个亮点</span></div>
            </div>
          </div>
        </section>
        <section className="section-block analysis-block">
          <div className="section-heading"><div><h2>训练分析</h2></div></div>
          <article className="ability-overview-card">
            <header className="ability-overview-head">
              <h3>{gymAnalysis.abilityStage.headline}</h3>
              <div className="ability-score"><strong>{selectedDay.score}</strong><span>综合分</span></div>
            </header>
            <div className="ability-stage-track" aria-label={`当前 ${gymAnalysis.abilityStage.currentGrade}，正在向 ${gymAnalysis.abilityStage.nextGrade} 探索`}>
              <span className="ability-stage-line"><i style={{ width: `${gymAnalysis.abilityStage.progress}%` }} /></span>
              <div>{stageSteps.map((step) => <span key={step} className={step === gymAnalysis.abilityStage.currentGrade ? "current" : stageSteps.indexOf(step) < stageSteps.indexOf(gymAnalysis.abilityStage.currentGrade) ? "complete" : ""}><i />{step}</span>)}</div>
            </div>
            <p className="ability-insight"><MagicWandIcon aria-hidden="true" /><span>{gymAnalysis.abilityStage.insight}</span></p>
            <div className="ability-traits">
              {abilityTraits.map((trait) => (
                <div className="ability-trait" key={trait.label}>
                  <div><strong>{trait.label}</strong><span>{trait.status}</span></div>
                  <progress max="100" value={trait.value} aria-label={`${trait.label} ${trait.value} 分`} />
                  <small>{trait.note}</small>
                </div>
              ))}
            </div>
          </article>
          <div className="analysis-stats analysis-stats-four">
            <article><span>尝试次数</span><strong>{gymAnalysis.attempts}</strong><small>次</small></article>
            <article><span>完成线路</span><strong>{gymAnalysis.completedRoutes}</strong><small>条</small></article>
            <article><span>完成率</span><strong>{gymAnalysis.completionRate}</strong><small>%</small></article>
            <article className="grade-stat"><span>流畅度</span><strong>{gymAnalysis.flowScore}</strong><small>%</small></article>
          </div>
          <article className="terrain-card">
            <div className="terrain-card-head"><div><h3>墙型能力</h3></div><span>{strongestTerrain.label} · 最强</span></div>
            <div className="terrain-card-body">
              <TerrainRadar skills={gymAnalysis.terrainSkills} />
              <div className="terrain-list">
                {gymAnalysis.terrainSkills.map((skill) => (
                  <div className="terrain-row" key={skill.label}>
                    <span>{skill.label}</span><progress max="5" value={skill.score} aria-label={`${skill.label} ${skill.score.toFixed(1)} 分`} /><strong>{skill.score.toFixed(1)}</strong>
                  </div>
                ))}
              </div>
            </div>
          </article>
        </section>
        <section className="section-block history-block">
          <div className="analysis-calendar-head"><strong>{selectedDay.month}月 · 2026</strong><span>{selectedDay.date} 表现</span></div>
          <Carousel className="analysis-calendar" contentClassName="analysis-calendar-track" ariaLabel="选择训练分析日期">
            {homeAnalysis.analysisDays.map((day) => (
              <button key={day.id} className={day.id === selectedDay.id ? "analysis-day active" : "analysis-day"} onClick={() => onSelectDay(day.id)} aria-pressed={day.id === selectedDay.id}>
                <span>{day.weekday}</span><strong>{day.day}</strong><small>{day.hasTraining ? "已训练" : "休息"}</small>
              </button>
            ))}
          </Carousel>
          <div className="session-list">
            {sessions.map((session, index) => (
              <RecentSessionCard key={session.id} session={session} index={index} onOpen={openResult} />
            ))}
          </div>
        </section>
      </main>
    </MobileScroll>
  );
}

function GoalSettingsScreen({ goal, close, save }: { goal: WeeklyGoal; close: () => void; save: (goal: WeeklyGoal) => void }) {
  const [draft, setDraft] = useState(goal);
  const updateSessions = (delta: number) => setDraft((current) => ({ ...current, sessions: Math.min(7, Math.max(1, current.sessions + delta)) }));
  const updateMinutes = (delta: number) => setDraft((current) => ({ ...current, minutes: Math.min(420, Math.max(60, current.minutes + delta)) }));
  return (
    <MobileScroll className="app-screen goal-settings-scroll">
      <main className="screen-content goal-settings-screen">
        <header className="goal-settings-header">
          <button onClick={close} aria-label="返回首页"><ArrowLeftIcon /></button>
          <div><small>本周训练</small><h1>目标设定</h1></div>
          <span aria-hidden="true" />
        </header>
        <p className="goal-settings-intro">设定一个可完成的节奏，让每次上墙都有明确方向。</p>
        <section className="goal-setting-card">
          <div className="goal-setting-copy"><span>训练次数</span><strong>{draft.sessions}<small> 次 / 周</small></strong><p>建议保持每周 3–4 次</p></div>
          <div className="goal-stepper" aria-label="每周训练次数">
            <button onClick={() => updateSessions(-1)} disabled={draft.sessions === 1} aria-label="减少训练次数"><MinusIcon /></button>
            <span>{draft.sessions}</span>
            <button onClick={() => updateSessions(1)} disabled={draft.sessions === 7} aria-label="增加训练次数"><PlusIcon /></button>
          </div>
        </section>
        <section className="goal-setting-card">
          <div className="goal-setting-copy"><span>训练时长</span><strong>{draft.minutes}<small> 分钟 / 周</small></strong><p>每次调整 30 分钟</p></div>
          <div className="goal-stepper" aria-label="每周训练时长">
            <button onClick={() => updateMinutes(-30)} disabled={draft.minutes === 60} aria-label="减少训练时长"><MinusIcon /></button>
            <span>{draft.minutes}</span>
            <button onClick={() => updateMinutes(30)} disabled={draft.minutes === 420} aria-label="增加训练时长"><PlusIcon /></button>
          </div>
        </section>
        <section className="goal-summary-card">
          <span><CheckIcon /></span>
          <div><strong>本周目标</strong><p>完成 {draft.sessions} 次训练，累计 {draft.minutes} 分钟</p></div>
        </section>
        <button className="goal-save-button" onClick={() => save(draft)}>保存目标</button>
      </main>
    </MobileScroll>
  );
}

/** 拍摄完全由硬件控制：这里只显示状态，不提供开始/停止按钮。 */
function CreateScreen({ openResult }: { openResult: () => void }) {
  const { camera, latestSession, source } = useAuraData();
  const pending = latestSession?.latestPendingAttempt ?? null;
  const clock = (seconds: number) =>
    `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  return (
    <MobileScroll className="app-screen">
      <main className="screen-content create-screen">
        <section className="capture-card immersive-capture">
          <div className="capture-media">
            <img src="/assets/aura/climber-camera-session.png" alt="女性攀岩者正在进行动作训练" draggable={false} />
            <video
              className="capture-background-video"
              src="/assets/aura/practice-wall-loop.mp4"
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              aria-hidden="true"
            />
            <span className="media-chip">AURA · AI FORM SCAN</span>
          </div>
          <div className="immersive-copy">
            <span className="immersive-kicker">HARDWARE CONTROLLED</span>
            <h1>记录你的<br /><em>攀登时刻</em></h1>
            <p>由岩夹启动与结束，手机只负责呈现。</p>
            <div className={camera.recording ? "capture-status recording" : "capture-status"}>
              <span className="capture-status-dot" aria-hidden="true" />
              <div className="capture-status-copy">
                <strong>
                  {camera.phase === "starting" ? "摄像头启动中"
                    : camera.recording ? "正在录像" : "等待硬件启动"}
                </strong>
                <small>
                  {camera.phase === "starting"
                    ? `${camera.attemptId ?? "新记录"} · 正在打开镜头`
                    : camera.recording
                      ? `${clock(camera.elapsedSeconds)} · ${camera.attemptId ?? "未知记录"}`
                      : source === "live" ? "岩夹按下开始后自动录制" : "未连接到接收服务"}
                </small>
              </div>
              {camera.phase === "recording" && <span className="capture-status-rec">REC</span>}
            </div>
            <span className="format-note">
              {latestSession
                ? `最近一次：${latestSession.date} · ${latestSession.attemptCount} 次尝试 · ${latestSession.highlightCount} 个卡点`
                : "结束录像并上传后，这里会出现最近一次记录"}
            </span>
            {pending && !camera.recording && (
              <span className="capture-pending-note">
                {`已录完 ${pending.durationSeconds.toFixed(1)} 秒画面，正在等待硬件上传录音与 IMU`}
              </span>
            )}
            {latestSession && !camera.recording && (
              <button className="capture-review-link" onClick={openResult}>查看最近一次复盘</button>
            )}
          </div>
        </section>
      </main>
    </MobileScroll>
  );
}

/** 合加速度包络曲线，卡点位置用竖线标出。数据全部来自 IMU 实测。 */
function MotionTrace({ envelope, markers, activeIndex, durationSeconds }: {
  envelope: number[];
  markers: { seconds: number }[];
  activeIndex: number;
  durationSeconds: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !envelope.length) return;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);

    const peak = Math.max(...envelope, 1.2);
    const floor = Math.min(...envelope, 0.9);
    const x = (index: number) => (index / (envelope.length - 1 || 1)) * (width - 2) + 1;
    const y = (value: number) =>
      height - 6 - ((value - floor) / (peak - floor || 1)) * (height - 16);

    context.beginPath();
    context.moveTo(x(0), height);
    envelope.forEach((value, index) => context.lineTo(x(index), y(value)));
    context.lineTo(x(envelope.length - 1), height);
    context.closePath();
    const fill = context.createLinearGradient(0, 0, 0, height);
    fill.addColorStop(0, "rgba(255,121,46,.28)");
    fill.addColorStop(1, "rgba(255,121,46,0)");
    context.fillStyle = fill;
    context.fill();

    context.beginPath();
    envelope.forEach((value, index) => {
      const px = x(index);
      const py = y(value);
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.strokeStyle = "#ff792e";
    context.lineWidth = 1.5;
    context.stroke();

    markers.forEach((marker, index) => {
      if (durationSeconds <= 0) return;
      const px = Math.min(Math.max((marker.seconds / durationSeconds) * (width - 2) + 1, 1), width - 1);
      context.beginPath();
      context.setLineDash(index === activeIndex ? [] : [3, 3]);
      context.moveTo(px, 2);
      context.lineTo(px, height - 2);
      context.strokeStyle = index === activeIndex ? "#16130f" : "rgba(22,19,15,.28)";
      context.lineWidth = index === activeIndex ? 1.5 : 1;
      context.stroke();
      context.setLineDash([]);
    });
  }, [envelope, markers, activeIndex, durationSeconds]);

  return <canvas ref={canvasRef} className="motion-trace" width={600} height={96} aria-hidden="true" />;
}

function ResultScreen({ close, startNextAttempt }: { close: () => void; startNextAttempt: () => void }) {
  const { reviewReport, latestSession } = useAuraData();
  const metrics = latestSession?.metrics;
  const attemptSeconds = latestSession?.latestAttempt?.durationSeconds ?? 0;
  const [activeMarker, setActiveMarker] = useState(0);
  const [activeClipId, setActiveClipId] = useState(reviewReport.clips[0]?.id ?? "");
  const [playing, setPlaying] = useState(false);
  const [shared, setShared] = useState(false);
  const marker = reviewReport.markers[activeMarker];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const videoUrl = marker.videoUrl ?? null;
  const markerStart = marker.startSeconds ?? marker.seconds;

  // 切换卡点时把真实录像定位到该时刻，暂停等用户播放
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;
    const seek = () => {
      const limit = Number.isFinite(video.duration) ? video.duration : markerStart;
      video.currentTime = Math.min(markerStart, Math.max(limit - 0.1, 0));
      setCurrentTime(video.currentTime);
    };
    if (video.readyState >= 1) seek();
    else video.addEventListener("loadedmetadata", seek, { once: true });
    video.pause();
    setPlaying(false);
  }, [videoUrl, markerStart]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video || !videoUrl) {
      setPlaying((value) => !value);
      return;
    }
    if (video.paused) void video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    else { video.pause(); setPlaying(false); }
  };

  const playFromMarker = (index: number) => {
    setActiveMarker(index);
    const video = videoRef.current;
    if (!video || !videoUrl) { setPlaying(true); return; }
    void video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  const totalSeconds = videoUrl && mediaDuration > 0 ? mediaDuration : reviewReport.duration;
  const headSeconds = videoUrl ? currentTime : marker.seconds;
  const progress = totalSeconds > 0 ? Math.min((headSeconds / totalSeconds) * 100, 100) : 0;
  const clock = (seconds: number) =>
    `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const share = async () => {
    const text = `${reviewReport.project} · ${reviewReport.grade}\n${reviewReport.nextTry}`;
    if (navigator.share) await navigator.share({ title: "AURA 动作复盘", text });
    else await navigator.clipboard?.writeText(text);
    setShared(true);
    window.setTimeout(() => setShared(false), 1600);
  };
  return (
    <MobileScroll className="app-screen result-scroll">
      <main className="screen-content result-screen">
        <header className="result-header review-result-header">
          <button onClick={close} aria-label="返回"><ArrowLeftIcon /></button>
          <span aria-hidden="true" />
          <button className="review-share-icon" onClick={share} aria-label={shared ? "已复制分享内容" : "分享分析"}><Share1Icon /></button>
        </header>
        <section className="review-video-shell">
          <div className="review-video-frame">
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                playsInline
                muted
                preload="metadata"
                onLoadedMetadata={(event) => setMediaDuration(event.currentTarget.duration || 0)}
                onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                onEnded={() => setPlaying(false)}
              />
            ) : (
              <img src="/assets/aura/climber-power-moment.png" alt="Blue Project 攀登动作复盘画面" draggable={false} />
            )}
            <div className="review-video-shade" aria-hidden="true" />
            <div className="review-tracking"><i /> AI 动作追踪</div>
            <button className="review-fullscreen" aria-label="全屏预览" onClick={() => videoRef.current?.requestFullscreen?.()}><EnterFullScreenIcon /></button>
            <span className="review-metric">{marker.metric}</span>
            <span className="review-crux-label">{marker.shortLabel.toUpperCase()}</span>
            <button className="review-play-button" onClick={togglePlay} aria-label={playing ? "暂停" : "播放"}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
            <div className="review-frame-copy"><small>{marker.timestamp} — {marker.endTimestamp}</small><strong>{marker.title}</strong></div>
          </div>
          <div className="review-video-controls">
            <button onClick={togglePlay} aria-label={playing ? "暂停" : "播放"}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
            <span>{videoUrl ? clock(headSeconds) : marker.timestamp}</span><div className="review-scrub"><i style={{ width: `${progress}%` }} /><b style={{ left: `${progress}%` }} /></div><span>{clock(totalSeconds)}</span><SpeakerLoudIcon />
          </div>
        </section>
        <section className="review-timeline">
          <header><strong>{reviewReport.headline}</strong></header>
          <div className="review-timestamp-track"><i className="review-track-line" />{reviewReport.markers.map((item, index) => (
            <button key={item.id} className={index === activeMarker ? "active" : ""} onClick={() => setActiveMarker(index)} aria-pressed={index === activeMarker}>
              <i>{index + 1}</i><span>{item.timestamp}</span><small>{item.shortLabel}</small>
            </button>
          ))}</div>
        </section>
        <section className="review-analysis-card">
          <header><span><MagicWandIcon /> AI 卡点分析</span><i>{marker.timestamp} — {marker.endTimestamp}</i></header>
          <h2>{marker.title}</h2>
          <div><small>发生了什么</small><p>{marker.observation}</p></div>
          <div><small>为什么会卡住</small><p>{marker.reason}</p></div>
          {marker.voice && <blockquote><SpeakerLoudIcon /><div><small>当时的语音</small><strong>{marker.voice}</strong></div><span>{marker.timestamp}</span></blockquote>}
          <footer><span>下一把只验证一件事</span><strong>{marker.coaching}</strong></footer>
        </section>
        {metrics?.peakJerkGs != null && (
          <section className="sensor-card">
            <header>
              <div><span>动作传感</span><h2>这一把的发力表现</h2></div>
              <small>IMU 50Hz 实测</small>
            </header>
            {metrics.envelope?.length ? (
              <MotionTrace
                envelope={metrics.envelope}
                markers={reviewReport.markers}
                activeIndex={activeMarker}
                durationSeconds={attemptSeconds}
              />
            ) : null}
            <div className="sensor-grid">
              <div className="sensor-cell accent">
                <small>爆发指数</small>
                <strong>{metrics.peakJerkGs}<i>g/s</i></strong>
                <em>发力建立速度</em>
              </div>
              <div className="sensor-cell">
                <small>加速度峰值</small>
                <strong>{metrics.peakAccelG}<i>g</i></strong>
                <em>最大合加速度</em>
              </div>
              <div className="sensor-cell">
                <small>发力次数</small>
                <strong>{metrics.moveCount}<i>次</i></strong>
                <em>{metrics.movesPerMinute} 次/分</em>
              </div>
              <div className="sensor-cell">
                <small>动作节奏</small>
                <strong>{metrics.cadenceSeconds ?? "--"}<i>s</i></strong>
                <em>相邻发力间隔</em>
              </div>
              <div className="sensor-cell">
                <small>静止占比</small>
                <strong>{metrics.stillRatio == null ? "--" : Math.round(metrics.stillRatio * 100)}<i>%</i></strong>
                <em>最长停顿 {metrics.longestStillSeconds ?? "--"}s</em>
              </div>
              <div className="sensor-cell">
                <small>末段强度</small>
                <strong>
                  {metrics.fatigueDropPct == null ? "--"
                    : `${metrics.fatigueDropPct > 0 ? "-" : "+"}${Math.abs(metrics.fatigueDropPct)}`}
                  <i>%</i>
                </strong>
                <em>{metrics.fatigueDropPct != null && metrics.fatigueDropPct > 0 ? "后半段变弱" : "后半段更强"}</em>
              </div>
            </div>
            <footer>
              首次发力 {metrics.firstMoveSeconds ?? "--"}s · 角速度峰值 {metrics.peakGyroDps ?? "--"} dps · 姿态波动 {metrics.gyroStabilityDps ?? "--"} dps
            </footer>
          </section>
        )}
        <section className="review-reel">
          <header><div><span>精彩短片</span><h2>把关键动作也记下来</h2></div><small>{reviewReport.clips.length} 个短片</small></header>
          <Carousel className="review-reel-carousel" contentClassName="review-reel-track" ariaLabel="竖屏动作短片">
            {reviewReport.clips.map((clip) => (
              <button key={clip.id} className={activeClipId === clip.id ? "review-reel-card active" : "review-reel-card"} onClick={() => { setActiveClipId(clip.id); playFromMarker(clip.markerIndex); }} aria-label={`播放 ${clip.title}`}>
                <span className="review-reel-media">
                  <img src={clip.thumbnail} alt="" draggable={false} />
                  <span className="review-reel-shade" aria-hidden="true" />
                  <span className="review-reel-play"><PlayIcon /></span>
                  <span className="review-reel-time">{clip.timestamp}</span>
                </span>
                <strong>{clip.title}</strong>
              </button>
            ))}
          </Carousel>
        </section>
        <div className="sticky-review-actions">
          <button onClick={() => setActiveMarker((activeMarker + 1) % reviewReport.markers.length)}>下一个卡点</button>
          <button onClick={startNextAttempt}><PlayIcon /> 准备下一把</button>
        </div>
      </main>
    </MobileScroll>
  );
}

function ProfileScreen({ openResult, selectedDay }: { openResult: () => void; selectedDay: HomeAnalysis["analysisDays"][number] }) {
  const { profileData, sessions } = useAuraData();
  const signalIcons = {
    context: SpeakerLoudIcon,
    reflection: ChatBubbleIcon,
    haptic: LightningBoltIcon,
    imu: ActivityLogIcon,
    acceleration: RocketIcon,
    cadence: LapTimerIcon,
  };
  return (
    <MobileScroll className="app-screen">
      <main className="screen-content profile-screen">
        <header className="profile-hero">
          <img src="/assets/aura/climber-balance-moment.png" alt="女性攀岩者进行平衡训练" draggable={false} />
          <div className="profile-hero-shade" aria-hidden="true" />
          <div className="profile-hero-copy">
            <span className="profile-avatar">M</span>
            <div className="profile-name-copy"><h1>{profileData.name}</h1><p>{profileData.motto}</p></div>
            <div className="profile-fact-tags" aria-label="攀岩档案">
              {profileData.facts.filter((fact) => fact.label === "攀岩经验" || fact.label === "动作习惯").map((fact) => <span key={fact.label} aria-label={`${fact.label}，${fact.value}`}><b>{fact.value.replace(/\s/g, "")}</b></span>)}
            </div>
          </div>
          <span className="profile-level">{profileData.level}</span>
        </header>
        <section className="profile-stats">
          {profileData.summary.map((item) => <div key={item.label}><strong>{item.value}</strong><span>{item.label}</span></div>)}
        </section>
        <article className="stage-card radar-stage-card profile-radar-card">
          <div className="radar-stage-head"><div><h3>六维能力</h3></div><span>{selectedDay.date} · {selectedDay.score} 分</span></div>
          <HomeRadar dimensions={selectedDay.dimensions} score={selectedDay.score} />
        </article>
        <section className="profile-data-section profile-portrait-section">
          <div className="section-heading profile-section-heading"><div><h2>我们眼中的你</h2><p>基于最近 46 次尝试的动作画像</p></div><span className="portrait-status"><i />持续更新</span></div>
          <div className="profile-portrait-list">
            {profileData.portrait.map((item, index) => (
              <article className={item.tone} key={item.label}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div><small>{item.label}</small><strong>{item.title}</strong><p>{item.copy}</p></div>
              </article>
            ))}
          </div>
          <div className="profile-personality-note"><span>{profileData.personality.code}</span><div><small>你的攀岩人格</small><strong>{profileData.personality.name}</strong><p>{profileData.personality.caption}</p></div></div>
        </section>
        <section className="section-block"><div className="section-heading"><div><h2>我的练习</h2></div><button>管理</button></div>
          <div className="session-list compact">{sessions.slice(0, 2).map((s) => <button className="session-card" key={s.id} onClick={openResult}><span className="session-score">{s.score}</span><span className="session-copy"><small>{s.date} · {s.duration}</small><strong>{s.title}</strong><em>{s.moments} 个关键片段</em></span><span className="session-play"><PlayIcon /></span></button>)}</div>
        </section>
        <section className="profile-data-section profile-signal-section">
          <div className="section-heading profile-section-heading"><div><h2>表达与身体信号</h2><p>语音、复盘与动作数据形成的个人洞察</p></div><span className="portrait-status"><i />持续更新</span></div>
          <div className="profile-signal-grid">
            {profileData.signals.map((signal) => {
              const Icon = signalIcons[signal.id];
              return (
                <article className="profile-signal-card" key={signal.id}>
                  <header><Icon width={18} height={18} /><span>{signal.label}</span></header>
                  <strong>{signal.value}{signal.unit && <small>{signal.unit}</small>}</strong>
                  <progress max="100" value={signal.score} aria-label={`${signal.label} ${signal.score} 分`} />
                  <p>{signal.note}</p>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </MobileScroll>
  );
}

function PrototypeShell() {
  const { homeAnalysis, camera, latestAttemptId, source } = useAuraData();
  const [screen, setScreen] = useState<Screen>("home");
  const [activeTab, setActiveTab] = useState<Tab>("home");
  const [weeklyGoal, setWeeklyGoal] = useState<WeeklyGoal>({ sessions: 4, minutes: 240 });
  const [selectedDayId, setSelectedDayId] = useState("");
  const [selectedGymId, setSelectedGymId] = useState("all");
  const days = homeAnalysis.analysisDays;
  // 没有显式选择时，默认落在最近一个有训练的日期上
  const selectedDay =
    days.find((day) => day.id === selectedDayId) ??
    [...days].reverse().find((day) => day.hasTraining) ??
    days[0];
  const changeTab = (tab: Tab) => { setActiveTab(tab); setScreen(tab); };
  const closeSubscreen = () => setScreen(activeTab);

  // 硬件一开始录像就切到「上墙」页，让状态可见，不管当时停在哪个 tab
  const wasRecording = useRef(false);
  useEffect(() => {
    if (camera.recording && !wasRecording.current) {
      setActiveTab("create");
      setScreen("create");
    }
    wasRecording.current = camera.recording;
  }, [camera.recording]);

  // 上传完成后自动带到这次的复盘。用 attempt id 判断，
  // 因为同一天同一台设备的 session id 固定不变。
  const lastSeenAttempt = useRef<string | null | undefined>(undefined);
  const jumpPending = useRef(false);
  useEffect(() => {
    if (source !== "live") return; // 等第一份真实数据到了再建立基准
    if (lastSeenAttempt.current === undefined) {
      lastSeenAttempt.current = latestAttemptId;
      return;
    }
    if (latestAttemptId && latestAttemptId !== lastSeenAttempt.current) {
      lastSeenAttempt.current = latestAttemptId;
      jumpPending.current = true; // 先记住，避免和「仍在录像」的状态撞车
    }
    if (jumpPending.current && !camera.recording) {
      jumpPending.current = false;
      setScreen("result");
    }
  }, [source, latestAttemptId, camera.recording]);
  return (
    <div className="prototype-shell">
      {screen === "home" && <HomeScreen openResult={() => setScreen("result")} openGoalSettings={() => setScreen("goal")} weeklyGoal={weeklyGoal} selectedDayId={selectedDay.id} onSelectDay={setSelectedDayId} selectedGymId={selectedGymId} onSelectGym={setSelectedGymId} />}
      {screen === "create" && <CreateScreen openResult={() => setScreen("result")} />}
      {screen === "profile" && <ProfileScreen openResult={() => setScreen("result")} selectedDay={selectedDay} />}
      {screen === "result" && <ResultScreen close={closeSubscreen} startNextAttempt={() => { setActiveTab("create"); setScreen("create"); }} />}
      {screen === "goal" && <GoalSettingsScreen goal={weeklyGoal} close={() => setScreen("home")} save={(goal) => { setWeeklyGoal(goal); setScreen("home"); }} />}
      {(screen === "home" || screen === "create" || screen === "profile") && <BottomNav active={activeTab} onChange={changeTab} />}
    </div>
  );
}

export default function Prototype() {
  return (
    <AuraDataProvider>
      <PrototypeShell />
    </AuraDataProvider>
  );
}
