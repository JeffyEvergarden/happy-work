import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHEER_RARE, clockLabel, dayPartKey, fortuneFor, judge, pickCheer, pickSide, throwHand, DECISIONS } from './plays';

test('随机鼓励偶尔掏出今天的那句，并且不连着重复', () => {
  assert.equal(pickCheer('', () => 0).key, CHEER_RARE.key);
  const again = pickCheer('cheerSoft', () => 0.9);
  assert.notEqual(again.key, 'cheerSoft');
  assert.notEqual(again.key, CHEER_RARE.key);
});

test('猜拳分出胜负', () => {
  assert.equal(judge('rock', 'scissors'), 'win');
  assert.equal(judge('rock', 'paper'), 'lose');
  assert.equal(judge('paper', 'paper'), 'draw');
  assert.equal(throwHand(() => 0), 'rock');
});

test('同一天抽到同一张签，换一天可以换', () => {
  const today = fortuneFor('2026-12-09');
  assert.equal(fortuneFor('2026-12-09'), today);
  const other = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].some((day) => fortuneFor(day).line !== today.line);
  assert.equal(other, true);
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
