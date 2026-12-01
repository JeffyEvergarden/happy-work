// 主进程、预加载和页面共用的数据结构。

export type Locale = 'zh-CN' | 'zh-TW' | 'en' | 'ja';
export type PayMode = 'monthly' | 'hourly';
export type Phase = 'before' | 'working' | 'lunch' | 'after' | 'weekend' | 'dayoff';
// 场景 id，和 scenes.json 里的 id 一致。新增场景不用改这里。
export type Expression = string;
export type ShiftKind = 'same' | 'overnight' | 'full';

export interface WorkItem {
  name: string;
  price: number;
}

export interface Anchor {
  x: number;
  y: number;
}

export interface AppConfig {
  locale: Locale;
  start: string;
  end: string;
  lunchEnabled: boolean;
  lunchStart: string;
  lunchEnd: string;
  workDays: number[];
  payMode: PayMode;
  hourlyRate: number;
  monthlySalary: number;
  items: WorkItem[];
  dayOffDates: string[];
  blurMoney: boolean;
  openAtLogin: boolean;
  alwaysOnTop: boolean;
  welcomed: boolean;
  anchor: Anchor | null;
  // describePay 允许调用方直接带上班次类型，平时由时间推出来。
  shiftKind?: ShiftKind;
}

export interface Shift {
  origin: Date;
  start: Date;
  end: Date;
  lunch: { start: Date; end: Date } | null;
}

export interface PayFigures {
  full: number;
  earned: number;
  hourly: number;
  perSecond: number;
  totalMs: number;
  doneMs: number;
  hours: number;
}

export interface Snapshot {
  locale: Locale;
  phase: Phase;
  expression: Expression;
  speech: string;
  statusLabel: string;
  countdownLabel: string;
  nowText: string;
  earned: number;
  earnedText: string;
  earnedShort: string;
  perSecond: number;
  perSecondText: string;
  progress: number;
  progressText: string;
  hoursText: string;
  monthTotal: number;
  monthText: string;
  hourlyText: string;
  fullDayText: string;
  fullDayLabel: string;
  showDayOffButton: boolean;
  dayOffLabel: string;
  toggleDateKey: string;
  crossesMidnight: boolean;
  shiftKind: ShiftKind;
  scheduledHours: number;
  paySummary: string;
}

export interface PetState extends Snapshot {
  milestone: boolean;
  blur: boolean;
  panelOpen: boolean;
}

export interface DesktopApi {
  onState: (callback: (state: PetState) => void) => () => void;
  getConfig: () => Promise<AppConfig>;
  getDefaults: () => Promise<AppConfig>;
  saveConfig: (config: Partial<AppConfig>) => Promise<{ ok: boolean; summary: string }>;
  preview: (config: Partial<AppConfig>) => Promise<{ text: string }>;
  togglePanel: () => void;
  toggleBlur: () => void;
  toggleToday: () => void;
  moveBy: (dx: number, dy: number) => void;
  saveAnchor: () => void;
  setIgnoreMouse: (ignore: boolean) => void;
  showMenu: () => void;
  hidePet: () => void;
  quit: () => void;
  openSettings: () => void;
  closeSettings: () => void;
}
