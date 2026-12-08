import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cheerRepeats, cheerSnippet, pickAngle } from './cheers';

test('鼓励主题不连着重复', () => {
  assert.equal(pickAngle(['work'], () => 0), 'life');
  assert.equal(pickAngle(['boss'], () => 0.99), 'life');
  assert.equal(pickAngle([], () => 0), 'work');
});

test('近义短句算重复', () => {
  const said = cheerSnippet('别怕，这点事我看着呢。');
  assert.equal(cheerRepeats('别怕，这点事我看着呢。慢慢来。', [said]), true);
  assert.equal(cheerRepeats('午饭吃了吗，我有点饿。', [said]), false);
});
