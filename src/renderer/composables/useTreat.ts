import { onUnmounted, ref, watch, type Ref } from 'vue';
import type { PetState } from '../../shared/types';

// 上班且账单收起时，隔一会儿递一块铜锣烧。吃掉只换表情和气泡，不改工资。
const OFFER_DELAY = 8000;
const OFFER_AGAIN = 45000;
const BITE_MS = 1500;
const FLIGHT_MS = 460;

export function useTreat(state: Ref<PetState | null>) {
  const offered = ref(false);
  const flying = ref(false);
  const biting = ref(false);
  let offerTimer = 0;
  let biteTimer = 0;
  let flightTimer = 0;

  function clearTimers() {
    window.clearTimeout(offerTimer);
    window.clearTimeout(biteTimer);
    window.clearTimeout(flightTimer);
    offerTimer = 0;
    biteTimer = 0;
    flightTimer = 0;
  }

  function workingQuiet() {
    const current = state.value;
    return !!current && current.phase === 'working' && !current.panelOpen && !current.milestone;
  }

  function scheduleOffer(delay: number) {
    window.clearTimeout(offerTimer);
    offerTimer = 0;
    if (!workingQuiet() || offered.value || flying.value || biting.value) return;
    offerTimer = window.setTimeout(() => {
      offerTimer = 0;
      if (workingQuiet() && !flying.value && !biting.value) offered.value = true;
    }, delay);
  }

  function cancelTreat() {
    clearTimers();
    offered.value = false;
    flying.value = false;
    biting.value = false;
  }

  function finishFlight() {
    if (!flying.value) return;
    flying.value = false;
    offered.value = false;
    window.clearTimeout(flightTimer);
    flightTimer = 0;
    if (!workingQuiet()) return;
    biting.value = true;
    biteTimer = window.setTimeout(() => {
      biteTimer = 0;
      biting.value = false;
      scheduleOffer(OFFER_AGAIN);
    }, BITE_MS);
  }

  function feed() {
    if (!offered.value || flying.value || biting.value) return;
    window.clearTimeout(offerTimer);
    offerTimer = 0;
    flying.value = true;
    flightTimer = window.setTimeout(finishFlight, FLIGHT_MS);
  }

  function onTreatEnd(event: AnimationEvent) {
    if (event.animationName !== 'treat-bite') return;
    finishFlight();
  }

  watch(
    () => {
      const current = state.value;
      if (!current) return 'wait';
      if (current.phase !== 'working' || current.panelOpen || current.milestone) return 'hide';
      return 'work';
    },
    (mode, previous) => {
      if (mode !== 'work') {
        if (mode === 'hide') cancelTreat();
        return;
      }
      if (previous !== 'work') scheduleOffer(OFFER_DELAY);
    },
    { immediate: true },
  );

  onUnmounted(cancelTreat);

  return { offered, flying, biting, feed, onTreatEnd };
}
