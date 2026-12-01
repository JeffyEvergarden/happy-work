<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { Locale } from '../../shared/types';

const props = defineProps<{ modelValue: Locale }>();
const emit = defineEmits<{ 'update:modelValue': [value: Locale] }>();

const options: { value: Locale; label: string }[] = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
];

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const current = computed(() => options.find((item) => item.value === props.modelValue)?.label ?? options[0].label);

function choose(value: Locale) {
  open.value = false;
  if (value !== props.modelValue) emit('update:modelValue', value);
}

function onPointerDown(event: MouseEvent) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') open.value = false;
}

onMounted(() => {
  document.addEventListener('mousedown', onPointerDown);
  document.addEventListener('keydown', onKey);
});

onUnmounted(() => {
  document.removeEventListener('mousedown', onPointerDown);
  document.removeEventListener('keydown', onKey);
});
</script>

<template>
  <div ref="root" class="menu" :class="{ open }">
    <button
      class="menu-trigger"
      type="button"
      aria-haspopup="listbox"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span>{{ current }}</span>
      <svg class="menu-chevron" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 6.2L8 10.4l4.5-4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <ul v-show="open" class="menu-list" role="listbox">
      <li v-for="item in options" :key="item.value">
        <button
          class="menu-option"
          type="button"
          role="option"
          :aria-selected="item.value === modelValue"
          :class="{ on: item.value === modelValue }"
          @click="choose(item.value)"
        >
          {{ item.label }}
        </button>
      </li>
    </ul>
  </div>
</template>
