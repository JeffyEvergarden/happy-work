// 画面、固定提示语、提醒间隔都从 scenes.json 读。以 _ 开头的字段是给人看的说明。

import scenesFile from './scenes.json' with { type: 'json' };
import type { Locale } from './types';

interface Texts {
  [locale: string]: string;
}

interface SceneEntry {
  id: string;
  image: string;
  rounded?: boolean;
  when?: string[];
  progressFrom?: number;
  speech?: Record<string, Texts>;
}

interface ReminderEntry {
  kind?: string;
  image?: string;
  text?: Texts;
}

interface ScenesFile {
  timing: {
    waterMinutes: number;
    bathroomMinutes: number;
    praiseMinutes: number;
    remindHoldSeconds: number;
  };
  scenes: SceneEntry[];
  celebrate: {
    id: string;
    image: string;
    rounded?: boolean;
    holdSeconds: number;
  };
  reminders: ReminderEntry[];
}

const file = scenesFile as ScenesFile;

export interface SceneFace {
  id: string;
  image: string;
  rounded: boolean;
}

export type ReminderKind = 'water' | 'bathroom' | 'praise';

export interface Reminder {
  kind: ReminderKind;
  image: string;
  text: Texts;
}

const REMINDER_KINDS: ReminderKind[] = ['water', 'bathroom', 'praise'];

function isReminderKind(value: string | undefined): value is ReminderKind {
  return REMINDER_KINDS.includes(value as ReminderKind);
}

function faceOf(entry: { id: string; image: string; rounded?: boolean }): SceneFace {
  return { id: entry.id, image: entry.image, rounded: !!entry.rounded };
}

// 场景按文件顺序匹配，第一条满足的生效。
export function pickScene(phase: string, progress: number): SceneFace {
  const found = file.scenes.find((scene) => {
    if (!scene.when?.includes(phase)) return false;
    if (typeof scene.progressFrom === 'number' && progress < scene.progressFrom) return false;
    return true;
  });
  const scene = found ?? file.scenes[file.scenes.length - 1];
  return faceOf(scene);
}

export function sceneById(id: string): SceneFace {
  if (file.celebrate.id === id) return faceOf(file.celebrate);
  const scene = file.scenes.find((item) => item.id === id);
  return faceOf(scene ?? file.scenes[file.scenes.length - 1]);
}

export function phaseSpeech(phase: string, locale: string): string | null {
  const scene = file.scenes.find((item) => item.speech?.[phase]);
  const text = scene?.speech?.[phase];
  if (!text) return null;
  return text[locale] || text['zh-CN'] || null;
}

export function reminders(): Reminder[] {
  return file.reminders.flatMap((item) => {
    if (!item.image || !item.text || !isReminderKind(item.kind)) return [];
    return [{ kind: item.kind, image: item.image, text: item.text }];
  });
}

export function reminderMinutes(kind: ReminderKind): number {
  if (kind === 'water') return file.timing.waterMinutes;
  if (kind === 'bathroom') return file.timing.bathroomMinutes;
  return file.timing.praiseMinutes;
}

export function reminderHoldMs(): number {
  return file.timing.remindHoldSeconds * 1000;
}

export function celebrateHoldMs(): number {
  return file.celebrate.holdSeconds * 1000;
}

export function celebrateId(): string {
  return file.celebrate.id;
}

export function textOf(text: Texts, locale: Locale | string): string {
  return text[locale] || text['zh-CN'] || '';
}

export interface SceneCard {
  image: string;
  title: string;
  when: string;
  speech: string;
}

export interface SceneGroup {
  title: string;
  cards: SceneCard[];
}

const PHASE_NAME: Record<string, string> = {
  before: '上班前',
  working: '上班中',
  lunch: '午休',
  after: '下班后',
  weekend: '休息日',
  dayoff: '请假',
};

function zh(text: Texts | undefined): string {
  return text?.['zh-CN'] || '';
}

function sceneWhen(scene: SceneEntry): string {
  const phases = (scene.when || []).map((phase) => PHASE_NAME[phase] || phase).join('、');
  if (typeof scene.progressFrom === 'number' && scene.progressFrom > 0) {
    return `${phases}，进度从 ${Math.round(scene.progressFrom * 100)}% 起`;
  }
  return phases;
}

export function funnyImages(): string[] {
  const extra = scenesFile as ScenesFile & { funny?: { images?: string[] } };
  return (extra.funny?.images || []).filter((image) => image.startsWith('funny/'));
}

// 本地预览用。把配置里每一种会露面的状态摊开。
export function sceneBoard(): SceneGroup[] {
  const extra = scenesFile as ScenesFile & {
    _按句子选的图?: string[];
    funny?: { images?: string[] };
  };
  const normal: SceneCard[] = file.scenes.map((scene) => {
    const speech = scene.id === 'offwork'
      ? '下班时说今天干了多久、赚了多少、够买哪几样'
      : scene.speech
        ? Object.values(scene.speech).map((item) => zh(item)).filter(Boolean).join(' / ')
        : '气泡仍说还要多久赚到下一件';
    return {
      image: scene.image,
      title: scene.id,
      when: sceneWhen(scene),
      speech,
    };
  });
  return [
    { title: '常态', cards: normal },
    {
      title: '买到一件东西',
      cards: [{
        image: file.celebrate.image,
        title: file.celebrate.id,
        when: `跨过物价后 ${file.celebrate.holdSeconds} 秒`,
        speech: '语言包里的「某件赚到啦」',
      }],
    },
    {
      title: '提醒',
      cards: reminders().map((item) => ({
        image: item.image,
        title: item.image.replace(/^remind\//, '').replace(/\.png$/, ''),
        when: item.kind === 'praise'
          ? `正在上班，早上、下午各一次，停 ${file.timing.remindHoldSeconds} 秒`
          : `${item.kind === 'water' ? '喝水' : '上厕所'}，正在上班时每 ${reminderMinutes(item.kind)} 分钟，停 ${file.timing.remindHoldSeconds} 秒`,
        speech: zh(item.text),
      })),
    },
    {
      title: '鼓励和念诗按句子选',
      cards: (extra._按句子选的图 || []).map((image) => ({
        image,
        title: image.replace(/^(remind|normal)\//, '').replace(/\.(png|jpg|webp)$/, ''),
        when: '这句的情绪对上才用',
        speech: '',
      })),
    },
    {
      title: '搞笑',
      cards: (extra.funny?.images || []).map((image) => ({
        image,
        title: image.replace(/^funny\//, ''),
        when: '鬼畜模式，每 10 秒换一张',
        speech: '',
      })),
    },
  ];
}
