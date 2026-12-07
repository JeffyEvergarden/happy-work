<script setup lang="ts">
import { nextTick, onMounted } from 'vue';
import { t } from '../shared/i18n';
import PetView from './components/PetView.vue';
import ScenesBoard from './components/ScenesBoard.vue';
import SettingsView from './components/SettingsView.vue';
import ChatView from './components/ChatView.vue';

const params = new URLSearchParams(location.search);
const welcome = params.get('view') === 'welcome';
const settings = params.get('view') === 'settings' || welcome;
const chat = params.get('view') === 'chat';
const scenes = params.get('view') === 'scenes';
if (params.get('capture') === '1') document.body.classList.add('capture');
document.body.classList.add(settings ? 'settings' : chat ? 'chat' : scenes ? 'scenes' : 'pet');

const ready = typeof window.api !== 'undefined';
const blocked = t(navigator.language, 'needElectron');

onMounted(async () => {
  if (!ready || !(settings || chat || scenes)) return;
  await nextTick();
  window.api.popupPainted();
});
</script>

<template>
  <p v-if="!ready" class="lede">{{ blocked }}</p>
  <SettingsView v-else-if="settings" :welcome="welcome" />
  <ChatView v-else-if="chat" />
  <ScenesBoard v-else-if="scenes" />
  <PetView v-else />
</template>
