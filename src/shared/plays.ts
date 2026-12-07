// 互动里的小玩法。鼓励不连着重复，大约六次里有一次掏出今天的那句。

export interface Cheer {
  key: string;
  image: string;
}

export const CHEERS: Cheer[] = [
  { key: 'cheerSoft', image: 'remind/love.png' },
  { key: 'cheerStay', image: 'remind/content.png' },
  { key: 'cheerSee', image: 'remind/blink.png' },
  { key: 'cheerLoose', image: 'remind/hello.png' },
  { key: 'cheerCount', image: 'remind/laugh.png' },
  { key: 'cheerPocket', image: 'remind/please.png' },
];

export const CHEER_RARE: Cheer = { key: 'cheerRare', image: 'normal/cheer.png' };

export function pickCheer(previous: string, random: () => number = Math.random): Cheer {
  if (random() < 1 / 6 && previous !== CHEER_RARE.key) return CHEER_RARE;
  const pool = CHEERS.filter((item) => item.key !== previous);
  const choices = pool.length ? pool : CHEERS;
  return choices[Math.floor(random() * choices.length)] ?? CHEERS[0];
}

export const HANDS = ['rock', 'scissors', 'paper'] as const;
export type Hand = (typeof HANDS)[number];
export type GuessResult = 'win' | 'lose' | 'draw';

export function throwHand(random: () => number = Math.random): Hand {
  return HANDS[Math.floor(random() * HANDS.length)] ?? 'rock';
}

export function dayPartKey(date: Date): string {
  const hour = date.getHours();
  if (hour < 5) return 'partNight';
  if (hour < 8) return 'partMorning';
  if (hour < 11) return 'partForenoon';
  if (hour < 13) return 'partNoon';
  if (hour < 17) return 'partAfternoon';
  if (hour < 19) return 'partEvening';
  return 'partNight';
}

export function clockLabel(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function judge(user: Hand, pet: Hand): GuessResult {
  if (user === pet) return 'draw';
  const userWins =
    (user === 'rock' && pet === 'scissors')
    || (user === 'scissors' && pet === 'paper')
    || (user === 'paper' && pet === 'rock');
  return userWins ? 'win' : 'lose';
}
