import { onUnmounted, ref, watch, type Ref } from 'vue';
import { reminderDelayMs, reminderHoldMs, reminders, type Reminder } from '../../shared/scenes';
import type { PetState } from '../../shared/types';

// 间隔、停留时长和句子都在 scenes.json 的 reminders / timing。
export function useCompanion(state: Ref<PetState | null>, blocked: Ref<boolean>) {
  const line = ref<Reminder | null>(null);
  let timer = 0;
  let holdTimer = 0;
  let last: Reminder | null = null;
  let pending = false;

  function schedule(delay = reminderDelayMs()) {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      if (blocked.value || !state.value) {
        pending = true;
        return;
      }
      show();
    }, delay);
  }

  function show() {
    pending = false;
    const pool = reminders();
    const choices = pool.filter((item) => item !== last);
    const next = choices[Math.floor(Math.random() * choices.length)] ?? pool[0];
    if (!next) return;
    last = next;
    line.value = next;
    window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      line.value = null;
      schedule();
    }, reminderHoldMs());
  }

  watch(
    () => !blocked.value && !!state.value,
    (ready) => {
      if (ready && pending) show();
    },
  );

  schedule();
  onUnmounted(() => {
    window.clearTimeout(timer);
    window.clearTimeout(holdTimer);
  });

  return { line };
}
