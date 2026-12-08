// 这台电脑上最近念过的诗。只留开头和题材，用来下次换一首。不上传。

import fs from 'node:fs';
import path from 'node:path';

export interface PoemNote {
  key: string;
  theme: string;
}

const KEEP = 12;

export function poemLog(file: string) {
  let notes: PoemNote[] | null = null;

  function load(): PoemNote[] {
    if (notes) return notes;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { notes?: PoemNote[] };
      const rows = Array.isArray(parsed.notes) ? parsed.notes : [];
      notes = rows
        .filter((note) => note && typeof note.key === 'string' && note.key)
        .slice(-KEEP)
        .map((note) => ({ key: note.key, theme: String(note.theme || '') }));
    } catch {
      notes = [];
    }
    return notes;
  }

  function write(next: PoemNote[]) {
    notes = next.slice(-KEEP);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ notes }, null, 2));
    fs.renameSync(temp, file);
  }

  return {
    recent() {
      return load().slice();
    },
    remember(key: string, theme: string) {
      if (!key) return;
      const next = load().filter((note) => note.key !== key);
      next.push({ key, theme });
      write(next);
    },
  };
}
