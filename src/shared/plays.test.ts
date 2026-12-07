import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHEER_RARE, clockLabel, dayPartKey, judge, pickCheer, throwHand } from './plays';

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

test('鼓励会带上时间点', () => {
  assert.equal(dayPartKey(new Date(2026, 10, 2, 7, 30)), 'partMorning');
  assert.equal(dayPartKey(new Date(2026, 10, 2, 10, 55)), 'partForenoon');
  assert.equal(dayPartKey(new Date(2026, 10, 2, 15, 0)), 'partAfternoon');
  assert.equal(clockLabel(new Date(2026, 10, 2, 10, 55)), '10:55');
});
