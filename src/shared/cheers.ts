// 鼓励每次只指定一件事，并躲开最近说过的句子。

export const CHEER_ANGLES = ['work', 'life', 'boss'] as const;
export type CheerAngle = (typeof CHEER_ANGLES)[number];

const ANGLE_KEY: Record<CheerAngle, string> = {
  work: 'cheerAngleWork',
  life: 'cheerAngleLife',
  boss: 'cheerAngleBoss',
};

export function cheerAngleKey(angle: string): string {
  if (angle === 'life' || angle === 'boss' || angle === 'work') return ANGLE_KEY[angle];
  return ANGLE_KEY.work;
}

export function cheerSnippet(text: string): string {
  return text.replace(/\s+/g, '').slice(0, 18);
}

export function pickAngle(recent: string[], random: () => number = Math.random): CheerAngle {
  const last = recent[recent.length - 1];
  const pool = CHEER_ANGLES.filter((item) => item !== last);
  const list = pool.length > 0 ? pool : [...CHEER_ANGLES];
  const index = Math.min(list.length - 1, Math.floor(random() * list.length));
  return list[index] ?? 'work';
}

export function cheerRepeats(text: string, recent: string[]): boolean {
  const next = cheerSnippet(text);
  if (next.length < 6) return false;
  return recent.some((item) => item.length >= 6 && (item === next || item.includes(next) || next.includes(item)));
}
