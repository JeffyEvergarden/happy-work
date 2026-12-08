import assert from 'node:assert/strict';
import test from 'node:test';
import { pickSpare, pickTheme, poemKey, POEM_THEMES } from './poems';

test('能从念诗的回复里认出开头，口语不算', () => {
  const spoken = '嗯，我想起一首。\n床前明月光，疑是地上霜。\n举头望明月，低头思故乡。\n想家的话，我在。';
  assert.equal(poemKey(spoken), '床前明月光');
  assert.equal(poemKey('渭城朝雨浥轻尘，客舍青青柳色新。'), '渭城朝雨浥轻尘');
  assert.equal(poemKey('嗯，我想起一首。'), '');
});

test('题材会避开最近用过的', () => {
  const used = POEM_THEMES.slice(0, 4);
  const theme = pickTheme([...used], () => 0);
  assert.equal(used.some((item) => item === theme), false);
});

test('备用诗避开刚念过的开头', () => {
  const spare = pickSpare(['床前明月光', '春眠不觉晓'], () => 0);
  assert.equal(spare.key === '床前明月光' || spare.key === '春眠不觉晓', false);
});
