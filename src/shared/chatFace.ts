// 表情只使用 remind 目录里已有的图。模型用第一行标记，标记拿不出来就按句子猜。

export const CHAT_FACES = [
  'hello',
  'content',
  'blink',
  'please',
  'love',
  'delighted',
  'laugh',
  'kiss',
  'wave',
  'wave-playful',
  'cheeky',
  'surprise',
  'side-eye',
  'tongue',
  'lick',
] as const;

export type ChatFace = (typeof CHAT_FACES)[number];

// 聊天用的图都在 remind。鼓励和念诗再多一张抱手的，平时没有任何场景用到它。
export const PET_FACES = [...CHAT_FACES, 'steady'] as const;

export type PetFace = (typeof PET_FACES)[number];

const FACE_SET = new Set<string>(CHAT_FACES);
const PET_FACE_SET = new Set<string>(PET_FACES);

const FACE_IMAGE: Record<PetFace, string> = {
  hello: 'remind/hello.png',
  content: 'remind/content.png',
  blink: 'remind/blink.png',
  please: 'remind/please.png',
  love: 'remind/love.png',
  delighted: 'remind/delighted.png',
  laugh: 'remind/laugh.png',
  kiss: 'remind/kiss.png',
  wave: 'remind/wave.png',
  'wave-playful': 'remind/wave-playful.png',
  cheeky: 'remind/cheeky.png',
  surprise: 'remind/surprise.png',
  'side-eye': 'remind/side-eye.png',
  tongue: 'remind/tongue.png',
  lick: 'remind/lick.png',
  steady: 'normal/steady.png',
};

const RULES: { face: ChatFace; words: string[] }[] = [
  { face: 'lick', words: ['吃', '饿', '铜锣烧', 'hungry', '食べ', 'お腹'] },
  { face: 'kiss', words: ['亲', '么么', '爱你', 'kiss', '大好き'] },
  { face: 'love', words: ['喜欢', '抱抱', '想你', 'love', 'ありがとう', '陪'] },
  { face: 'laugh', words: ['哈哈', '笑死', '好笑', 'haha', 'lol', 'ふふ', 'あは', '笑'] },
  { face: 'delighted', words: ['太好', '开心', '厉害', '成功', 'yay', 'great', 'うれしい', 'やった', '棒'] },
  { face: 'surprise', words: ['什么', '真的假', '不会吧', 'wow', 'まさか', 'びっくり', '咦'] },
  { face: 'please', words: ['拜托', '求你', '帮帮', 'please', 'お願い', '助けて'] },
  { face: 'side-eye', words: ['哼', '又来', '无语', 'sigh', 'やれやれ', '烦'] },
  { face: 'cheeky', words: ['调皮', '嘿嘿', 'tease', 'いたずら'] },
  { face: 'tongue', words: ['开玩笑', '骗你', 'joke', '冗談'] },
  { face: 'wave', words: ['再见', '拜拜', '晚安', 'bye', 'おやすみ', 'じゃあね'] },
  { face: 'wave-playful', words: ['挥手', '嗨喽'] },
  { face: 'blink', words: ['想想', '也许', '不确定', 'hmm', '考え', 'どうしよう'] },
  { face: 'hello', words: ['你好', '来啦', 'hello', '嗨', 'おはよう', 'こんにちは', '在吗', 'hi'] },
  { face: 'content', words: ['没事', '慢慢', '安心', '好的', 'ok', '大丈夫', 'うん'] },
];

export function isChatFace(value: string): value is ChatFace {
  return FACE_SET.has(value);
}

export function isPetFace(value: string): value is PetFace {
  return PET_FACE_SET.has(value);
}

export function faceImage(face: string): string {
  if (isPetFace(face)) return FACE_IMAGE[face];
  return FACE_IMAGE.delighted;
}

export function guessChatFace(text: string): ChatFace {
  const haystack = text.toLowerCase();
  for (const rule of RULES) {
    if (rule.words.some((word) => haystack.includes(word.toLowerCase()))) return rule.face;
  }
  return 'content';
}

export function guessPetFace(text: string): PetFace {
  const haystack = text.toLowerCase();
  const steady = ['别怕', '不怕', '不要怕', '挺住', '交給我', '交给我'];
  if (steady.some((word) => haystack.includes(word))) return 'steady';
  return guessChatFace(text);
}

function unwrapMarker(line: string) {
  return line.trim().replace(/^[*_`~【\[（(「『]+|[*_`~】\]）)」』]+$/g, '').trim();
}

function faceFromLine(line: string, allowed: Set<string>): { face: string; rest: string } | null {
  const labeled = line.match(/^(?:face|表情)\s*[:=：]?\s*([a-z-]+)\s*(.*)$/i);
  const bare = line.match(/^([a-z-]+)$/i);
  const id = (labeled?.[1] || bare?.[1] || '').toLowerCase();
  if (!allowed.has(id)) return null;
  return { face: id, rest: (labeled?.[2] || '').trim() };
}

function parseMarked(raw: string, allowed: readonly string[], guess: (text: string) => string) {
  const source = raw.trim();
  const lines = source.split(/\r?\n/);
  const picked = faceFromLine(unwrapMarker(lines[0] || ''), new Set(allowed));
  if (picked) {
    const body = [...(picked.rest ? [picked.rest] : []), ...lines.slice(1)];
    while (body.length && unwrapMarker(body[0]).toLowerCase() === picked.face) body.shift();
    return { face: picked.face, text: body.join('\n').trim() };
  }
  return { face: guess(source), text: source };
}

export function parseChatReply(raw: string): { face: ChatFace; text: string } {
  const parsed = parseMarked(raw, CHAT_FACES, guessChatFace);
  return { face: parsed.face as ChatFace, text: parsed.text };
}

export function parsePetReply(raw: string): { face: PetFace; text: string } {
  const parsed = parseMarked(raw, PET_FACES, guessPetFace);
  return { face: parsed.face as PetFace, text: parsed.text };
}

// 第一行还在长的时候先不显示，避免表情编号漏进气泡。
export function streamPreview(raw: string): string {
  const source = raw.replace(/\r/g, '');
  const breakAt = source.indexOf('\n');
  const first = unwrapMarker(breakAt === -1 ? source : source.slice(0, breakAt));
  const bare = first.toLowerCase();
  const labeled = /^(?:face|表情)\s*[:=：]?\s*[a-z-]*$/i.test(first);
  const partialFace = CHAT_FACES.some((face) => face.startsWith(bare));
  if (breakAt === -1 && (!first || labeled || partialFace)) return '';
  return parseChatReply(source).text;
}

export function faceRule(locale: string): string {
  const names = CHAT_FACES.join(', ');
  if (locale.startsWith('ja')) {
    return `返答の最初の行は face:表情 だけにする。表情は次のいずれか: ${names}。挨拶は hello、安心は content、迷いが blink、頼みは please、優しいは love、喜びは delighted、おかしさは laugh、親しみは kiss、別れは wave、からかいが cheeky か wave-playful、驚きは surprise、呆れは side-eye、冗談は tongue、食べ物は lick。次の行から話す。表情の英単語を本文に書かない。印の説明はしない。`;
  }
  if (locale.startsWith('en')) {
    return `The first line of every reply must be only face:emotion. emotion is one of: ${names}. hello for greetings, content for calm, blink for unsure, please for a request, love for affection, delighted for good news, laugh for funny, kiss for fondness, wave for goodbye, cheeky or wave-playful for teasing, surprise for shock, side-eye for a mild complaint, tongue for a joke, lick for food. The spoken reply starts on the next line. Never write the emotion name in the spoken reply. Do not explain the marker.`;
  }
  if (locale === 'zh-TW') {
    return `每一則回覆的第一行只能是 face:表情。表情只能是：${names}。打招呼用 hello，安心用 content，為難用 blink，請求用 please，心軟用 love，高興用 delighted，好笑用 laugh，親暱用 kiss，道別用 wave，調皮用 cheeky 或 wave-playful，吃驚用 surprise，無奈用 side-eye，開玩笑用 tongue，提到吃的用 lick。下一行才是要說的話。正文不要寫出表情的英文名。不要解釋這個標記。`;
  }
  return `每一则回复的第一行只能是 face:表情。表情只能是：${names}。打招呼用 hello，安心用 content，为难用 blink，请求用 please，心软用 love，高兴用 delighted，好笑用 laugh，亲昵用 kiss，道别用 wave，调皮用 cheeky 或 wave-playful，吃惊用 surprise，无奈用 side-eye，开玩笑用 tongue，提到吃的用 lick。下一行才是要说的话。正文不要写出表情的英文名。不要解释这个标记。`;
}

// 鼓励和念诗按这一句的情绪选图。侧目、吐舌、舔嘴、调皮、吃惊、俏皮挥手以前不在提醒轮播里，对得上就要用。
export function petFaceRule(locale: string, kind: 'cheer' | 'poem'): string {
  const names = PET_FACES.join(', ');
  const poem = kind === 'poem';
  if (locale.startsWith('ja')) {
    return `返答の最初の行は face:表情 だけ。表情は次だけ: ${names}。この${poem ? '詩' : '応援'}の気持ちに合うものを選ぶ。love、content、delighted を毎回使わない。寄り添いは love、親しみは kiss、安心は content、迷いは blink、頼みが please、挨拶は hello、別れは wave、喜びは delighted、おかしさは laugh、得意や「怖がらなくていい」は cheeky、腕を組んで踏ん張るのは steady、驚きは surprise、軽い呆れは side-eye、冗談は tongue、食べ物は lick、元気な手振りは wave-playful。${poem ? '詩そのものの気分で選ぶ。前置きの慌てで blink にしない。郷愁や静けさは content、陽気は laugh か wave-playful、気合は steady、別れは wave。' : '怖がる上司の話は steady、cheeky、side-eye のどれか。暮らしが好きなら love、kiss、lick。目の前の仕事が好きなら delighted か content。'}次の行から話す。表情の英単語を本文に書かない。`;
  }
  if (locale.startsWith('en')) {
    return `The first line must be only face:emotion. emotion is one of: ${names}. Pick the one that matches this ${poem ? 'poem' : 'cheer'}. Do not keep using love, content, or delighted. love for softness, kiss for fondness, content for calm, blink for hesitation, please for a request, hello for greeting, wave for goodbye, delighted for joy, laugh for funny, cheeky for teasing or "don't be afraid", steady for arms-crossed courage, surprise for shock, side-eye for a small scoff, tongue for a joke, lick for food, wave-playful for a playful wave. ${poem ? 'Match the poem, not the flustered lead-in. Homesick or quiet is content, lively is laugh or wave-playful, bold is steady, parting is wave.' : 'Not fearing the boss can be steady, cheeky, or side-eye. Loving ordinary life can be love, kiss, or lick. Loving the work in front of them can be delighted or content.'} The spoken reply starts on the next line. Never write the emotion name in the spoken reply.`;
  }
  if (locale === 'zh-TW') {
    return `每一則回覆的第一行只能是 face:表情。表情只能是：${names}。要配這一句${poem ? '詩' : '鼓勵'}的情緒，不要每次都用 love、content 或 delighted。心軟用 love，親暱用 kiss，安心用 content，為難用 blink，拜託用 please，打招呼用 hello，道別用 wave，高興用 delighted，好笑用 laugh，調皮或叫人別怕用 cheeky，抱著手挺住用 steady，吃驚用 surprise，哼一聲用 side-eye，開玩笑用 tongue，嘴饞用 lick，俏皮揮手用 wave-playful。${poem ? '按詩本身的情緒選，不要因為開頭那句小慌就用 blink。思鄉、安靜用 content，歡快用 laugh 或 wave-playful，豪氣用 steady，離別用 wave。' : '叫人別怕主管可以用 steady、cheeky 或 side-eye。愛普通生活可以用 love、kiss 或 lick。愛眼前的事可以用 delighted 或 content。'}下一行才是要說的話。正文不要寫出表情的英文名。不要解釋這個標記。`;
  }
  return `每一则回复的第一行只能是 face:表情。表情只能是：${names}。要配这一句${poem ? '诗' : '鼓励'}的情绪，不要每次都用 love、content 或 delighted。心软用 love，亲昵用 kiss，安心用 content，为难用 blink，拜托用 please，打招呼用 hello，道别用 wave，高兴用 delighted，好笑用 laugh，调皮或叫人别怕用 cheeky，抱着手挺住用 steady，吃惊用 surprise，哼一声用 side-eye，开玩笑用 tongue，嘴馋用 lick，俏皮挥手用 wave-playful。${poem ? '按诗本身的情绪选，不要因为开头那句小慌就用 blink。思乡、安静用 content，欢快用 laugh 或 wave-playful，豪气用 steady，离别用 wave。' : '叫人别怕领导可以用 steady、cheeky 或 side-eye。爱普通生活可以用 love、kiss 或 lick。爱眼前的事可以用 delighted 或 content。'}下一行才是要说的话。正文不要写出表情的英文名。不要解释这个标记。`;
}
