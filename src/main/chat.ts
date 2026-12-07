// 用用户自己的 DeepSeek key 问一句。key 不离开主进程，也不写进日志。

import { net } from 'electron';
import { faceRule, parseChatReply, parsePetReply, petFaceRule } from '../shared/chatFace';
import { clockLabel, dayPartKey } from '../shared/plays';
import { t } from '../shared/i18n';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const ENDPOINT = 'https://api.deepseek.com/chat/completions';
const MODEL = 'deepseek-flash';

let inflight: AbortController | null = null;
let petInflight: AbortController | null = null;

export function cancelDeepseek() {
  const current = inflight;
  inflight = null;
  current?.abort();
}

function cleanHistory(input: unknown): ChatTurn[] {
  if (!Array.isArray(input)) return [];
  const turns: ChatTurn[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const content = String((item as { content?: unknown }).content || '').trim().slice(0, 2000);
    if ((role !== 'user' && role !== 'assistant') || !content) continue;
    turns.push({ role, content });
  }
  return turns.slice(-16);
}

export async function askDeepseek(
  apiKey: string,
  locale: string,
  history: unknown,
  purpose: 'reply' | 'greet' = 'reply',
  onDelta?: (raw: string) => void,
): Promise<{ ok: true; text: string; face: string } | { ok: false; error: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, error: 'chatNeedKey' };
  const messages = cleanHistory(history);
  if (purpose === 'greet') messages.push({ role: 'user', content: t(locale, 'chatGreetCue') });
  if (!messages.length || messages[messages.length - 1].role !== 'user') return { ok: false, error: 'chatFailed' };
  const mine = new AbortController();
  inflight = mine;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    mine.abort();
  }, 25_000);
  try {
    const response = await net.fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: 'system', content: `${t(locale, 'chatSystem')}\n${faceRule(locale)}` }, ...messages],
        thinking: { type: 'disabled' },
        reasoning_effort: 'none',
        max_tokens: 256,
        stream: true,
      }),
      signal: mine.signal,
    });
    if (response.status === 401 || response.status === 403) return { ok: false, error: 'chatBadKey' };
    if (!response.ok) {
      console.error('deepseek status', response.status);
      return { ok: false, error: 'chatFailed' };
    }
    const raw = await readStream(response, onDelta, mine.signal);
    const parsed = parseChatReply(raw);
    if (!parsed.text) return { ok: false, error: 'chatEmpty' };
    return { ok: true, text: parsed.text, face: parsed.face };
  } catch (error) {
    if (mine.signal.aborted && !timedOut) return { ok: false, error: 'chatStopped' };
    console.error('deepseek request failed', error instanceof Error ? error.message : 'unknown');
    return { ok: false, error: 'chatFailed' };
  } finally {
    clearTimeout(timer);
    if (inflight === mine) inflight = null;
  }
}

export async function askPetLine(
  apiKey: string,
  locale: string,
  kind: 'cheer' | 'poem',
  now: Date,
): Promise<{ ok: true; text: string; face: string } | { ok: false; error: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, error: 'chatNeedKey' };
  const cue = t(locale, kind === 'poem' ? 'petPoemCue' : 'petCheerCue', {
    part: t(locale, dayPartKey(now)),
    clock: clockLabel(now),
  });
  const voice = t(locale, kind === 'poem' ? 'petPoemVoice' : 'petCheerVoice');
  petInflight?.abort();
  const mine = new AbortController();
  petInflight = mine;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    mine.abort();
  }, 25_000);
  try {
    const response = await net.fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: `${t(locale, 'chatSystem')}\n${voice}\n${petFaceRule(locale, kind)}` },
          { role: 'user', content: cue },
        ],
        thinking: { type: 'disabled' },
        reasoning_effort: 'none',
        temperature: 1.1,
        max_tokens: kind === 'poem' ? 360 : 180,
        stream: true,
      }),
      signal: mine.signal,
    });
    if (response.status === 401 || response.status === 403) return { ok: false, error: 'chatBadKey' };
    if (!response.ok) {
      console.error('deepseek status', response.status);
      return { ok: false, error: 'chatFailed' };
    }
    const raw = await readStream(response, undefined, mine.signal);
    const parsed = parsePetReply(raw);
    if (!parsed.text) return { ok: false, error: 'chatEmpty' };
    return { ok: true, text: parsed.text, face: parsed.face };
  } catch (error) {
    if (mine.signal.aborted && !timedOut) return { ok: false, error: 'chatStopped' };
    console.error('deepseek request failed', error instanceof Error ? error.message : 'unknown');
    return { ok: false, error: 'chatFailed' };
  } finally {
    clearTimeout(timer);
    if (petInflight === mine) petInflight = null;
  }
}

async function readStream(response: Response, onDelta: ((raw: string) => void) | undefined, signal: AbortSignal) {
  const reader = response.body?.getReader();
  if (!reader) {
    const body = await response.json() as {
      choices?: { message?: { content?: unknown; reasoning_content?: unknown } }[];
    };
    const message = body.choices?.[0]?.message;
    const raw = String(message?.content || message?.reasoning_content || '');
    onDelta?.(raw);
    return raw.trim();
  }
  const decoder = new TextDecoder();
  let pending = '';
  let raw = '';
  while (!signal.aborted) {
    const { done, value } = await reader.read();
    if (done) break;
    pending += decoder.decode(value, { stream: true });
    const lines = pending.split(/\n/);
    pending = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const json = JSON.parse(data) as {
          choices?: { delta?: { content?: unknown }; message?: { content?: unknown } }[];
        };
        const choice = json.choices?.[0];
        const delta = choice?.delta?.content ?? choice?.message?.content;
        if (typeof delta !== 'string' || !delta) continue;
        raw += delta;
        onDelta?.(raw);
      } catch {
        // 心跳行或半截 JSON 留到下一帧。
      }
    }
  }
  if (signal.aborted) {
    reader.cancel().catch(() => {});
    throw new DOMException('aborted', 'AbortError');
  }
  return raw.trim();
}
