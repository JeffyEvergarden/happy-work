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

export type GuessMood = 'play' | 'last' | 'work' | 'stop';

// 前三把照常，第四把预告收手，第五把催回去，第六把起不上了。
export function guessMood(count: number): GuessMood {
  if (count >= 6) return 'stop';
  if (count === 5) return 'work';
  if (count === 4) return 'last';
  return 'play';
}

export function guessFace(mood: GuessMood, result: GuessResult): string {
  if (mood === 'stop' || mood === 'last') return 'remind/side-eye.png';
  if (mood === 'work') return 'remind/please.png';
  if (result === 'win') return 'remind/delighted.png';
  if (result === 'lose') return 'remind/cheeky.png';
  return 'remind/blink.png';
}

export function guessTail(mood: GuessMood, result: GuessResult): string | null {
  if (mood === 'last') return 'guessLast';
  if (mood === 'work') return 'guessWork';
  if (mood === 'play' && result !== 'win') return 'guessAgain';
  return null;
}

export function stayBeat(count: number): { image: string; key: string } {
  if (count >= 3) return { image: 'remind/side-eye.png', key: 'stayWork' };
  if (count === 2) return { image: 'remind/wave.png', key: 'stayStill' };
  return { image: 'remind/content.png', key: 'stayHere' };
}

export const TREAT_LIMIT = 2;

export function treatSpeechKey(eatenAfter: number): 'treatSpeech' | 'treatLast' {
  return eatenAfter >= TREAT_LIMIT ? 'treatLast' : 'treatSpeech';
}

export interface FortuneSlip {
  rank: 'high' | 'mid' | 'low';
  image: string;
  line: string;
}

export const FORTUNES: FortuneSlip[] = [
  { rank: 'high', image: 'remind/delighted.png', line: 'fortuneSlip1' },
  { rank: 'high', image: 'remind/love.png', line: 'fortuneSlip2' },
  { rank: 'mid', image: 'remind/content.png', line: 'fortuneSlip3' },
  { rank: 'mid', image: 'remind/blink.png', line: 'fortuneSlip4' },
  { rank: 'low', image: 'remind/hello.png', line: 'fortuneSlip5' },
  { rank: 'low', image: 'normal/steady.png', line: 'fortuneSlip6' },
];

export function fortuneRankOf(text: string): FortuneSlip['rank'] {
  const head = text.slice(0, 40);
  if (/小吉|平签|平籤|末吉|Small luck/i.test(head)) return 'low';
  if (/上吉|上签|上籤|大吉|Good luck/i.test(head)) return 'high';
  if (/中吉|中签|中籤|Even luck/i.test(head)) return 'mid';
  return 'mid';
}

export function fortuneFace(rank: FortuneSlip['rank']): string {
  if (rank === 'high') return 'remind/delighted.png';
  if (rank === 'low') return 'remind/hello.png';
  return 'remind/content.png';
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
  {
    id: 'reply',
    menu: 'decideReply',
    sides: [
      { key: 'decideReplyNow', image: 'remind/hello.png' },
      { key: 'decideReplyLater', image: 'remind/blink.png' },
    ],
  },
  {
    id: 'meet',
    menu: 'decideMeet',
    sides: [
      { key: 'decideMeetNow', image: 'remind/wave.png' },
      { key: 'decideMeetLater', image: 'remind/content.png' },
    ],
  },
];

// 求捏：把脸送过来。亲嘴、爱心、吐舌不像在求捏。
export const PINCH_INVITES = [
  'remind/cheeky.png',
  'remind/wave-playful.png',
  'remind/delighted.png',
] as const;

// 被捏到：吃惊、求饶、不乐意、脸红。全身害羞图和半身图不是同一裁切，眨眼睛和大笑也不像刚被捏。
export const PINCH_REACTIONS = [
  'remind/surprise.png',
  'remind/please.png',
  'remind/side-eye.png',
  'remind/content.png',
] as const;

export const PINCH_LINES = ['pinchSoft', 'pinchAgain', 'pinchEnough', 'pinchGive'] as const;

// 前三次照常把脸送回来。第四次收住，第五次才喊痛，再捏才升级到那两张动图。
export function pinchBeat(count: number):
  | { stage: 'play' }
  | { stage: 'sore' | 'ouch' | 'yell' | 'leave'; image: string; key: string } {
  if (count >= 7) return { stage: 'leave', image: 'funny/dizzy.gif', key: 'pinchLeave' };
  if (count === 6) return { stage: 'yell', image: 'funny/yell.gif', key: 'pinchHurt' };
  if (count === 5) return { stage: 'ouch', image: 'remind/please.png', key: 'pinchOuch' };
  if (count === 4) return { stage: 'sore', image: 'remind/side-eye.png', key: 'pinchEnough' };
  return { stage: 'play' };
}

export function pickDifferent(options: readonly string[], previous: string, random: () => number = Math.random): string {
  const pool = options.filter((item) => item !== previous);
  const choices = pool.length ? pool : [...options];
  return choices[Math.floor(random() * choices.length)] ?? options[0];
}

export function pickPinch(previous: string, random: () => number = Math.random): string {
  const pool = PINCH_LINES.filter((key) => key !== previous);
  const choices = pool.length ? pool : [...PINCH_LINES];
  return choices[Math.floor(random() * choices.length)] ?? PINCH_LINES[0];
}

export function pickSide(sides: [DecideSide, DecideSide], previous: string, random: () => number = Math.random): DecideSide {
  const pool = sides.filter((side) => side.key !== previous);
  const choices = pool.length ? pool : sides;
  return choices[Math.floor(random() * choices.length)] ?? sides[0];
}
