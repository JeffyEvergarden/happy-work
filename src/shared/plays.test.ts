import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHEER_RARE, PINCH_INVITES, PINCH_REACTIONS, clockLabel, dayPartKey, fortuneFace, fortuneFor, fortuneRankOf, guessFace, guessMood, guessTail, judge, pickCheer, pickDifferent, pickPinch, pinchBeat, pickSide, stayBeat, throwHand, treatSpeechKey, DECISIONS } from './plays';

test('随机鼓励偶尔掏出今天的那句，并且不连着重复', () => {
  assert.equal(pickCheer('', () => 0).key, CHEER_RARE.key);
  const again = pickCheer('cheerSoft', () => 0.9);
  assert.notEqual(again.key, 'cheerSoft');
  assert.notEqual(again.key, CHEER_RARE.key);
});

test('猜拳分出胜负，猜多了才催回去做事', () => {
  assert.equal(judge('rock', 'scissors'), 'win');
  assert.equal(judge('rock', 'paper'), 'lose');
  assert.equal(judge('paper', 'paper'), 'draw');
  assert.equal(throwHand(() => 0), 'rock');
  assert.equal(guessMood(3), 'play');
  assert.equal(guessMood(4), 'last');
  assert.equal(guessMood(5), 'work');
  assert.equal(guessMood(6), 'stop');
  assert.equal(guessTail('play', 'lose'), 'guessAgain');
  assert.equal(guessTail('play', 'win'), null);
  assert.equal(guessTail('last', 'win'), 'guessLast');
  assert.equal(guessTail('work', 'draw'), 'guessWork');
  assert.equal(guessFace('stop', 'win'), 'remind/side-eye.png');
});

test('在旁边越点越把人送回去做事', () => {
  assert.equal(stayBeat(1).key, 'stayHere');
  assert.equal(stayBeat(2).key, 'stayStill');
  assert.equal(stayBeat(3).key, 'stayWork');
});

test('铜锣烧第二口是最后一口', () => {
  assert.equal(treatSpeechKey(1), 'treatSpeech');
  assert.equal(treatSpeechKey(2), 'treatLast');
});

test('签等认第一行', () => {
  assert.equal(fortuneRankOf('上吉\n窗下有光'), 'high');
  assert.equal(fortuneRankOf('小吉\n别硬扛'), 'low');
  assert.equal(fortuneRankOf('Even luck\nFinish the piece'), 'mid');
  assert.equal(fortuneFace('high'), 'remind/delighted.png');
});

test('同一天抽到同一张签，换一天可以换', () => {
  const today = fortuneFor('2026-12-09');
  assert.equal(fortuneFor('2026-12-09'), today);
  const other = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].some((day) => fortuneFor(day).line !== today.line);
  assert.equal(other, true);
});

test('捏一捏两步的表情不连着重复', () => {
  assert.equal(pickDifferent(PINCH_INVITES, PINCH_INVITES[0], () => 0), PINCH_INVITES[1]);
  assert.equal(pickDifferent(PINCH_REACTIONS, PINCH_REACTIONS[2], () => 0) === PINCH_REACTIONS[2], false);
});

test('捏一捏不连着说同一句', () => {
  assert.equal(pickPinch('', () => 0), 'pinchSoft');
  assert.equal(pickPinch('pinchSoft', () => 0), 'pinchAgain');
});

test('捏满五次才喊痛，再捏才换成动图', () => {
  assert.equal(pinchBeat(3).stage, 'play');
  const sore = pinchBeat(4);
  const ouch = pinchBeat(5);
  const yell = pinchBeat(6);
  const leaving = pinchBeat(7);
  assert.equal(sore.stage, 'sore');
  assert.equal(ouch.stage, 'ouch');
  assert.equal(yell.stage, 'yell');
  assert.equal(leaving.stage, 'leave');
  assert.equal(sore.key, 'pinchEnough');
  assert.equal(ouch.key, 'pinchOuch');
  assert.equal(ouch.image, 'remind/please.png');
  assert.equal(yell.image, 'funny/yell.gif');
  assert.equal(leaving.image, 'funny/dizzy.gif');
  assert.equal(pinchBeat(8).stage, 'leave');
});

test('拿主意不连着选同一边', () => {
  const sides = DECISIONS[0].sides;
  const first = pickSide(sides, '', () => 0);
  assert.equal(pickSide(sides, first.key, () => 0).key === first.key, false);
});

test('鼓励会带上时间点', () => {
  assert.equal(dayPartKey(new Date(2026, 10, 2, 7, 30)), 'partMorning');
  assert.equal(dayPartKey(new Date(2026, 10, 2, 10, 55)), 'partForenoon');
  assert.equal(dayPartKey(new Date(2026, 10, 2, 15, 0)), 'partAfternoon');
  assert.equal(clockLabel(new Date(2026, 10, 2, 10, 55)), '10:55');
});
