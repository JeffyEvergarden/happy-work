<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { petImage } from '../assets/pets/images';
import { useCompanion } from '../composables/useCompanion';
import { useTreat } from '../composables/useTreat';
import { sceneById, textOf, funnyImages } from '../../shared/scenes';
import { faceImage } from '../../shared/chatFace';
import { DECISIONS, PINCH_INVITES, PINCH_REACTIONS, fortuneFor, guessFace, guessMood, guessTail, judge, pickCheer, pickDifferent, pickPinch, pinchBeat, pickSide, stayBeat, throwHand, treatSpeechKey, type Hand } from '../../shared/plays';
import { normalizePetScale } from '../../shared/calc';
import sliders from '../assets/icons/sliders.svg?url';
import closeIcon from '../assets/icons/close.svg?url';
import eye from '../assets/icons/eye.svg?url';
import eyeOff from '../assets/icons/eye-off.svg?url';
import dorayaki from '../assets/icons/dorayaki.png';
import { useI18n } from '../composables/useI18n';
import type { Expression, PetState } from '../../shared/types';

const { t, setLocale } = useI18n();
const api = window.api;
const state = ref<PetState | null>(null);
const pet = ref<HTMLElement | null>(null);
const dragging = ref(false);
const resizing = ref(false);
const petScale = ref(0.68);

const { offered, flying, biting, eaten, feedNow, onTreatEnd } = useTreat(state);
const play = ref<{ token: number; image: string; text: string; typewrite?: boolean } | null>(null);
const typedCount = ref(0);
const typing = ref(false);
let typeTimer = 0;
let playToken = 0;
let playTimer = 0;
const pinchReady = ref(false);
const pinchHit = ref(false);
const pinchMood = ref<'invite' | 'sore' | 'gif'>('invite');
const pinchFace = ref<string>(PINCH_INVITES[0]);
const pinchLine = ref('');
let pinchCount = 0;
let pinchImpactTimer = 0;
let pinchEndTimer = 0;
let pinchBackTimer = 0;
let pinchIdleTimer = 0;
let lastPinch = '';
let lastInvite = '';
let lastReaction = '';
const chaosEnabled = false;
const chaosOn = ref(false);
const chaosImage = ref('');
let chaosTimer = 0;
const companionBlocked = computed(() => !!(state.value?.panelOpen || state.value?.milestone || biting.value || play.value || chaosOn.value || pinchReady.value));
const { line: reminder } = useCompanion(state, companionBlocked);

const expression = computed<Expression>(() => {
  if (state.value?.milestone) return state.value.expression;
  if (biting.value) return 'eat';
  return state.value?.expression || 'calm';
});
const showingPlay = computed(() => !!play.value && !state.value?.milestone);
const showingReminder = computed(() => !!reminder.value && !state.value?.milestone && !biting.value && !showingPlay.value);
const face = computed(() => sceneById(expression.value));
const petSrc = computed(() => {
  if (pinchReady.value) return petImage(pinchFace.value);
  if (showingPlay.value && play.value) return petImage(play.value.image);
  if (chaosOn.value && chaosImage.value) return petImage(chaosImage.value);
  if (showingReminder.value && reminder.value) return petImage(reminder.value.image);
  return petImage(face.value.image);
});
const scene = computed(() => !showingPlay.value && !showingReminder.value && face.value.rounded);
const bubbleText = computed(() => {
  if (pinchReady.value && pinchLine.value) return pinchLine.value;
  if (showingPlay.value && play.value) return play.value.text;
  if (state.value?.milestone) return state.value.speech || '';
  if (showingReminder.value && reminder.value) return textOf(reminder.value.text, state.value?.locale || 'zh-CN');
  return state.value?.speech || '';
});
const typewriting = computed(() => !!(showingPlay.value && play.value?.typewrite));
const revealLines = computed(() => {
  const text = typewriting.value && play.value ? play.value.text : '';
  const lines: { chars: string[]; start: number }[] = [];
  let start = 0;
  for (const line of text.split('\n')) {
    const chars = Array.from(line);
    lines.push({ chars, start });
    start += chars.length + 1;
  }
  return lines;
});
const bubbleOpen = ref(false);
let bubbleTimer = 0;
const seenSpeech = new Set<string>();
const SPEECH_MS = 6000;
let playHold = SPEECH_MS;
let speechMuted = false;

function closeBubble() {
  bubbleOpen.value = false;
  window.clearTimeout(bubbleTimer);
  bubbleTimer = 0;
}

function stopType() {
  window.clearInterval(typeTimer);
  typeTimer = 0;
  typing.value = false;
  typedCount.value = 0;
}

function beginType(text: string, onDone: () => void) {
  window.clearInterval(typeTimer);
  const total = Array.from(text).length;
  typedCount.value = total ? 1 : 0;
  typing.value = typedCount.value < total;
  if (!typing.value) {
    onDone();
    return;
  }
  typeTimer = window.setInterval(() => {
    const gap = total - typedCount.value;
    typedCount.value += gap > 48 ? 2 : 1;
    if (typedCount.value < total) return;
    typedCount.value = total;
    window.clearInterval(typeTimer);
    typeTimer = 0;
    typing.value = false;
    onDone();
  }, 62);
}

function dismissSpeech() {
  petToken += 1;
  if (play.value) {
    speechMuted = true;
    seenSpeech.add(`scene:${expression.value}`);
    stopPlay();
    return;
  }
  closeBubble();
}

function openBubble() {
  if (!bubbleText.value) {
    closeBubble();
    return;
  }
  const hold = pinchReady.value ? 18000 : showingPlay.value ? playHold : state.value?.speechKind === 'close' ? 11000 : SPEECH_MS;
  bubbleOpen.value = true;
  window.clearTimeout(bubbleTimer);
  bubbleTimer = 0;
  if (showingPlay.value && play.value?.typewrite) return;
  bubbleTimer = window.setTimeout(closeBubble, hold);
}

function stopPlay() {
  play.value = null;
  window.clearTimeout(playTimer);
  playTimer = 0;
  stopType();
  closeBubble();
}

function startPlay(image: string, text: string, hold = SPEECH_MS, typewrite = false) {
  leavePinch();
  playHold = hold;
  playToken += 1;
  const token = playToken;
  window.clearTimeout(playTimer);
  playTimer = 0;
  play.value = { token, image, text, typewrite };
  if (!typewrite) {
    stopType();
    playTimer = window.setTimeout(stopPlay, hold);
    return;
  }
  const started = Date.now();
  beginType(text, () => {
    if (play.value?.token !== token) return;
    const left = Math.max(4000, hold - (Date.now() - started));
    playTimer = window.setTimeout(stopPlay, left);
  });
}

const PLAY_GAP = 3 * 60 * 1000;
let stayCount = 0;
let stayAt = 0;

function actStay() {
  const now = Date.now();
  if (now - stayAt > PLAY_GAP) stayCount = 0;
  stayAt = now;
  stayCount += 1;
  const beat = stayBeat(stayCount);
  startPlay(beat.image, t(beat.key), 8000);
}

let lastCheer = '';
let petToken = 0;

function actCheerLocal() {
  const cheer = pickCheer(lastCheer);
  lastCheer = cheer.key;
  startPlay(cheer.image, t(cheer.key), cheer.key === 'cheerRare' ? 9000 : SPEECH_MS, true);
}

async function actPetLine(kind: 'cheer' | 'poem') {
  const token = ++petToken;
  startPlay('remind/blink.png', t(kind === 'poem' ? 'poemWait' : 'cheerWait'));
  try {
    const result = await api.petLine(kind);
    if (token !== petToken) return;
    if (!result.ok) {
      if (kind === 'cheer') actCheerLocal();
      else startPlay('remind/please.png', t('poemFallback'), 14000, true);
      return;
    }
    startPlay(faceImage(result.face), result.text, kind === 'poem' ? 16000 : 9000, true);
  } catch {
    if (token !== petToken) return;
    if (kind === 'cheer') actCheerLocal();
    else startPlay('remind/please.png', t('poemFallback'), 14000, true);
  }
}

let guessCount = 0;
let guessAt = 0;

function actGuess(user: Hand) {
  const now = Date.now();
  if (now - guessAt > PLAY_GAP) guessCount = 0;
  guessAt = now;
  guessCount += 1;
  const mood = guessMood(guessCount);
  if (mood === 'stop') {
    startPlay('remind/side-eye.png', t(guessCount % 2 === 0 ? 'guessStop' : 'guessStopAgain'), 7000);
    return;
  }
  const pet = throwHand();
  const result = judge(user, pet);
  const names = { user: t(`act${handName(user)}`), pet: t(`act${handName(pet)}`) };
  const resultKey = result === 'win' ? 'guessWin' : result === 'lose' ? 'guessLose' : 'guessDraw';
  const tail = guessTail(mood, result);
  const text = tail ? `${t(resultKey, names)}\n${t(tail)}` : t(resultKey, names);
  startPlay(guessFace(mood, result), text, mood === 'play' ? SPEECH_MS : 8000);
}

function handName(hand: Hand) {
  if (hand === 'rock') return 'Rock';
  if (hand === 'scissors') return 'Scissors';
  return 'Paper';
}

function nextChaosFrame() {
  const pool = funnyImages();
  if (!pool.length) return;
  const others = pool.filter((image) => image !== chaosImage.value);
  const choices = others.length ? others : pool;
  chaosImage.value = choices[Math.floor(Math.random() * choices.length)];
}

function stopChaos() {
  chaosOn.value = false;
  chaosImage.value = '';
  window.clearInterval(chaosTimer);
  chaosTimer = 0;
}

function toggleChaos() {
  if (chaosOn.value) {
    stopChaos();
    return;
  }
  nextChaosFrame();
  chaosOn.value = true;
  window.clearInterval(chaosTimer);
  chaosTimer = window.setInterval(nextChaosFrame, 10_000);
}

let lastDecide = '';

function todayKey() {
  if (state.value?.toggleDateKey) return state.value.toggleDateKey;
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function actFortune() {
  const token = ++petToken;
  startPlay('remind/blink.png', t('fortuneWait'));
  try {
    const result = await api.drawFortune();
    if (token !== petToken) return;
    startPlay(result.face, t(result.again ? 'fortuneAgain' : 'fortuneFirst', { text: result.text }), 20000, true);
  } catch {
    if (token !== petToken) return;
    const slip = fortuneFor(todayKey());
    startPlay(slip.image, t('fortuneFirst', { text: t(slip.line) }), 20000, true);
  }
}

function actDecide(id: string) {
  const decision = DECISIONS.find((item) => item.id === id) ?? DECISIONS[0];
  const side = pickSide(decision.sides, lastDecide);
  lastDecide = side.key;
  startPlay(side.image, t(side.key), 14000, true);
}

function clearPinchTimers() {
  window.clearTimeout(pinchImpactTimer);
  window.clearTimeout(pinchEndTimer);
  window.clearTimeout(pinchBackTimer);
  window.clearTimeout(pinchIdleTimer);
  pinchImpactTimer = 0;
  pinchEndTimer = 0;
  pinchBackTimer = 0;
  pinchIdleTimer = 0;
}

function leavePinch() {
  if (!pinchReady.value && !pinchHit.value) return;
  clearPinchTimers();
  pinchReady.value = false;
  pinchHit.value = false;
  pinchMood.value = 'invite';
  pinchLine.value = '';
  pinchCount = 0;
}

function armPinchIdle() {
  window.clearTimeout(pinchIdleTimer);
  pinchIdleTimer = window.setTimeout(() => {
    pinchIdleTimer = 0;
    leavePinch();
    closeBubble();
  }, 18000);
}

function pinchSay(key: string) {
  pinchLine.value = t(key);
  openBubble();
  armPinchIdle();
}

function actPinch() {
  leavePinch();
  stopPlay();
  pinchReady.value = true;
  pinchHit.value = false;
  const invite = pickDifferent(PINCH_INVITES, lastInvite);
  lastInvite = invite;
  pinchFace.value = invite;
  pinchSay('pinchInvite');
}

function backToInvite() {
  if (!pinchReady.value || pinchHit.value || pinchCount >= 4) return;
  pinchMood.value = 'invite';
  const invite = pickDifferent(PINCH_INVITES, lastInvite);
  lastInvite = invite;
  pinchFace.value = invite;
  pinchSay('pinchInvite');
}

function playPinchHit() {
  if (!pinchReady.value || pinchHit.value) return;
  if (pinchMood.value === 'gif' && pinchFace.value.endsWith('dizzy.gif')) return;
  clearPinchTimers();
  pinchHit.value = false;
  pinchCount += 1;
  const beat = pinchBeat(pinchCount);
  requestAnimationFrame(() => {
    pinchHit.value = true;
    pinchImpactTimer = window.setTimeout(() => {
      pinchImpactTimer = 0;
      if (!pinchReady.value) return;
      if (beat.stage !== 'play') {
        pinchMood.value = beat.stage === 'yell' || beat.stage === 'leave' ? 'gif' : 'sore';
        pinchHit.value = false;
        pinchFace.value = beat.image;
        pinchSay(beat.key);
        return;
      }
      pinchMood.value = 'invite';
      const reaction = pickDifferent(PINCH_REACTIONS, lastReaction);
      lastReaction = reaction;
      pinchFace.value = reaction;
      const key = pickPinch(lastPinch);
      lastPinch = key;
      pinchSay(key);
    }, 160);
    if (beat.stage !== 'play') return;
    pinchEndTimer = window.setTimeout(() => {
      pinchEndTimer = 0;
      pinchHit.value = false;
      if (!pinchReady.value) return;
      pinchBackTimer = window.setTimeout(() => {
        pinchBackTimer = 0;
        backToInvite();
      }, 1500);
    }, 780);
  });
}

function actTreat() {
  if (feedNow() === 'full') startPlay('remind/please.png', t('treatFull'), 7000);
}

watch(biting, (on) => {
  if (!on) return;
  startPlay(sceneById('eat').image, t(treatSpeechKey(eaten.value)), 7000);
});

watch(
  () => {
    if (!state.value) return '';
    if (showingPlay.value && play.value) return `play:${play.value.token}`;
    if (state.value.milestone) return `mile:${state.value.speech}`;
    if (showingReminder.value && reminder.value) {
      return `remind:${reminder.value.image}:${textOf(reminder.value.text, state.value.locale)}`;
    }
    if (state.value.speechKind === 'sit') return `sit:${state.value.speech}`;
    return `scene:${expression.value}`;
  },
  (key, previous) => {
    if (!key || key === previous) return;
    if (pinchReady.value) return;
    if (speechMuted) {
      speechMuted = false;
      return;
    }
    if (key.startsWith('sit:') && state.value?.quiet) return;
    if (key.startsWith('scene:')) {
      const phase = state.value?.phase;
      const allowed = !state.value?.quiet || phase === 'lunch' || phase === 'after';
      if (!allowed) return;
      if (seenSpeech.has(key)) return;
      seenSpeech.add(key);
    }
    openBubble();
  },
);

watch(() => state.value?.petScale, (value) => {
  if (resizing.value || typeof value !== 'number') return;
  petScale.value = value;
});
const blurIcon = computed(() => (state.value?.blur ? eyeOff : eye));

let ignoring = true;
let drag: { x: number; y: number; moved: boolean; action: 'bill' | 'play' | null } | null = null;
let resizeDrag: { scale: number; x: number; y: number } | null = null;
let stopState = () => {};

function hitTest(x: number, y: number) {
  const el = document.elementFromPoint(x, y);
  return !!(el && el.closest('[data-hit]'));
}

function onMove(event: MouseEvent) {
  if (drag || resizeDrag) return;
  const hit = hitTest(event.clientX, event.clientY);
  if (hit === !ignoring) return;
  ignoring = !hit;
  api.setIgnoreMouse(!hit);
}

function onResizeDown(event: PointerEvent) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  resizing.value = true;
  resizeDrag = { scale: petScale.value, x: event.screenX, y: event.screenY };
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.setPointerCapture(event.pointerId);
}

function onPointerDown(event: PointerEvent) {
  if (resizeDrag) return;
  if (event.button !== 0) return;
  if (!(event.target instanceof Element)) return;
  if (event.target.closest('.menu-layer')) return;
  if (event.target.closest('.resize-handle')) return;
  if (event.target.closest('button')) return;
  const target = event.target.closest<HTMLElement>('[data-hit]');
  if (!target) return;
  const onYen = !!event.target.closest('#yen');
  const onPet = !!event.target.closest('#pet');
  drag = {
    x: event.screenX,
    y: event.screenY,
    moved: false,
    action: onYen ? 'bill' : onPet ? 'play' : null,
  };
  dragging.value = true;
  target.setPointerCapture(event.pointerId);
}

// 移动超过 4 像素算拖动。点金额开关账单，点桌宠出互动，右键出总菜单。
function onPointerMove(event: PointerEvent) {
  if (resizeDrag) {
    const delta = ((event.screenX - resizeDrag.x) + (event.screenY - resizeDrag.y)) / 2;
    petScale.value = normalizePetScale(resizeDrag.scale + delta / 280);
    api.setPetScale(petScale.value);
    return;
  }
  if (!drag) return;
  const dx = event.screenX - drag.x;
  const dy = event.screenY - drag.y;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
  drag.moved = true;
  drag.x = event.screenX;
  drag.y = event.screenY;
  api.moveBy(dx, dy);
}

function onPointerUp(event: PointerEvent) {
  if (resizeDrag) {
    resizeDrag = null;
    resizing.value = false;
    api.savePetScale();
    return;
  }
  if (!drag) return;
  const action = drag.moved || event.button !== 0 ? null : drag.action;
  drag = null;
  dragging.value = false;
  api.saveAnchor();
  if (action === 'bill') api.togglePanel();
  if (action === 'play' && pinchReady.value) {
    playPinchHit();
  } else if (action === 'play') {
    if (menuOpen.value && Date.now() - menuOpenedAt > 400) closeMenu();
    else if (!menuOpen.value) openMenu(event.clientX, event.clientY, 'play');
  }
  const hit = hitTest(event.clientX, event.clientY);
  ignoring = !hit;
  api.setIgnoreMouse(!hit);
}

const menuOpen = ref(false);
const menuReady = ref(false);
const menuPage = ref<'root' | 'play' | 'guess' | 'decide'>('root');
const menuScale = ref(1);
let menuOpenedAt = 0;
const menuX = ref(0);
const menuY = ref(0);
const menuEl = ref<HTMLElement | null>(null);

function closeMenu() {
  menuOpen.value = false;
  menuReady.value = false;
  menuPage.value = 'root';
}

function layoutMenu() {
  nextTick(() => {
    const el = menuEl.value;
    if (!el) return;
    const pad = 8;
    const availW = Math.max(1, window.innerWidth - pad * 2);
    const availH = Math.max(1, window.innerHeight - pad * 2);
    const fit = Math.min(petScale.value, availW / el.offsetWidth, availH / el.offsetHeight);
    const next = Math.max(0.45, fit);
    const place = () => {
      const node = menuEl.value;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      let left = menuX.value;
      let top = menuY.value;
      if (left + rect.width > window.innerWidth - pad) left = Math.max(pad, window.innerWidth - pad - rect.width);
      if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, menuY.value - rect.height);
      if (top < pad) top = pad;
      if (left < pad) left = pad;
      menuX.value = left;
      menuY.value = top;
      menuReady.value = true;
    };
    if (Math.abs(menuScale.value - next) > 0.01) {
      menuScale.value = next;
      nextTick(place);
      return;
    }
    menuScale.value = next;
    place();
  });
}

function openMenu(x: number, y: number, page: 'root' | 'play' = 'root') {
  menuOpenedAt = Date.now();
  menuX.value = x;
  menuY.value = y;
  menuPage.value = page;
  menuOpen.value = true;
  menuReady.value = false;
  api.setIgnoreMouse(false);
  layoutMenu();
}

function showPlayMenu() {
  menuPage.value = 'play';
  menuReady.value = false;
  layoutMenu();
}

function showGuessMenu() {
  menuPage.value = 'guess';
  menuReady.value = false;
  layoutMenu();
}

function showDecideMenu() {
  menuPage.value = 'decide';
  menuReady.value = false;
  layoutMenu();
}

function showRootMenu() {
  menuPage.value = 'root';
  menuReady.value = false;
  layoutMenu();
}

function chooseMenu(run: () => void) {
  closeMenu();
  run();
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape') return;
  closeMenu();
  if (pinchReady.value) {
    leavePinch();
    closeBubble();
  }
}

function onResize() {
  if (menuOpen.value) layoutMenu();
}

function onContextMenu(event: MouseEvent) {
  const onPet = event.target instanceof Element && !!event.target.closest('[data-hit]');
  const onMenu = event.target instanceof Element && !!event.target.closest('.pet-menu');
  if (!onPet || onMenu) {
    if (menuOpen.value && !onMenu) closeMenu();
    return;
  }
  event.preventDefault();
  openMenu(event.clientX, event.clientY);
}

const liveEarned = ref('¥0.0000');
let earnedBase = 0;
let earnedAt = 0;
let earnedRate = 0;
let earnFrame = 0;

function formatLive(value: number) {
  const negative = value < 0;
  const [whole, fraction] = Math.abs(value).toFixed(4).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}¥${grouped}.${fraction}`;
}

function paintEarned(now: number) {
  const value = earnedBase + earnedRate * Math.max(0, now - earnedAt) / 1000;
  liveEarned.value = formatLive(value);
  earnFrame = requestAnimationFrame(paintEarned);
}

function applyState(next: PetState) {
  setLocale(next.locale);
  state.value = next;
  document.body.classList.toggle('blurred', next.blur);
  earnedBase = next.earned;
  earnedAt = performance.now();
  earnedRate = next.payReady && next.phase === 'working' ? next.perSecond : 0;
  liveEarned.value = formatLive(earnedBase);
}

stopState = api.onState(applyState);

onMounted(() => {
  earnFrame = requestAnimationFrame(paintEarned);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKey);
  window.addEventListener('blur', closeMenu);
  window.addEventListener('resize', onResize);
});

onUnmounted(() => {
  cancelAnimationFrame(earnFrame);
  stopState();
  window.removeEventListener('mousemove', onMove);
  window.removeEventListener('pointerdown', onPointerDown);
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', onPointerUp);
  window.removeEventListener('contextmenu', onContextMenu);
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('blur', closeMenu);
  window.removeEventListener('resize', onResize);
  closeBubble();
  stopPlay();
  stopChaos();
  clearPinchTimers();
});
</script>

<template>
  <div id="pet-app">
    <div v-if="menuOpen" class="menu-layer" data-hit @pointerdown="closeMenu" @contextmenu.prevent>
      <div
        ref="menuEl"
        class="pet-menu"
        :class="{ ready: menuReady }"
        role="menu"
        :style="{ left: `${menuX}px`, top: `${menuY}px`, '--menu-scale': String(menuScale) }"
        @pointerdown.stop
      >
        <template v-if="menuPage === 'decide'">
          <button type="button" role="menuitem" @click="showPlayMenu">{{ t('back') }}</button>
          <div class="menu-gap" role="separator"></div>
          <button v-for="item in DECISIONS" :key="item.id" type="button" role="menuitem" @click="chooseMenu(() => actDecide(item.id))">{{ t(item.menu) }}</button>
        </template>
        <template v-else-if="menuPage === 'guess'">
          <button type="button" role="menuitem" @click="showPlayMenu">{{ t('back') }}</button>
          <div class="menu-gap" role="separator"></div>
          <button type="button" role="menuitem" @click="chooseMenu(() => actGuess('rock'))">{{ t('actRock') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(() => actGuess('scissors'))">{{ t('actScissors') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(() => actGuess('paper'))">{{ t('actPaper') }}</button>
        </template>
        <template v-else-if="menuPage === 'play'">
          <button type="button" role="menuitem" @click="showRootMenu">{{ t('back') }}</button>
          <div class="menu-gap" role="separator"></div>
          <button type="button" role="menuitem" @click="chooseMenu(() => actPetLine('cheer'))">{{ t('actCheer') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(() => actPetLine('poem'))">{{ t('actPoem') }}</button>
          <button type="button" role="menuitem" @click="showGuessMenu">{{ t('actGuess') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(actStay)">{{ t('actStay') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(actPinch)">{{ t('actPinch') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(actTreat)">{{ t('actTreat') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(actFortune)">{{ t('actFortune') }}</button>
          <button type="button" role="menuitem" @click="showDecideMenu">{{ t('actDecide') }}</button>
          <button v-if="chaosEnabled" type="button" role="menuitem" @click="chooseMenu(toggleChaos)">{{ chaosOn ? t('actChaosStop') : t('actChaos') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(() => api.openChat())">{{ t('chat') }}</button>
        </template>
        <template v-else>
          <button type="button" role="menuitem" @click="chooseMenu(() => api.togglePanel())">
            {{ state?.panelOpen ? t('closeBill') : t('openBill') }}
          </button>
          <button type="button" role="menuitem" @click="chooseMenu(() => api.openSettings())">{{ t('settings') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(() => api.openChat())">{{ t('chat') }}</button>
          <button v-if="state?.devScenes" type="button" role="menuitem" @click="chooseMenu(() => api.openScenes())">{{ t('scenesBoard') }}</button>
          <button type="button" role="menuitemcheckbox" :aria-checked="!!state?.blur" @click="chooseMenu(() => api.toggleBlur())">
            <span>{{ t('blurMoney') }}</span>
            <span class="menu-check" :class="{ on: state?.blur }"></span>
          </button>
          <button type="button" role="menuitem" @click="chooseMenu(() => api.toggleQuiet())">
            {{ state?.quiet ? t('quietOff') : t('quietOn') }}
          </button>
          <button
            type="button"
            role="menuitem"
            :disabled="!state?.showDayOffButton"
            @click="chooseMenu(() => api.toggleToday())"
          >
            {{ state?.showDayOffButton ? state?.dayOffLabel : t('notWorkdayMenu') }}
          </button>
          <div class="menu-gap" role="separator"></div>
          <button type="button" role="menuitem" @click="showPlayMenu">{{ t('interact') }}</button>
          <div class="menu-gap" role="separator"></div>
          <button type="button" role="menuitem" @click="chooseMenu(() => api.checkUpdate())">{{ t('checkUpdate') }}</button>
          <button type="button" role="menuitem" @click="chooseMenu(() => api.hidePet())">{{ t('hidePet') }}</button>
          <button type="button" role="menuitem" class="menu-quit" @click="chooseMenu(() => api.quit())">{{ t('quit') }}</button>
        </template>
      </div>
    </div>
    <div class="stage" :class="{ resizing }" :style="{ '--pet-scale': String(petScale) }">
    <div class="column">
      <div v-if="bubbleOpen && bubbleText && !state?.panelOpen" class="bubble" data-hit>
        <button class="bubble-close" type="button" :title="t('closeSpeech')" :aria-label="t('closeSpeech')" @click.stop="dismissSpeech">
          <img class="icon" :src="closeIcon" alt="" width="12" height="12" />
        </button>
        <p v-if="typewriting" class="bubble-text" :aria-label="bubbleText">
          <template v-for="(line, li) in revealLines" :key="li">
            <br v-if="li > 0" />
            <span
              v-for="(ch, ci) in line.chars"
              :key="ci"
              class="bubble-ch"
              :class="{ hid: line.start + ci >= typedCount, tip: typing && line.start + ci === typedCount - 1 }"
              aria-hidden="true"
            >{{ ch }}</span>
          </template>
        </p>
        <p v-else class="bubble-text">{{ bubbleText }}</p>
      </div>
      <section class="card" data-hit :hidden="!state?.panelOpen">
        <header class="card-top">
          <p class="now">{{ state?.nowText }}</p>
          <div class="icon-row">
            <button class="icon-btn" type="button" :title="t('blur')" :aria-label="t('blur')" @click="api.toggleBlur()">
              <img class="icon" :src="blurIcon" alt="" width="16" height="16" />
            </button>
            <button class="icon-btn" type="button" :title="t('settings')" :aria-label="t('settings')" @click="api.openSettings()">
              <img class="icon" :src="sliders" alt="" width="16" height="16" />
            </button>
            <button class="icon-btn" type="button" :title="t('collapse')" :aria-label="t('collapse')" @click="api.togglePanel()">
              <img class="icon" :src="closeIcon" alt="" width="16" height="16" />
            </button>
          </div>
        </header>
        <h1 class="status" :data-phase="state?.phase">{{ state?.statusLabel }}</h1>
        <p class="countdown">{{ state?.countdownLabel }}</p>
        <p class="label">{{ t('earnedToday') }}</p>
        <p v-if="state?.payReady" class="earned secret">{{ liveEarned }}</p>
        <p v-else class="countdown">{{ t('payLater') }}</p>
        <p class="speech-line">{{ state?.speech }}</p>
        <div class="progress-block">
          <div class="progress-meta">
            <span>{{ t('progressLabel') }} {{ state?.progressText }}</span>
            <span>{{ state?.hoursText }}</span>
          </div>
          <div class="bar" aria-hidden="true">
            <div id="bar-fill" :style="{ width: `${Math.max(0, Math.min(100, (state?.progress || 0) * 100))}%` }"></div>
          </div>
        </div>
        <div v-if="state?.payReady" class="month-row">
          <span class="label">{{ t('monthTotal') }}</span>
          <span class="month secret">{{ state?.monthText }}</span>
        </div>
      </section>
      <div id="pet" ref="pet" class="pet" data-hit :class="{ dragging, resizing }">
        <button class="mini-gear" type="button" :title="t('settings')" :aria-label="t('settings')" @click="api.openSettings()">
          <img class="icon" :src="sliders" alt="" width="15" height="15" />
        </button>
        <img
          id="doraemon"
          :src="petSrc"
          :alt="t('petAlt')"
          :class="{ scene, celebrate: !!state?.milestone && !pinchReady, 'pinch-ready': pinchReady && !pinchHit && pinchMood === 'invite', 'pinch-sore': pinchReady && !pinchHit && pinchMood === 'sore', 'pinch-hit': pinchHit }"
          draggable="false"
        />
        <button
          v-if="offered || flying"
          class="treat"
          :class="{ flying }"
          type="button"
          :title="t('treatOffer')"
          :aria-label="t('treatOffer')"
          @click="actTreat"
          @animationend="onTreatEnd"
        >
          <img class="treat-cake" :src="dorayaki" alt="" draggable="false" />
        </button>
        <div v-if="state?.payReady" id="yen" class="yen-pill secret" data-hit :title="t('openBill')">{{ liveEarned }}</div>
        <div
          class="resize-handle"
          data-hit
          :title="t('resizePet')"
          @pointerdown="onResizeDown"
        ></div>
      </div>
    </div>
    </div>
  </div>
</template>
