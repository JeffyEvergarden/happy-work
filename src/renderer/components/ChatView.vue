<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { petImage } from '../assets/pets/images';
import { guessChatFace, parseChatReply, streamPreview } from '../../shared/chatFace';
import { useI18n } from '../composables/useI18n';
import copyIcon from '../assets/icons/copy.svg?url';
import checkIcon from '../assets/icons/check.svg?url';
import retryIcon from '../assets/icons/retry.svg?url';
import closeIcon from '../assets/icons/close.svg?url';
import type { ChatSnapshot, ChatThreadInfo, ChatTurn } from '../../shared/types';

const { t, setLocale } = useI18n();
const api = window.api;
const draft = ref('');
const query = ref('');
const sending = ref(false);
const error = ref('');
const threadId = ref('');
const threads = ref<ChatThreadInfo[]>([]);
const turns = ref<ChatTurn[]>([]);
const scroller = ref<HTMLElement | null>(null);
const box = ref<HTMLTextAreaElement | null>(null);
const stick = ref(true);
const copied = ref(-1);
const editingId = ref('');
const editingTitle = ref('');
const nameBox = ref<HTMLInputElement | null>(null);
let skipNameCommit = false;
const liveText = ref('');
let typeTarget = '';
let typeTimer = 0;
let stopDelta = () => {};

const suggestionGroups = computed(() => [
  { label: t('chatSceneBefore'), lines: [t('chatLineBefore')] },
  { label: t('chatSceneWork'), lines: [t('chatLineStuck'), t('chatLineTired')] },
  { label: t('chatSceneLunch'), lines: [t('chatLineLunch')] },
  { label: t('chatSceneAfter'), lines: [t('chatLineSoon'), t('chatLineAfter')] },
  { label: t('chatSceneRest'), lines: [t('chatLineRest')] },
]);
const shownThreads = computed(() => {
  const needle = query.value.trim().toLowerCase();
  if (!needle) return threads.value;
  return threads.value.filter((thread) => thread.title.toLowerCase().includes(needle));
});
const portraitFace = computed(() => {
  if (sending.value) return guessChatFace(liveText.value || '你好');
  const last = turns.value[turns.value.length - 1];
  if (!last) return 'hello';
  if (last.role === 'assistant' && last.face) return last.face;
  return guessChatFace(last.content);
});
const portrait = computed(() => petImage(`remind/${portraitFace.value}.png`));

function faceSrc(turn: ChatTurn) {
  return petImage(`remind/${turn.face || guessChatFace(turn.content)}.png`);
}

function shownText(turn: ChatTurn) {
  if (turn.role !== 'assistant') return turn.content;
  return parseChatReply(turn.content).text || turn.content;
}

function apply(snap: ChatSnapshot) {
  threadId.value = snap.id;
  threads.value = snap.threads;
  turns.value = snap.turns.map((turn) => ({ ...turn }));
}

function plain(turn: ChatTurn): ChatTurn {
  return {
    role: turn.role,
    content: shownText(turn),
    ...(turn.face ? { face: turn.face } : {}),
    ...(turn.at ? { at: turn.at } : {}),
  };
}

function clock(at?: number) {
  if (!at) return '';
  const date = new Date(at);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'numeric', day: 'numeric' });
}

async function scrollDown(force = false) {
  await nextTick();
  const el = scroller.value;
  if (!el) return;
  if (force || stick.value) el.scrollTop = el.scrollHeight;
}

function onScroll() {
  const el = scroller.value;
  if (!el) return;
  stick.value = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
}

function grow() {
  const el = box.value;
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(160, el.scrollHeight)}px`;
}

watch(draft, () => nextTick(grow));

function armType() {
  if (typeTimer) return;
  typeTimer = window.setInterval(() => {
    if (liveText.value === typeTarget) return;
    if (!typeTarget.startsWith(liveText.value)) liveText.value = '';
    const gap = typeTarget.length - liveText.value.length;
    const step = gap > 18 ? 2 : 1;
    liveText.value = typeTarget.slice(0, liveText.value.length + step);
    scrollDown();
  }, 64);
}

function stopType() {
  if (typeTimer) window.clearInterval(typeTimer);
  typeTimer = 0;
  typeTarget = '';
  liveText.value = '';
}

async function drain(finalText: string) {
  typeTarget = finalText;
  armType();
  const started = Date.now();
  while (liveText.value !== typeTarget && Date.now() - started < 12_000) {
    await new Promise((resolve) => window.setTimeout(resolve, 40));
  }
  liveText.value = typeTarget;
}

async function hello() {
  const id = threadId.value;
  if (!id || sending.value) return;
  stopType();
  sending.value = true;
  error.value = '';
  stick.value = true;
  await scrollDown(true);
  try {
    const result = await api.greetChat(id);
    if (threadId.value !== id) return;
    if (!result.ok) {
      error.value = t(result.error);
      stopType();
      return;
    }
    await drain(result.text);
    if (threadId.value !== id) return;
    apply(await api.loadChat());
    if (result.warning && result.warning !== 'chatStopped') error.value = t(result.warning);
  } catch {
    error.value = t('chatFailed');
  } finally {
    stopType();
    sending.value = false;
    await scrollDown(true);
  }
}

async function complete(history: ChatTurn[]) {
  const id = threadId.value;
  stopType();
  sending.value = true;
  error.value = '';
  stick.value = true;
  await scrollDown(true);
  try {
    const result = await api.sendChat(id, history.map(plain));
    if (threadId.value !== id) return;
    if (!result.ok) {
      stopType();
      if (result.error !== 'chatStopped') error.value = t(result.error);
      threads.value = (await api.loadChat()).threads;
      return;
    }
    await drain(result.text);
    if (threadId.value !== id) return;
    apply(await api.loadChat());
  } catch {
    error.value = t('chatFailed');
  } finally {
    stopType();
    sending.value = false;
    await scrollDown(true);
  }
}

async function send(text = draft.value) {
  const content = text.trim();
  const id = threadId.value;
  if (!content || sending.value || !id) return;
  draft.value = '';
  const next = [...turns.value, { role: 'user' as const, content, at: Date.now() }];
  turns.value = next;
  await complete(next);
  await nextTick(grow);
}

async function retry() {
  if (sending.value) return;
  let history = [...turns.value];
  if (history[history.length - 1]?.role === 'assistant') history = history.slice(0, -1);
  if (!history.length || history[history.length - 1]?.role !== 'user') return;
  turns.value = history;
  await complete(history);
}

function stop() {
  api.cancelChat();
}

async function copyText(text: string, index: number) {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = index;
    window.setTimeout(() => {
      if (copied.value === index) copied.value = -1;
    }, 1200);
  } catch {
    copied.value = -1;
  }
}

async function startNew() {
  if (sending.value) return;
  error.value = '';
  apply(await api.newChat());
  await hello();
}

async function openThread(id: string) {
  if (!id || id === threadId.value || sending.value) return;
  error.value = '';
  apply(await api.selectChat(id));
  stick.value = true;
  await scrollDown(true);
}

async function removeThread(id: string) {
  if (sending.value) return;
  const snap = await api.deleteChat(id);
  apply(snap);
  if (!snap.turns.length) await hello();
}

function onThreadClick(thread: ChatThreadInfo) {
  if (sending.value) return;
  if (thread.id === threadId.value) beginRename(thread);
  else openThread(thread.id);
}

function beginRename(thread: ChatThreadInfo) {
  if (sending.value) return;
  editingId.value = thread.id;
  editingTitle.value = thread.title;
  nextTick(() => {
    nameBox.value?.focus();
    nameBox.value?.select();
  });
}

function cancelRename() {
  skipNameCommit = true;
  editingId.value = '';
}

async function commitRename() {
  if (skipNameCommit) {
    skipNameCommit = false;
    return;
  }
  const id = editingId.value;
  if (!id) return;
  const title = editingTitle.value;
  editingId.value = '';
  apply(await api.renameChat(id, title));
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    send();
  }
}

onMounted(async () => {
  try {
    setLocale((await api.getConfig()).locale);
  } catch {
    /* 语言没读到就先用简体。 */
  }
  stopDelta = api.onChatDelta((raw) => {
    if (!sending.value) return;
    typeTarget = streamPreview(raw);
    armType();
  });
  try {
    apply(await api.loadChat());
    await hello();
  } catch {
    error.value = t('chatFailed');
  }
});

onUnmounted(() => {
  stopDelta();
  stopType();
});
</script>

<template>
  <div id="chat-app">
    <aside class="chat-side">
      <div class="chat-tools">
        <button class="chat-new" type="button" :disabled="sending" @click="startNew">{{ t('chatNew') }}</button>
        <input v-model="query" class="chat-search" type="search" :placeholder="t('chatSearch')" />
      </div>
      <div class="chat-threads" role="list">
        <p v-if="query.trim() && !shownThreads.length" class="chat-none">{{ t('chatNone') }}</p>
        <div v-for="thread in shownThreads" :key="thread.id" class="chat-thread" :class="{ on: thread.id === threadId }" role="listitem">
          <div class="chat-thread-main">
            <input
              v-if="editingId === thread.id"
              ref="nameBox"
              v-model="editingTitle"
              class="chat-thread-name"
              maxlength="24"
              :aria-label="t('chatRename')"
              @keydown.enter.prevent="commitRename"
              @keydown.esc.prevent="cancelRename"
              @blur="commitRename"
            />
            <button v-else type="button" class="chat-thread-title" :disabled="sending" :title="thread.id === threadId ? t('chatRename') : thread.title" @click="onThreadClick(thread)">
              {{ thread.title }}
            </button>
            <span class="chat-thread-time">{{ clock(thread.updatedAt) }}</span>
          </div>
          <button type="button" class="chat-thread-delete" :disabled="sending" :aria-label="t('chatDelete')" :title="t('chatDelete')" @click="removeThread(thread.id)">
            <img :src="closeIcon" alt="" width="14" height="14" />
          </button>
        </div>
      </div>
    </aside>
    <section class="chat-main">
      <header class="chat-head">
        <img class="chat-portrait" :src="portrait" alt="" />
        <div class="chat-heading">
          <h1>{{ t('chatTitle') }}</h1>
          <p class="chat-note">{{ t('chatToneNote') }}</p>
        </div>
      </header>
      <div ref="scroller" class="chat-log" @scroll="onScroll">
        <div class="chat-stream">
          <p v-if="!turns.length && !error && !sending" class="chat-empty">{{ t('chatPlaceholder') }}</p>
          <article v-for="(turn, index) in turns" :key="`${turn.at || index}-${index}`" class="chat-row" :class="turn.role">
            <img v-if="turn.role === 'assistant'" class="chat-avatar" :src="faceSrc(turn)" alt="" />
            <div class="chat-block">
              <p class="chat-bubble" :class="turn.role">{{ shownText(turn) }}</p>
              <div class="chat-meta">
                <span v-if="turn.at">{{ clock(turn.at) }}</span>
                <button
                  type="button"
                  class="chat-icon"
                  :title="copied === index ? t('chatCopied') : t('chatCopy')"
                  :aria-label="copied === index ? t('chatCopied') : t('chatCopy')"
                  @click="copyText(shownText(turn), index)"
                >
                  <img :src="copied === index ? checkIcon : copyIcon" alt="" width="16" height="16" />
                </button>
                <button
                  v-if="turn.role === 'assistant' && index === turns.length - 1"
                  type="button"
                  class="chat-icon"
                  :title="t('chatRetry')"
                  :aria-label="t('chatRetry')"
                  :disabled="sending"
                  @click="retry"
                >
                  <img :src="retryIcon" alt="" width="16" height="16" />
                </button>
              </div>
            </div>
          </article>
          <article v-if="sending" class="chat-row assistant">
            <img class="chat-avatar" :src="portrait" alt="" />
            <p class="chat-bubble assistant" :class="{ pending: !liveText }">{{ liveText }}<span class="chat-caret"></span></p>
          </article>
          <div v-if="turns.length <= 1 && !sending" class="chat-suggest">
            <div v-for="group in suggestionGroups" :key="group.label" class="chat-suggest-group">
              <p class="chat-suggest-label">{{ group.label }}</p>
              <button v-for="line in group.lines" :key="line" type="button" @click="send(line)">{{ line }}</button>
            </div>
          </div>
        </div>
      </div>
      <button v-if="!stick && turns.length" class="chat-jump" type="button" @click="scrollDown(true)">{{ t('chatJump') }}</button>
      <p v-if="error" class="chat-error">{{ error }}</p>
      <form class="chat-form" @submit.prevent="send()">
        <textarea
          ref="box"
          v-model="draft"
          rows="1"
          :placeholder="t('chatPlaceholder')"
          :disabled="sending"
          @keydown="onKeydown"
        ></textarea>
        <button v-if="sending" class="chat-send stop" type="button" @click="stop">{{ t('chatStop') }}</button>
        <button v-else class="chat-send" type="submit" :disabled="!draft.trim()">{{ t('chatSend') }}</button>
      </form>
    </section>
  </div>
</template>
