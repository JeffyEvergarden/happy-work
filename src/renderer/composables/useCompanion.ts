import { onUnmounted, ref, watch, type Ref } from 'vue';
import {
  reminderHoldMs,
  reminderMinutes,
  reminders,
  type Reminder,
  type ReminderKind,
} from '../../shared/scenes';
import type { PetState } from '../../shared/types';

// 喝水、上厕所只在正在上班时计时。夸夸早上、下午各一次。安静的那天不响。
const ORDER: ReminderKind[] = ['bathroom', 'water', 'praise'];

export function useCompanion(state: Ref<PetState | null>, blocked: Ref<boolean>) {
  const line = ref<Reminder | null>(null);
  const pending = new Set<ReminderKind>();
  const timers: Record<'water' | 'bathroom', number> = { water: 0, bathroom: 0 };
  const armed = { water: false, bathroom: false };
  const last = new Map<ReminderKind, Reminder>();
  const praised: Record<'morning' | 'afternoon', string> = { morning: '', afternoon: '' };
  const due = { water: 0, bathroom: 0 };
  let pausedAt = 0;
  const rhythmReady = ref(false);
  let holdTimer = 0;

  void window.api.rhythm().then((got) => {
    due.water = got.waterDue;
    due.bathroom = got.bathroomDue;
    pausedAt = got.pausedAt;
    praised.morning = got.praiseMorning;
    praised.afternoon = got.praiseAfternoon;
    rhythmReady.value = true;
  }).catch(() => {
    rhythmReady.value = true;
  });

  function pick(kind: ReminderKind): Reminder | null {
    const pool = reminders().filter((item) => item.kind === kind);
    const choices = pool.filter((item) => item !== last.get(kind));
    const next = choices[Math.floor(Math.random() * choices.length)] ?? pool[0];
    if (!next) return null;
    last.set(kind, next);
    return next;
  }

  function show(kind: ReminderKind) {
    const next = pick(kind);
    if (!next) return;
    line.value = next;
    window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      line.value = null;
      pump();
    }, reminderHoldMs());
  }

  function pump() {
    if (line.value || blocked.value || !state.value) return;
    if (state.value.quiet || state.value.phase !== 'working') return;
    const kind = ORDER.find((item) => pending.has(item));
    if (!kind) return;
    pending.delete(kind);
    show(kind);
  }

  function disarm() {
    window.clearTimeout(timers.water);
    window.clearTimeout(timers.bathroom);
    timers.water = 0;
    timers.bathroom = 0;
    armed.water = false;
    armed.bathroom = false;
    pending.delete('water');
    pending.delete('bathroom');
    if (!pausedAt && (due.water > 0 || due.bathroom > 0)) {
      pausedAt = Date.now();
      window.api.notePause(pausedAt);
    }
  }

  function arm(kind: 'water' | 'bathroom') {
    window.clearTimeout(timers[kind]);
    const now = Date.now();
    const saved = due[kind];
    const full = Math.max(1, reminderMinutes(kind)) * 60 * 1000;
    const delay = saved > now + 500 ? saved - now : saved > 0 && saved <= now ? 1200 : full;
    const next = now + delay;
    if (Math.abs(saved - next) > 1500) {
      due[kind] = next;
      window.api.noteDue(kind, next);
    }
    timers[kind] = window.setTimeout(() => {
      timers[kind] = 0;
      armed[kind] = false;
      due[kind] = 0;
      const current = state.value;
      if (!current || current.quiet || current.phase !== 'working') return;
      pending.add(kind);
      arm(kind);
      pump();
    }, delay);
    armed[kind] = true;
  }

  function hideLine() {
    window.clearTimeout(holdTimer);
    holdTimer = 0;
    line.value = null;
  }

  watch(
    () => {
      if (!rhythmReady.value) return 'wait';
      const current = state.value;
      if (!current || current.quiet || current.phase !== 'working') return 'off';
      return 'on';
    },
    (mode) => {
      if (mode === 'wait') return;
      if (mode === 'off') {
        disarm();
        hideLine();
        return;
      }
      if (pausedAt) {
        const gap = Math.max(0, Date.now() - pausedAt);
        pausedAt = 0;
        window.api.notePause(0);
        if (gap > 0) {
          if (due.water > 0) due.water += gap;
          if (due.bathroom > 0) due.bathroom += gap;
          if (due.water > 0) window.api.noteDue('water', due.water);
          if (due.bathroom > 0) window.api.noteDue('bathroom', due.bathroom);
        }
      }
      if (!armed.water) arm('water');
      if (!armed.bathroom) arm('bathroom');
    },
    { immediate: true },
  );

  watch(
    () => {
      if (!rhythmReady.value) return '';
      const current = state.value;
      if (!current || current.quiet || current.phase !== 'working' || blocked.value) return '';
      if (current.praiseSlot !== 'morning' && current.praiseSlot !== 'afternoon') return '';
      return `${current.toggleDateKey}:${current.praiseSlot}`;
    },
    (key) => {
      if (!key) return;
      const [date, slot] = key.split(':') as [string, 'morning' | 'afternoon'];
      if (praised[slot] === date) return;
      praised[slot] = date;
      window.api.markPraise(slot, date);
      pending.add('praise');
      pump();
    },
    { immediate: true },
  );

  watch(
    () => !blocked.value && !!state.value,
    (ready) => {
      if (ready) pump();
    },
  );

  onUnmounted(() => {
    hideLine();
    disarm();
  });

  return { line };
}
