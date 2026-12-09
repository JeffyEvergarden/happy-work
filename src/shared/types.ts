// 主进程、预加载和页面共用的数据结构。

export type Locale = 'zh-CN' | 'zh-TW' | 'en' | 'ja';
export type PayMode = 'monthly' | 'hourly';
export type Phase = 'before' | 'working' | 'lunch' | 'after' | 'weekend' | 'dayoff';
// 场景 id，和 scenes.json 里的 id 一致。新增场景不用改这里。
export type Expression = string;
export type ShiftKind = 'same' | 'overnight' | 'full';
export type SpeechKind = 'fixed' | 'next' | 'sit' | 'close' | 'accompany' | 'memory';
export type PraiseSlot = '' | 'morning' | 'afternoon';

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
  // 1 是设计稿大小。越小桌宠越小，拖右下角改。
  petScale: number;
  // 只存在这台电脑的配置里，用来让桌宠通过 DeepSeek 回复。
  deepseekApiKey: string;
  // 等于当天日期时，今天少说话。过了这天自己失效。
  quietDate: string;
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
  speechKind: SpeechKind;
  payReady: boolean;
  quiet: boolean;
  praiseSlot: PraiseSlot;
  shiftOrigin: string;
  shiftEndClock: string;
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

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  face?: string;
  at?: number;
}

export interface ChatThreadInfo {
  id: string;
  title: string;
  updatedAt: number;
}

export interface ChatSnapshot {
  id: string;
  threads: ChatThreadInfo[];
  turns: ChatTurn[];
}

export interface PetState extends Snapshot {
  milestone: boolean;
  blur: boolean;
  panelOpen: boolean;
  petScale: number;
  // 只有本地开发才有场景一览，从右键菜单打开。
  devScenes: boolean;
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
  toggleQuiet: () => void;
  moveBy: (dx: number, dy: number) => void;
  saveAnchor: () => void;
  setPetScale: (scale: number) => void;
  savePetScale: () => void;
  setIgnoreMouse: (ignore: boolean) => void;
  showMenu: () => void;
  hidePet: () => void;
  quit: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  expandSettings: () => void;
  openChat: () => void;
  openScenes: () => void;
  popupPainted: () => void;
  loadChat: () => Promise<ChatSnapshot>;
  newChat: () => Promise<ChatSnapshot>;
  selectChat: (id: string) => Promise<ChatSnapshot>;
  sendChat: (threadId: string, messages: ChatTurn[]) => Promise<{ ok: true; text: string; face: string } | { ok: false; error: string }>;
  greetChat: (threadId: string) => Promise<{ ok: true; text: string; face?: string; warning?: string } | { ok: false; error: string }>;
  deleteChat: (id: string) => Promise<ChatSnapshot>;
  renameChat: (id: string, title: string) => Promise<ChatSnapshot>;
  cancelChat: () => void;
  petLine: (kind: 'cheer' | 'poem') => Promise<{ ok: true; text: string; face: string } | { ok: false; error: string }>;
  drawFortune: () => Promise<{ again: boolean; face: string; text: string }>;
  onChatDelta: (callback: (raw: string) => void) => () => void;
  rhythm: () => Promise<{ waterDue: number; bathroomDue: number; pausedAt: number; praiseMorning: string; praiseAfternoon: string }>;
  noteDue: (kind: 'water' | 'bathroom', at: number) => void;
  notePause: (at: number) => void;
  markPraise: (slot: 'morning' | 'afternoon', date: string) => void;
  markTreat: (date: string) => void;
  checkUpdate: () => void;
}
