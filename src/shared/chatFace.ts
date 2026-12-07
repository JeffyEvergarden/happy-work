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

const FACE_SET = new Set<string>(CHAT_FACES);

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

export function guessChatFace(text: string): ChatFace {
  const haystack = text.toLowerCase();
  for (const rule of RULES) {
    if (rule.words.some((word) => haystack.includes(word.toLowerCase()))) return rule.face;
  }
  return 'content';
}

function unwrapMarker(line: string) {
  return line.trim().replace(/^[*_`~【\[（(「『]+|[*_`~】\]）)」』]+$/g, '').trim();
}

function faceFromLine(line: string): { face: ChatFace; rest: string } | null {
  const labeled = line.match(/^(?:face|表情)\s*[:=：]?\s*([a-z-]+)\s*(.*)$/i);
  const bare = line.match(/^([a-z-]+)$/i);
  const id = (labeled?.[1] || bare?.[1] || '').toLowerCase();
  if (!isChatFace(id)) return null;
  return { face: id, rest: (labeled?.[2] || '').trim() };
}

export function parseChatReply(raw: string): { face: ChatFace; text: string } {
  const source = raw.trim();
  const lines = source.split(/\r?\n/);
  const picked = faceFromLine(unwrapMarker(lines[0] || ''));
  if (picked) {
    const body = [...(picked.rest ? [picked.rest] : []), ...lines.slice(1)];
    while (body.length && unwrapMarker(body[0]).toLowerCase() === picked.face) body.shift();
    return { face: picked.face, text: body.join('\n').trim() };
  }
  return { face: guessChatFace(source), text: source };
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
