// 没填密钥时，打招呼和场景短句在本地接住。接着聊才需要 DeepSeek。

import { t } from './i18n';

const PAIRS: Array<[string, string, string]> = [
  ['chatLineBefore', 'chatReplyBefore', 'hello'],
  ['chatLineStuck', 'chatReplyStuck', 'please'],
  ['chatLineTired', 'chatReplyTired', 'content'],
  ['chatLineLunch', 'chatReplyLunch', 'laugh'],
  ['chatLineSoon', 'chatReplySoon', 'wave'],
  ['chatLineAfter', 'chatReplyAfter', 'content'],
  ['chatLineRest', 'chatReplyRest', 'blink'],
];

export function localReply(locale: string, userText: string): { text: string; face: string } {
  const said = userText.trim();
  for (const [lineKey, replyKey, face] of PAIRS) {
    if (said && said === t(locale, lineKey)) return { text: t(locale, replyKey), face };
  }
  return { text: t(locale, 'chatReplyNeedKey'), face: 'side-eye' };
}
