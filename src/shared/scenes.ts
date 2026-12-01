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
  image?: string;
  text?: Texts;
}

interface ScenesFile {
  timing: {
    remindEveryMinMinutes: number;
    remindEveryMaxMinutes: number;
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

export interface Reminder {
  image: string;
  text: Texts;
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
  return file.reminders.filter((item): item is Reminder => !!item.image && !!item.text);
}

export function reminderDelayMs(): number {
  const min = file.timing.remindEveryMinMinutes;
  const max = Math.max(min, file.timing.remindEveryMaxMinutes);
  return (min + Math.random() * (max - min)) * 60 * 1000;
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

// 本地预览用。把配置里每一种会露面的状态摊开。
export function sceneBoard(): SceneGroup[] {
  const extra = scenesFile as ScenesFile & {
    _闲置提醒图?: string[];
    funny?: { images?: string[] };
  };
  const normal: SceneCard[] = file.scenes.map((scene) => {
    const speech = scene.speech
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
        when: `每隔 ${file.timing.remindEveryMinMinutes}–${file.timing.remindEveryMaxMinutes} 分钟，停 ${file.timing.remindHoldSeconds} 秒`,
        speech: zh(item.text),
      })),
    },
    {
      title: '还没接上的提醒图',
      cards: (extra._闲置提醒图 || []).map((image) => ({
        image,
        title: image.replace(/^remind\//, '').replace(/\.png$/, ''),
        when: '未加入轮播',
        speech: '',
      })),
    },
    {
      title: '搞笑',
      cards: (extra.funny?.images || []).map((image) => ({
        image,
        title: image.replace(/^funny\//, ''),
        when: '未加入轮播',
        speech: '',
      })),
    },
  ];
}
