<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { petImage } from '../assets/pets/images';
import { useCompanion } from '../composables/useCompanion';
import { useTreat } from '../composables/useTreat';
import { sceneById, textOf } from '../../shared/scenes';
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

const { offered, flying, biting, feed, onTreatEnd } = useTreat(state);
const companionBlocked = computed(() => !!(state.value?.panelOpen || state.value?.milestone || biting.value));
const { line: reminder } = useCompanion(state, companionBlocked);

const expression = computed<Expression>(() => {
  if (state.value?.milestone) return state.value.expression;
  if (biting.value) return 'eat';
  return state.value?.expression || 'calm';
});
const showingReminder = computed(() => !!reminder.value && !state.value?.milestone && !biting.value);
const face = computed(() => sceneById(expression.value));
const petSrc = computed(() => petImage(showingReminder.value && reminder.value ? reminder.value.image : face.value.image));
const scene = computed(() => !showingReminder.value && face.value.rounded);
const bubbleText = computed(() => {
  if (biting.value) return t('treatSpeech');
  if (state.value?.milestone) return state.value.speech || '';
  if (showingReminder.value && reminder.value) return textOf(reminder.value.text, state.value?.locale || 'zh-CN');
  return state.value?.speech || '';
});
const bubbleOpen = ref(false);
let bubbleTimer = 0;

function closeBubble() {
  bubbleOpen.value = false;
  window.clearTimeout(bubbleTimer);
  bubbleTimer = 0;
}

function openBubble() {
  if (!bubbleText.value) {
    closeBubble();
    return;
  }
  bubbleOpen.value = true;
  window.clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(closeBubble, 30_000);
}

watch(
  () => {
    if (!state.value) return '';
    if (biting.value) return 'treat';
    if (state.value.milestone) return `mile:${state.value.speech}`;
    if (showingReminder.value && reminder.value) {
      return `remind:${reminder.value.image}:${textOf(reminder.value.text, state.value.locale)}`;
    }
    return `scene:${expression.value}`;
  },
  (key, previous) => {
    if (!key || key === previous) return;
    openBubble();
  },
);
const blurIcon = computed(() => (state.value?.blur ? eyeOff : eye));

let ignoring = true;
let drag: { x: number; y: number; moved: boolean; toggle: boolean } | null = null;
let stopState = () => {};

function hitTest(x: number, y: number) {
  const el = document.elementFromPoint(x, y);
  return !!(el && el.closest('[data-hit]'));
}

function onMove(event: MouseEvent) {
  if (drag) return;
  const hit = hitTest(event.clientX, event.clientY);
  if (hit === !ignoring) return;
  ignoring = !hit;
  api.setIgnoreMouse(!hit);
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  if (!(event.target instanceof Element)) return;
  if (event.target.closest('.menu-layer')) return;
  if (event.target.closest('button')) return;
  const target = event.target.closest<HTMLElement>('[data-hit]');
  if (!target) return;
  drag = {
    x: event.screenX,
    y: event.screenY,
    moved: false,
    toggle: !!event.target.closest('#pet'),
  };
  dragging.value = true;
  target.setPointerCapture(event.pointerId);
}

// 移动超过 4 像素算拖动，否则算点击，用来展开或收起账单。
function onPointerMove(event: PointerEvent) {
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
  if (!drag) return;
  const shouldToggle = drag.toggle && !drag.moved;
  drag = null;
  dragging.value = false;
  api.saveAnchor();
  if (shouldToggle) api.togglePanel();
  const hit = hitTest(event.clientX, event.clientY);
  ignoring = !hit;
  api.setIgnoreMouse(!hit);
}

const menuOpen = ref(false);
const menuReady = ref(false);
const menuX = ref(0);
const menuY = ref(0);
const menuEl = ref<HTMLElement | null>(null);

function closeMenu() {
  menuOpen.value = false;
  menuReady.value = false;
}

function openMenu(x: number, y: number) {
  menuX.value = x;
  menuY.value = y;
  menuOpen.value = true;
  menuReady.value = false;
  api.setIgnoreMouse(false);
  nextTick(() => {
    const el = menuEl.value;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    let left = x;
    let top = y;
    if (left + rect.width > window.innerWidth - pad) left = Math.max(pad, window.innerWidth - pad - rect.width);
    if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, y - rect.height);
    if (top < pad) top = pad;
    if (left < pad) left = pad;
    menuX.value = left;
    menuY.value = top;
    menuReady.value = true;
  });
}

function chooseMenu(run: () => void) {
  closeMenu();
  run();
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') closeMenu();
}

function onContextMenu(event: MouseEvent) {
  if (menuOpen.value) {
    event.preventDefault();
    if (!(event.target instanceof Element) || !event.target.closest('.pet-menu')) closeMenu();
    return;
  }
  if (!(event.target instanceof Element) || !event.target.closest('[data-hit]')) return;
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
  earnedRate = next.phase === 'working' ? next.perSecond : 0;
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
  closeBubble();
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
        :style="{ left: `${menuX}px`, top: `${menuY}px` }"
        @pointerdown.stop
      >
        <button type="button" role="menuitem" @click="chooseMenu(() => api.togglePanel())">
          {{ state?.panelOpen ? t('closeBill') : t('openBill') }}
        </button>
        <button type="button" role="menuitem" @click="chooseMenu(() => api.openSettings())">{{ t('settings') }}</button>
        <button type="button" role="menuitemcheckbox" :aria-checked="!!state?.blur" @click="chooseMenu(() => api.toggleBlur())">
          <span>{{ t('blurMoney') }}</span>
          <span class="menu-check" :class="{ on: state?.blur }"></span>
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
        <button type="button" role="menuitem" @click="chooseMenu(() => api.hidePet())">{{ t('hidePet') }}</button>
        <button type="button" role="menuitem" class="menu-quit" @click="chooseMenu(() => api.quit())">{{ t('quit') }}</button>
      </div>
    </div>
    <div class="column">
      <div v-if="bubbleOpen && bubbleText && !state?.panelOpen" class="bubble" data-hit>
        <button class="bubble-close" type="button" :title="t('collapse')" :aria-label="t('collapse')" @click="closeBubble">
          <img class="icon" :src="closeIcon" alt="" width="12" height="12" />
        </button>
        <p class="bubble-text">{{ bubbleText }}</p>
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
        <p class="earned secret">{{ liveEarned }}</p>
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
        <div class="month-row">
          <span class="label">{{ t('monthTotal') }}</span>
          <span class="month secret">{{ state?.monthText }}</span>
        </div>
      </section>
      <div id="pet" ref="pet" class="pet" data-hit :class="{ dragging }">
        <button class="mini-gear" type="button" :title="t('settings')" :aria-label="t('settings')" @click="api.openSettings()">
          <img class="icon" :src="sliders" alt="" width="15" height="15" />
        </button>
        <img
          id="doraemon"
          :src="petSrc"
          :alt="t('petAlt')"
          :class="{ scene, celebrate: !!state?.milestone }"
          draggable="false"
        />
        <button
          v-if="offered || flying"
          class="treat"
          :class="{ flying }"
          type="button"
          :title="t('treatOffer')"
          :aria-label="t('treatOffer')"
          @click="feed"
          @animationend="onTreatEnd"
        >
          <img class="treat-cake" :src="dorayaki" alt="" draggable="false" />
        </button>
        <div id="yen" class="yen-pill secret">{{ liveEarned }}</div>
      </div>
    </div>
  </div>
</template>
