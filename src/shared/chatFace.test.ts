import assert from 'node:assert/strict';
import test from 'node:test';
import { faceImage, guessChatFace, guessPetFace, parseChatReply, parsePetReply, streamPreview } from './chatFace';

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

test('鼓励和念诗能用上以前没进轮播的图', () => {
  const side = parsePetReply('face:side-eye\n哼，那个主管又怎样。');
  assert.equal(side.face, 'side-eye');
  assert.equal(side.text, '哼，那个主管又怎样。');
  const steady = parsePetReply('face:steady\n别怕。');
  assert.equal(steady.face, 'steady');
  assert.equal(steady.text, '别怕。');
  assert.equal(faceImage('steady'), 'normal/steady.png');
  assert.equal(faceImage('wave-playful'), 'remind/wave-playful.png');
  assert.equal(faceImage('tongue'), 'remind/tongue.png');
  assert.equal(faceImage('lick'), 'remind/lick.png');
  assert.equal(faceImage('cheeky'), 'remind/cheeky.png');
  assert.equal(faceImage('surprise'), 'remind/surprise.png');
  assert.equal(faceImage('nope'), 'remind/delighted.png');
  assert.equal(guessPetFace('别怕领导'), 'steady');
  assert.equal(guessPetFace('想吃铜锣烧'), 'lick');
  assert.equal(parseChatReply('face:steady\n你好呀').face, 'hello');
});
