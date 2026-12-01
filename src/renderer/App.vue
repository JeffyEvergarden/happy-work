<script setup lang="ts">
import { t } from '../shared/i18n';
import PetView from './components/PetView.vue';
import SettingsView from './components/SettingsView.vue';

const params = new URLSearchParams(location.search);
const settings = params.get('view') === 'settings';
if (params.get('capture') === '1') document.body.classList.add('capture');
document.body.classList.add(settings ? 'settings' : 'pet');

const ready = typeof window.api !== 'undefined';
const blocked = t(navigator.language, 'needElectron');
</script>

<template>
  <p v-if="!ready" class="lede">{{ blocked }}</p>
  <SettingsView v-else-if="settings" />
  <PetView v-else />
</template>
