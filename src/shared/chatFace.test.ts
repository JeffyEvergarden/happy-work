import assert from 'node:assert/strict';
import test from 'node:test';
import { guessChatFace, parseChatReply, streamPreview } from './chatFace';

test('带表情标记的回复会拆出图名和正文', () => {
  const parsed = parseChatReply('face:laugh\n这个也好笑。');
  assert.equal(parsed.face, 'laugh');
  assert.equal(parsed.text, '这个也好笑。');
});

test('单独一行的表情名不会留在正文里', () => {
  const parsed = parseChatReply('delighted\n我是陪着你上班的那只。');
  assert.equal(parsed.face, 'delighted');
  assert.equal(parsed.text, '我是陪着你上班的那只。');
  assert.equal(parseChatReply('face:delighted\ndelighted\n我是陪着你上班的那只。').text, '我是陪着你上班的那只。');
  assert.equal(streamPreview('face:delig').length, 0);
  assert.equal(streamPreview('face:delighted\n真是的，我是多啦A梦。'), '真是的，我是多啦A梦。');
});

test('不认识的标记就按句子猜', () => {
  assert.equal(parseChatReply('face:nope\n你好呀').face, 'hello');
  assert.equal(guessChatFace('今天有点饿，想吃东西'), 'lick');
  assert.equal(guessChatFace('慢慢来，没事的'), 'content');
});
