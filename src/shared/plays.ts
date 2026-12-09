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

export interface FortuneSlip {
  rank: 'high' | 'mid' | 'low';
  image: string;
  line: string;
}

export const FORTUNES: FortuneSlip[] = [
  { rank: 'high', image: 'remind/delighted.png', line: 'fortuneLine1' },
  { rank: 'high', image: 'remind/laugh.png', line: 'fortuneLine2' },
  { rank: 'high', image: 'remind/love.png', line: 'fortuneLine3' },
  { rank: 'mid', image: 'remind/content.png', line: 'fortuneLine4' },
  { rank: 'mid', image: 'remind/blink.png', line: 'fortuneLine5' },
  { rank: 'mid', image: 'remind/hello.png', line: 'fortuneLine6' },
  { rank: 'low', image: 'normal/steady.png', line: 'fortuneLine7' },
  { rank: 'low', image: 'remind/please.png', line: 'fortuneLine8' },
];

const RANK_KEY = { high: 'fortuneRankHigh', mid: 'fortuneRankMid', low: 'fortuneRankLow' } as const;

export function fortuneRankKey(rank: FortuneSlip['rank']): string {
  return RANK_KEY[rank];
}

export function fortuneFor(dateKey: string): FortuneSlip {
  let hash = 2166136261;
  for (let index = 0; index < dateKey.length; index += 1) {
    hash ^= dateKey.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return FORTUNES[(hash >>> 0) % FORTUNES.length] ?? FORTUNES[0];
}

export interface DecideSide {
  key: string;
  image: string;
}

export interface Decision {
  id: string;
  menu: string;
  sides: [DecideSide, DecideSide];
}

export const DECISIONS: Decision[] = [
  {
    id: 'rest',
    menu: 'decideRest',
    sides: [
      { key: 'decideRestStay', image: 'remind/content.png' },
      { key: 'decideRestWalk', image: 'remind/wave.png' },
    ],
  },
  {
    id: 'lunch',
    menu: 'decideLunch',
    sides: [
      { key: 'decideLunchGood', image: 'remind/lick.png' },
      { key: 'decideLunchSimple', image: 'remind/blink.png' },
    ],
  },
  {
    id: 'hard',
    menu: 'decideHard',
    sides: [
      { key: 'decideHardFirst', image: 'normal/steady.png' },
      { key: 'decideEasyFirst', image: 'remind/hello.png' },
    ],
  },
];

export function pickSide(sides: [DecideSide, DecideSide], previous: string, random: () => number = Math.random): DecideSide {
  const pool = sides.filter((side) => side.key !== previous);
  const choices = pool.length ? pool : sides;
  return choices[Math.floor(random() * choices.length)] ?? sides[0];
}
