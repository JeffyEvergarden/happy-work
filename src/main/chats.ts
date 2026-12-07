// 聊天记录只放在这台电脑的用户目录里，和配置分开，避免把对话写进 config.json。

import fs from 'node:fs';
import path from 'node:path';
import { isChatFace } from '../shared/chatFace';
import { t } from '../shared/i18n';
import type { ChatSnapshot, ChatThreadInfo, ChatTurn } from '../shared/types';

interface ChatThread {
  id: string;
  title: string;
  named?: boolean;
  updatedAt: number;
  turns: ChatTurn[];
}

interface ChatFile {
  activeId: string;
  threads: ChatThread[];
}

const MAX_THREADS = 30;
const MAX_TURNS = 80;

function createId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanTurn(item: unknown): ChatTurn | null {
  if (!item || typeof item !== 'object') return null;
  const role = (item as { role?: unknown }).role;
  const content = String((item as { content?: unknown }).content || '').trim().slice(0, 2000);
  if ((role !== 'user' && role !== 'assistant') || !content) return null;
  const faceRaw = String((item as { face?: unknown }).face || '');
  const at = Number((item as { at?: unknown }).at);
  return {
    role,
    content,
    ...(isChatFace(faceRaw) ? { face: faceRaw } : {}),
    ...(Number.isFinite(at) && at > 0 ? { at } : {}),
  };
}

function titleFor(turns: ChatTurn[], locale: string) {
  const user = turns.find((turn) => turn.role === 'user');
  const source = user || turns.find((turn) => turn.role === 'assistant');
  const text = source?.content.replace(/\s+/g, ' ').trim() || '';
  return text.slice(0, 18) || t(locale, 'chatNew');
}

function blankThread(locale: string): ChatThread {
  return { id: createId(), title: t(locale, 'chatNew'), updatedAt: Date.now(), turns: [] };
}

function normalize(raw: unknown, locale: string): ChatFile {
  const source = raw && typeof raw === 'object' ? raw as { activeId?: unknown; threads?: unknown } : {};
  const threads: ChatThread[] = [];
  if (Array.isArray(source.threads)) {
    for (const item of source.threads) {
      if (!item || typeof item !== 'object') continue;
      const id = String((item as { id?: unknown }).id || '').trim();
      if (!id) continue;
      const turns = Array.isArray((item as { turns?: unknown }).turns)
        ? (item as { turns: unknown[] }).turns.map(cleanTurn).filter((turn): turn is ChatTurn => !!turn).slice(-MAX_TURNS)
        : [];
      const updatedAt = Number((item as { updatedAt?: unknown }).updatedAt);
      const named = (item as { named?: unknown }).named === true;
      const savedTitle = String((item as { title?: unknown }).title || '').trim().slice(0, 24);
      threads.push({
        id,
        title: named && savedTitle ? savedTitle : titleFor(turns, locale),
        ...(named && savedTitle ? { named: true } : {}),
        updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
        turns,
      });
    }
  }
  const kept = threads.slice(0, MAX_THREADS);
  if (!kept.length) kept.push(blankThread(locale));
  const activeId = kept.some((thread) => thread.id === source.activeId) ? String(source.activeId) : kept[0].id;
  return { activeId, threads: kept };
}

function snapshot(data: ChatFile): ChatSnapshot {
  const threads: ChatThreadInfo[] = [...data.threads]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((thread) => ({ id: thread.id, title: thread.title, updatedAt: thread.updatedAt }));
  const active = data.threads.find((thread) => thread.id === data.activeId) || data.threads[0];
  return {
    id: active.id,
    threads,
    turns: active.turns.map((turn) => ({ ...turn })),
  };
}

export function chatStore(file: string) {
  function read(locale: string): ChatFile {
    try {
      return normalize(JSON.parse(fs.readFileSync(file, 'utf8')), locale);
    } catch {
      return normalize(null, locale);
    }
  }

  function write(data: ChatFile) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(data, null, 2));
    fs.renameSync(temp, file);
  }

  function load(locale: string) {
    const data = read(locale);
    write(data);
    return snapshot(data);
  }

  function start(locale: string) {
    const data = read(locale);
    const thread = blankThread(locale);
    data.threads.unshift(thread);
    data.threads = data.threads.slice(0, MAX_THREADS);
    data.activeId = thread.id;
    write(data);
    return snapshot(data);
  }

  function select(id: string, locale: string) {
    const data = read(locale);
    if (data.threads.some((thread) => thread.id === id)) data.activeId = id;
    write(data);
    return snapshot(data);
  }

  function remove(id: string, locale: string) {
    const data = read(locale);
    const rest = data.threads.filter((thread) => thread.id !== id);
    if (!rest.length) {
      const thread = blankThread(locale);
      data.threads = [thread];
      data.activeId = thread.id;
    } else {
      data.threads = rest;
      if (!rest.some((thread) => thread.id === data.activeId)) {
        data.activeId = [...rest].sort((a, b) => b.updatedAt - a.updatedAt)[0].id;
      }
    }
    write(data);
    return snapshot(data);
  }

  function threadOf(data: ChatFile, id: string) {
    return data.threads.find((thread) => thread.id === id);
  }

  function saveTurns(id: string, history: unknown, locale: string) {
    const data = read(locale);
    const thread = threadOf(data, id);
    if (!thread) return false;
    const turns = Array.isArray(history) ? history.map(cleanTurn).filter((turn): turn is ChatTurn => !!turn).slice(-MAX_TURNS) : [];
    thread.turns = turns;
    if (!thread.named) thread.title = titleFor(turns, locale);
    thread.updatedAt = Date.now();
    data.activeId = id;
    write(data);
    return true;
  }

  function addTurn(id: string, turn: ChatTurn, locale: string) {
    const data = read(locale);
    const thread = threadOf(data, id);
    if (!thread) return false;
    thread.turns = [...thread.turns, turn].slice(-MAX_TURNS);
    if (!thread.named) thread.title = titleFor(thread.turns, locale);
    thread.updatedAt = Date.now();
    data.activeId = id;
    write(data);
    return true;
  }

  function rename(id: string, title: unknown, locale: string) {
    const data = read(locale);
    const thread = threadOf(data, id);
    if (!thread) return snapshot(data);
    const text = String(title || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!text) {
      delete thread.named;
      thread.title = titleFor(thread.turns, locale);
    } else {
      thread.named = true;
      thread.title = text;
    }
    write(data);
    return snapshot(data);
  }

  function turnsOf(id: string, locale: string) {
    const thread = threadOf(read(locale), id);
    return thread ? thread.turns.map((turn) => ({ role: turn.role, content: turn.content })) : null;
  }

  return { load, start, select, remove, rename, saveTurns, addTurn, turnsOf };
}
