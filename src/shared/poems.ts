// 念诗容易反复落到同一首。这里负责抽出开头、换题材，以及模型还在重复时的备用原句。

export const POEM_THEMES = [
  '送别',
  '山水',
  '田园',
  '边塞',
  '咏物',
  '节日',
  '春雨',
  '秋色',
  '饮酒',
  '江上',
  '花木',
  '儿童',
] as const;

export interface SparePoem {
  key: string;
  theme: string;
  body: string;
}

export const SPARE_POEMS: SparePoem[] = [
  { key: '床前明月光', theme: '思乡', body: '床前明月光，疑是地上霜。\n举头望明月，低头思故乡。' },
  { key: '春眠不觉晓', theme: '春雨', body: '春眠不觉晓，处处闻啼鸟。\n夜来风雨声，花落知多少。' },
  { key: '白日依山尽', theme: '山水', body: '白日依山尽，黄河入海流。\n欲穷千里目，更上一层楼。' },
  { key: '锄禾日当午', theme: '田园', body: '锄禾日当午，汗滴禾下土。\n谁知盘中餐，粒粒皆辛苦。' },
  { key: '红豆生南国', theme: '咏物', body: '红豆生南国，春来发几枝。\n愿君多采撷，此物最相思。' },
  { key: '空山不见人', theme: '山水', body: '空山不见人，但闻人语响。\n返景入深林，复照青苔上。' },
  { key: '千山鸟飞绝', theme: '江上', body: '千山鸟飞绝，万径人踪灭。\n孤舟蓑笠翁，独钓寒江雪。' },
  { key: '松下问童子', theme: '儿童', body: '松下问童子，言师采药去。\n只在此山中，云深不知处。' },
  { key: '独在异乡为异客', theme: '节日', body: '独在异乡为异客，每逢佳节倍思亲。\n遥知兄弟登高处，遍插茱萸少一人。' },
  { key: '两个黄鹂鸣翠柳', theme: '春雨', body: '两个黄鹂鸣翠柳，一行白鹭上青天。\n窗含西岭千秋雪，门泊东吴万里船。' },
  { key: '渭城朝雨浥轻尘', theme: '送别', body: '渭城朝雨浥轻尘，客舍青青柳色新。\n劝君更尽一杯酒，西出阳关无故人。' },
  { key: '移舟泊烟渚', theme: '江上', body: '移舟泊烟渚，日暮客愁新。\n野旷天低树，江清月近人。' },
  { key: '绿蚁新醅酒', theme: '饮酒', body: '绿蚁新醅酒，红泥小火炉。\n晚来天欲雪，能饮一杯无。' },
  { key: '独坐幽篁里', theme: '花木', body: '独坐幽篁里，弹琴复长啸。\n深林人不知，明月来相照。' },
  { key: '寒雨连江夜入吴', theme: '送别', body: '寒雨连江夜入吴，平明送客楚山孤。\n洛阳亲友如相问，一片冰心在玉壶。' },
  { key: '葡萄美酒夜光杯', theme: '边塞', body: '葡萄美酒夜光杯，欲饮琵琶马上催。\n醉卧沙场君莫笑，古来征战几人回。' },
];

const MARK = /[，。、！？；：,.!?;:\s「」『』“”‘’·・]/g;

function cjk(text: string) {
  return text.replace(MARK, '');
}

function isHalf(text: string) {
  return text.length === 5 || text.length === 7;
}

// 取诗的第一句。口语开场没有「五字，五字」这种结构，不会被当成诗。
export function poemKey(text: string): string {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    if (/^(?:face|表情)\s*[:：=]/i.test(line)) continue;
    const halves = line.split(/[，,]/).map(cjk).filter(Boolean);
    if (halves.length >= 2 && halves.every(isHalf)) return halves[0];
    const bare = cjk(line);
    if (bare.length === 10 || bare.length === 14) return bare.slice(0, bare.length / 2);
    if (isHalf(bare)) return bare;
  }
  return '';
}

export function pickTheme(used: string[], random: () => number = Math.random): string {
  const recent = new Set(used.slice(-4));
  const pool = POEM_THEMES.filter((theme) => !recent.has(theme));
  const choices = pool.length ? pool : [...POEM_THEMES];
  return choices[Math.floor(random() * choices.length)] ?? POEM_THEMES[0];
}

export function pickSpare(banned: string[], random: () => number = Math.random): SparePoem {
  const blocked = new Set(banned);
  const fresh = SPARE_POEMS.filter((poem) => !blocked.has(poem.key));
  if (fresh.length) return fresh[Math.floor(random() * fresh.length)] ?? fresh[0];
  for (const key of banned) {
    const found = SPARE_POEMS.find((poem) => poem.key === key);
    if (found) return found;
  }
  return SPARE_POEMS[0];
}
