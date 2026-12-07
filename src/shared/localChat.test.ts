import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localReply } from './localChat';

test('没钥匙时，场景短句用本地的话接住', () => {
  const stuck = localReply('zh-CN', '这事卡住了。');
  assert.equal(stuck.face, 'please');
  assert.match(stuck.text, /卡在这儿/);
  assert.match(localReply('zh-CN', '今天随便聊聊').text, /钥匙/);
  assert.equal(localReply('en', "I'm stuck.").face, 'please');
});
