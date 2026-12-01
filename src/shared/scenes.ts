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
    progressLate: number;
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
