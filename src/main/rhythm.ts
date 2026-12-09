// 喝水、上厕所、夸夸、铜锣烧和最近的鼓励句。重启之后还在。

import fs from 'node:fs';
import path from 'node:path';
import { cheerSnippet } from '../shared/cheers';

export interface CheerNote {
  text: string;
  angle: string;
}

export interface FortuneNote {
  date: string;
  face: string;
  text: string;
}

export interface RhythmState {
  waterDue: number;
  bathroomDue: number;
  pausedAt: number;
  praiseMorning: string;
  praiseAfternoon: string;
  treats: string[];
  cheers: CheerNote[];
  fortune: FortuneNote | null;
}

const EMPTY: RhythmState = {
  waterDue: 0,
  bathroomDue: 0,
  pausedAt: 0,
  praiseMorning: '',
  praiseAfternoon: '',
  treats: [],
  cheers: [],
  fortune: null,
};

function read(file: string): RhythmState {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<RhythmState>;
    return {
      waterDue: Number(raw.waterDue) || 0,
      bathroomDue: Number(raw.bathroomDue) || 0,
      pausedAt: Number(raw.pausedAt) || 0,
      praiseMorning: typeof raw.praiseMorning === 'string' ? raw.praiseMorning : '',
      praiseAfternoon: typeof raw.praiseAfternoon === 'string' ? raw.praiseAfternoon : '',
      treats: Array.isArray(raw.treats) ? raw.treats.filter((item) => typeof item === 'string').slice(-21) : [],
      cheers: Array.isArray(raw.cheers)
        ? raw.cheers
          .filter((item) => item && typeof item.text === 'string')
          .slice(-8)
          .map((item) => ({ text: item.text, angle: typeof item.angle === 'string' ? item.angle : '' }))
        : [],
      fortune: fortuneOf(raw.fortune),
    };
  } catch {
    return { ...EMPTY, treats: [], cheers: [] };
  }
}

function fortuneOf(value: unknown): FortuneNote | null {
  if (!value || typeof value !== 'object') return null;
  const note = value as Partial<FortuneNote>;
  const date = typeof note.date === 'string' ? note.date : '';
  const face = typeof note.face === 'string' ? note.face : '';
  const text = typeof note.text === 'string' ? note.text.trim() : '';
  if (!date || !face || text.length < 8) return null;
  return { date, face, text: text.slice(0, 420) };
}

function write(file: string, state: RhythmState) {
  const next = `${file}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(next, JSON.stringify(state));
  fs.renameSync(next, file);
}

export function rhythmStore(file: string) {
  let state = read(file);
  const save = () => write(file, state);

  return {
    snapshot(): RhythmState {
      return {
        ...state,
        treats: [...state.treats],
        cheers: state.cheers.map((item) => ({ ...item })),
        fortune: state.fortune ? { ...state.fortune } : null,
      };
    },
    setDue(kind: 'water' | 'bathroom', at: number) {
      const due = Number.isFinite(at) ? Math.max(0, Math.round(at)) : 0;
      if (kind === 'water') state.waterDue = due;
      else state.bathroomDue = due;
      save();
    },
    setPaused(at: number) {
      state.pausedAt = Number.isFinite(at) ? Math.max(0, Math.round(at)) : 0;
      save();
    },
    markPraise(slot: 'morning' | 'afternoon', date: string) {
      if (!date) return;
      if (slot === 'morning') state.praiseMorning = date;
      else state.praiseAfternoon = date;
      save();
    },
    markTreat(date: string) {
      if (!date || state.treats.includes(date)) return;
      state.treats = [...state.treats, date].slice(-21);
      save();
    },
    treatedOn(date: string) {
      return !!date && state.treats.includes(date);
    },
    recentCheers(): CheerNote[] {
      return state.cheers.map((item) => ({ ...item }));
    },
    fortuneOn(date: string): FortuneNote | null {
      return state.fortune?.date === date ? { ...state.fortune } : null;
    },
    rememberFortune(note: FortuneNote) {
      const saved = fortuneOf(note);
      if (!saved) return;
      state.fortune = saved;
      save();
    },
    rememberCheer(text: string, angle: string) {
      const snippet = cheerSnippet(text);
      if (!snippet) return;
      state.cheers = [...state.cheers.filter((item) => item.text !== snippet), { text: snippet, angle }].slice(-8);
      save();
    },
  };
}
