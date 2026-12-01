// 文案放在 locales/*.json，改翻译只动 JSON。主进程和页面都从这里读。

import zhCN from './locales/zh-CN.json' with { type: 'json' };
import zhTW from './locales/zh-TW.json' with { type: 'json' };
import en from './locales/en.json' with { type: 'json' };
import ja from './locales/ja.json' with { type: 'json' };
import type { Locale, WorkItem } from './types';

export interface Catalog {
  items: WorkItem[];
  [key: string]: string | WorkItem[] | undefined;
}

export const LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja'] as const;

const CATALOGS: Record<Locale, Catalog> = {
  'zh-CN': zhCN as Catalog,
  'zh-TW': zhTW as Catalog,
  en: en as Catalog,
  ja: ja as Catalog,
};

export function normalizeLocale(value: unknown): Locale {
  const raw = String(value || '').trim().replace('_', '-');
  const lower = raw.toLowerCase();
  if (lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-mo' || lower.startsWith('zh-hant')) return 'zh-TW';
  if (lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('en')) return 'en';
  if ((LOCALES as readonly string[]).includes(raw)) return raw as Locale;
  return 'zh-CN';
}

function textOf(pack: Catalog | undefined, key: string): string | undefined {
  const value = pack?.[key];
  return typeof value === 'string' ? value : undefined;
}

export function t(locale: string, key: string, vars?: Record<string, string | number>): string {
  const lang = normalizeLocale(locale);
  let text = textOf(CATALOGS[lang], key) ?? textOf(CATALOGS['zh-CN'], key) ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

export function defaultItems(locale: string): WorkItem[] {
  const pack = CATALOGS[normalizeLocale(locale)] || CATALOGS['zh-CN'];
  const items = Array.isArray(pack.items) ? pack.items : CATALOGS['zh-CN'].items;
  return items.map((item) => ({ name: String(item.name), price: Number(item.price) }));
}

export function catalog(locale: string): Catalog {
  return CATALOGS[normalizeLocale(locale)];
}
