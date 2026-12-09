import { onUnmounted, ref, watch, type Ref } from 'vue';
import { TREAT_LIMIT } from '../../shared/plays';
import type { PetState } from '../../shared/types';

// 上班且账单收起时，隔很久才递一次铜锣烧。不理它就收回去。
const MINUTE = 60 * 1000;
const OFFER_FIRST_MIN = 10 * MINUTE;
const OFFER_FIRST_MAX = 16 * MINUTE;
const OFFER_AGAIN_MIN = 30 * MINUTE;
const OFFER_AGAIN_MAX = 45 * MINUTE;
const OFFER_LINGER = 18 * 1000;
const BITE_MS = 1500;
const FLIGHT_MS = 460;

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

export function useTreat(state: Ref<PetState | null>) {
  const offered = ref(false);
  const flying = ref(false);
  const biting = ref(false);
  const eaten = ref(0);
  let offerTimer = 0;
  let biteTimer = 0;
  let flightTimer = 0;
  let lingerTimer = 0;

  function clearTimers() {
    window.clearTimeout(offerTimer);
    window.clearTimeout(biteTimer);
    window.clearTimeout(flightTimer);
    window.clearTimeout(lingerTimer);
    offerTimer = 0;
    biteTimer = 0;
    flightTimer = 0;
    lingerTimer = 0;
  }

  function workingQuiet() {
    const current = state.value;
    return !!current && current.phase === 'working' && !current.panelOpen && !current.milestone && !current.quiet;
  }

  function canPlay() {
    const current = state.value;
    return !!current && !current.panelOpen && !current.milestone;
  }

  function scheduleOffer(delay = randomBetween(OFFER_AGAIN_MIN, OFFER_AGAIN_MAX)) {
    window.clearTimeout(offerTimer);
    offerTimer = 0;
    if (eaten.value >= TREAT_LIMIT) return;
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
    if (!canPlay()) return;
    eaten.value += 1;
    biting.value = true;
    window.api.markTreat(state.value?.toggleDateKey || '');
    biteTimer = window.setTimeout(() => {
      biteTimer = 0;
      biting.value = false;
      if (workingQuiet()) scheduleOffer();
    }, BITE_MS);
  }

  function feedNow(): 'ok' | 'busy' | 'full' {
    if (flying.value || biting.value) return 'busy';
    if (eaten.value >= TREAT_LIMIT) return 'full';
    if (!canPlay()) return 'busy';
    window.clearTimeout(offerTimer);
    window.clearTimeout(lingerTimer);
    offerTimer = 0;
    lingerTimer = 0;
    offered.value = true;
    flying.value = true;
    flightTimer = window.setTimeout(finishFlight, FLIGHT_MS);
    return 'ok';
  }

  function onTreatEnd(event: AnimationEvent) {
    if (event.animationName !== 'treat-bite') return;
    finishFlight();
  }

  watch(offered, (on) => {
    window.clearTimeout(lingerTimer);
    lingerTimer = 0;
    if (!on || flying.value || biting.value) return;
    lingerTimer = window.setTimeout(() => {
      lingerTimer = 0;
      if (!offered.value || flying.value || biting.value) return;
      offered.value = false;
      if (workingQuiet()) scheduleOffer();
    }, OFFER_LINGER);
  });

  watch(
    () => {
      const current = state.value;
      if (!current) return 'wait';
      if (current.quiet || current.phase !== 'working' || current.panelOpen || current.milestone) return 'hide';
      return 'work';
    },
    (mode, previous) => {
      if (state.value && state.value.phase !== 'working') eaten.value = 0;
      if (mode !== 'work') {
        if (mode === 'hide') cancelTreat();
        return;
      }
      if (previous !== 'work') scheduleOffer(randomBetween(OFFER_FIRST_MIN, OFFER_FIRST_MAX));
    },
    { immediate: true },
  );

  onUnmounted(cancelTreat);

  return { offered, flying, biting, eaten, feedNow, onTreatEnd };
}
