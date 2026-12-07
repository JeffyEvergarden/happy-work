// 这台电脑上最近几天有没有上班、大概几点走。不上传。

import fs from 'node:fs';
import path from 'node:path';

export interface DayNote {
  date: string;
  worked: boolean;
  leftAt: string;
}

export function dayStore(file: string) {
  let notes: DayNote[] | null = null;

  function load(): DayNote[] {
    if (notes) return notes;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { notes?: DayNote[] };
      const rows = Array.isArray(parsed.notes) ? parsed.notes : [];
      notes = rows
        .filter((note) => note && typeof note.date === 'string' && note.worked)
        .slice(-21)
        .map((note) => ({ date: note.date, worked: true, leftAt: String(note.leftAt || '') }));
    } catch {
      notes = [];
    }
    return notes;
  }

  function write(next: DayNote[]) {
    notes = next.slice(-21);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ notes }, null, 2));
    fs.renameSync(temp, file);
  }

  return {
    workedOn(date: string) {
      return load().some((note) => note.date === date);
    },
    remember(date: string, leftAt: string, overwrite: boolean) {
      if (!date) return;
      const current = load();
      const previous = current.find((note) => note.date === date);
      if (previous && !overwrite) return;
      if (previous && previous.leftAt === leftAt) return;
      const next = current.filter((note) => note.date !== date);
      next.push({ date, worked: true, leftAt });
      next.sort((left, right) => left.date.localeCompare(right.date));
      write(next);
    },
  };
}
