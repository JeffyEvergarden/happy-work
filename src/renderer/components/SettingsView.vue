<script setup lang="ts">
import { computed, onUnmounted, reactive, ref } from 'vue';
import LanguageMenu from './LanguageMenu.vue';
import { useI18n } from '../composables/useI18n';
import type { AppConfig, Locale, PayMode, PetState, WorkItem } from '../../shared/types';

interface DraftItem {
  name: string;
  price: string;
}

interface FormState {
  locale: Locale;
  start: string;
  end: string;
  lunchEnabled: boolean;
  lunchStart: string;
  lunchEnd: string;
  workDays: number[];
  payMode: PayMode;
  monthlySalary: string;
  hourlyRate: string;
  openAtLogin: boolean;
  alwaysOnTop: boolean;
  blurMoney: boolean;
  deepseekApiKey: string;
  items: DraftItem[];
}

const props = defineProps<{ welcome?: boolean }>();
const welcomeMode = ref(props.welcome === true);
const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
const { t, setLocale } = useI18n();
const api = window.api;
const form = reactive<FormState>({
  locale: 'zh-CN',
  start: '09:00',
  end: '18:00',
  lunchEnabled: true,
  lunchStart: '12:00',
  lunchEnd: '13:30',
  workDays: [1, 2, 3, 4, 5],
  payMode: 'monthly',
  monthlySalary: '',
  hourlyRate: '',
  openAtLogin: false,
  alwaysOnTop: true,
  blurMoney: false,
  deepseekApiKey: '',
  items: [],
});

const preview = ref('');
const message = ref('');
const messageOk = ref(true);
const submitted = ref(false);
const touched = reactive<Record<string, boolean>>({});
const hourlyText = ref('');
const fullDayLabel = ref('');
const fullDayText = ref('');
const speedText = ref('');
const showDayOff = ref(false);
const dayOffLabel = ref('');
let previewTimer = 0;

const monthly = computed(() => form.payMode === 'monthly');

function showMessage(text: string, ok: boolean) {
  message.value = text;
  messageOk.value = ok;
}

function clearChecks() {
  submitted.value = false;
  for (const key of Object.keys(touched)) delete touched[key];
}

function canonicalClock(raw: string) {
  const text = raw.trim();
  const colon = /^(\d{1,2}):(\d{2})$/.exec(text);
  const digits = /^(\d{3,4})$/.exec(text);
  let hours = Number.NaN;
  let minutes = Number.NaN;
  if (colon) {
    hours = Number(colon[1]);
    minutes = Number(colon[2]);
  } else if (digits) {
    const padded = digits[1].padStart(4, '0');
    hours = Number(padded.slice(0, 2));
    minutes = Number(padded.slice(2));
  } else {
    return '';
  }
  if (hours > 23 || minutes > 59) return '';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function moneyOk(raw: string) {
  const text = raw.trim().replace(/\.$/, '');
  return /^\d+(\.\d+)?$/.test(text) && Number(text) > 0;
}

type ClockField = 'start' | 'end' | 'lunchStart' | 'lunchEnd';

function blurClock(key: ClockField) {
  touched[key] = true;
  const next = canonicalClock(form[key]);
  if (next) form[key] = next;
  queuePreview();
}

const errors = computed(() => {
  const time = t('timeInvalid');
  const lunch = form.lunchEnabled;
  const rows = form.items.map((item) => {
    const name = item.name.trim();
    const price = item.price.trim();
    if (!name && !price) return { name: '', price: '' };
    return {
      name: name ? '' : t('itemNameRequired'),
      price: moneyOk(price) ? '' : t('itemPriceInvalid'),
    };
  });
  return {
    start: canonicalClock(form.start) ? '' : time,
    end: canonicalClock(form.end) ? '' : time,
    lunchStart: !lunch || canonicalClock(form.lunchStart) ? '' : time,
    lunchEnd: !lunch || canonicalClock(form.lunchEnd) ? '' : time,
    workdays: form.workDays.length > 0 ? '' : t('needWorkday'),
    monthly: !monthly.value || !form.monthlySalary.trim() || moneyOk(form.monthlySalary) ? '' : t('payNeedMonthly'),
    hourly: monthly.value || !form.hourlyRate.trim() || moneyOk(form.hourlyRate) ? '' : t('payNeedHourly'),
    items: rows,
  };
});

function shown(key: string) {
  return submitted.value || !!touched[key];
}

function firstError() {
  const field = errors.value;
  const keys = ['start', 'end', 'lunchStart', 'lunchEnd', 'workdays', 'monthly', 'hourly'] as const;
  for (const key of keys) {
    if (field[key]) return field[key];
  }
  for (const row of field.items) {
    if (row.name) return row.name;
    if (row.price) return row.price;
  }
  return '';
}

function fillForm(config: AppConfig) {
  form.locale = config.locale;
  form.start = config.start;
  form.end = config.end;
  form.lunchEnabled = !!config.lunchEnabled;
  form.lunchStart = config.lunchStart;
  form.lunchEnd = config.lunchEnd;
  form.payMode = config.payMode === 'hourly' ? 'hourly' : 'monthly';
  form.monthlySalary = config.monthlySalary ? String(config.monthlySalary) : '';
  form.hourlyRate = config.hourlyRate ? String(config.hourlyRate) : '';
  form.openAtLogin = !!config.openAtLogin;
  form.alwaysOnTop = config.alwaysOnTop !== false;
  form.blurMoney = !!config.blurMoney;
  form.deepseekApiKey = config.deepseekApiKey || '';
  form.workDays = [...(config.workDays || [])];
  form.items = (config.items || []).map((item) => ({ name: item.name, price: String(item.price) }));
  clearChecks();
  setLocale(config.locale);
}

function toggleDay(day: number) {
  if (form.workDays.includes(day)) form.workDays = form.workDays.filter((value) => value !== day);
  else form.workDays = [...form.workDays, day];
  queuePreview();
}

function addItem() {
  form.items.push({ name: '', price: '' });
}

function removeItem(index: number) {
  form.items.splice(index, 1);
  queuePreview();
}

function readForm(): { error: string } | { config: Partial<AppConfig> } {
  const problem = firstError();
  if (problem) return { error: problem };
  const monthlySalary = Number(form.monthlySalary);
  const hourlyRate = Number(form.hourlyRate);
  const items: WorkItem[] = [];
  for (const row of form.items) {
    const name = row.name.trim();
    const rawPrice = row.price.trim();
    if (!name && !rawPrice) continue;
    items.push({ name, price: Number(rawPrice) });
  }
  return {
    config: {
      locale: form.locale,
      start: canonicalClock(form.start),
      end: canonicalClock(form.end),
      lunchEnabled: form.lunchEnabled,
      lunchStart: canonicalClock(form.lunchStart),
      lunchEnd: canonicalClock(form.lunchEnd),
      workDays: [...form.workDays],
      payMode: form.payMode,
      monthlySalary: monthlySalary > 0 ? monthlySalary : 0,
      hourlyRate: hourlyRate > 0 ? hourlyRate : 0,
      items,
      openAtLogin: form.openAtLogin,
      alwaysOnTop: form.alwaysOnTop,
      blurMoney: form.blurMoney,
      deepseekApiKey: form.deepseekApiKey.trim(),
    },
  };
}

function queuePreview() {
  window.clearTimeout(previewTimer);
  previewTimer = window.setTimeout(async () => {
    const result = readForm();
    if ('error' in result) {
      preview.value = result.error;
      return;
    }
    const next = await api.preview(result.config);
    preview.value = next.text;
  }, 180);
}

async function onWelcome() {
  submitted.value = true;
  const start = canonicalClock(form.start);
  const end = canonicalClock(form.end);
  if (!start || !end) return;
  await api.saveConfig({
    start,
    end,
    blurMoney: form.blurMoney,
    lunchEnabled: true,
    lunchStart: canonicalClock(form.lunchStart) || '12:00',
    lunchEnd: canonicalClock(form.lunchEnd) || '13:30',
    workDays: form.workDays.length ? [...form.workDays] : [1, 2, 3, 4, 5],
    openAtLogin: false,
    alwaysOnTop: true,
  });
  api.closeSettings();
}

async function onSubmit() {
  submitted.value = true;
  const result = readForm();
  if ('error' in result) {
    showMessage(result.error, false);
    document.querySelector('.field.invalid, .chips.invalid')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  const saved = await api.saveConfig(result.config);
  showMessage(saved.summary || t('saved'), true);
}

async function onReset() {
  fillForm(await api.getDefaults());
  queuePreview();
  showMessage(t('resetHint'), true);
}

async function onPickLocale(value: Locale) {
  form.locale = value;
  setLocale(value);
  await api.saveConfig({ locale: value });
}

function applyState(next: PetState) {
  setLocale(next.locale);
  hourlyText.value = next.hourlyText;
  fullDayLabel.value = next.fullDayLabel;
  fullDayText.value = next.fullDayText;
  speedText.value = next.perSecondText;
  showDayOff.value = next.showDayOffButton;
  dayOffLabel.value = next.dayOffLabel;
  document.body.classList.toggle('blurred', next.blur);
}

const stopState = api.onState(applyState);

void api.getConfig().then((config) => {
  fillForm(config);
  queuePreview();
});

function showRest() {
  welcomeMode.value = false;
  api.expandSettings();
}

onUnmounted(() => {
  stopState();
  window.clearTimeout(previewTimer);
});
</script>

<template>
  <div id="settings-app">
    <form @submit.prevent="welcomeMode ? onWelcome() : onSubmit()" @input="queuePreview">
      <p class="brand">{{ t('appName') }}</p>
      <template v-if="welcomeMode">
        <h1>{{ t('welcomeTitle') }}</h1>
        <p class="lede">{{ t('welcomeLede') }}</p>
        <div class="time-grid">
          <label class="field" :class="{ invalid: shown('start') && errors.start }">
            <span>{{ t('clockIn') }}</span>
            <input v-model="form.start" class="field-input" inputmode="numeric" maxlength="5" placeholder="09:00" autocomplete="off" @blur="blurClock('start')" />
            <p v-if="shown('start') && errors.start" class="field-error">{{ errors.start }}</p>
          </label>
          <label class="field" :class="{ invalid: shown('end') && errors.end }">
            <span>{{ t('clockOut') }}</span>
            <input v-model="form.end" class="field-input" inputmode="numeric" maxlength="5" placeholder="18:00" autocomplete="off" @blur="blurClock('end')" />
            <p v-if="shown('end') && errors.end" class="field-error">{{ errors.end }}</p>
          </label>
        </div>
        <div class="choices">
          <label class="choice"><input v-model="form.blurMoney" type="radio" :value="false" /> <span>{{ t('welcomeShowMoney') }}</span></label>
          <label class="choice"><input v-model="form.blurMoney" type="radio" :value="true" /> <span>{{ t('welcomeHideMoney') }}</span></label>
        </div>
        <p class="field-hint">{{ t('welcomeMoneyHint') }}</p>
        <div class="save-row">
          <button class="text-btn" type="button" @click="showRest">{{ t('welcomeMore') }}</button>
          <button class="primary" type="submit">{{ t('welcomeSave') }}</button>
        </div>
      </template>
      <template v-else>
      <h1>{{ t('settingsHeading') }}</h1>
      <p class="lede">{{ t('lede') }}</p>

      <h2>{{ t('sectionTime') }}</h2>
      <div class="time-grid">
        <label class="field" :class="{ invalid: shown('start') && errors.start }">
          <span>{{ t('clockIn') }}</span>
          <input v-model="form.start" class="field-input" inputmode="numeric" maxlength="5" placeholder="09:00" autocomplete="off" @blur="blurClock('start')" />
          <p v-if="shown('start') && errors.start" class="field-error">{{ errors.start }}</p>
        </label>
        <label class="field" :class="{ invalid: shown('end') && errors.end }">
          <span>{{ t('clockOut') }}</span>
          <input v-model="form.end" class="field-input" inputmode="numeric" maxlength="5" placeholder="18:00" autocomplete="off" @blur="blurClock('end')" />
          <p v-if="shown('end') && errors.end" class="field-error">{{ errors.end }}</p>
        </label>
      </div>
      <p class="field-hint">{{ t('overnightHint') }}</p>
      <label class="check"><input v-model="form.lunchEnabled" type="checkbox" /> <span>{{ t('lunchOff') }}</span></label>
      <div class="time-grid">
        <label class="field" :class="{ invalid: shown('lunchStart') && errors.lunchStart }">
          <span>{{ t('lunchStart') }}</span>
          <input v-model="form.lunchStart" class="field-input" inputmode="numeric" maxlength="5" placeholder="12:00" autocomplete="off" :disabled="!form.lunchEnabled" @blur="blurClock('lunchStart')" />
          <p v-if="shown('lunchStart') && errors.lunchStart" class="field-error">{{ errors.lunchStart }}</p>
        </label>
        <label class="field" :class="{ invalid: shown('lunchEnd') && errors.lunchEnd }">
          <span>{{ t('lunchEnd') }}</span>
          <input v-model="form.lunchEnd" class="field-input" inputmode="numeric" maxlength="5" placeholder="13:30" autocomplete="off" :disabled="!form.lunchEnabled" @blur="blurClock('lunchEnd')" />
          <p v-if="shown('lunchEnd') && errors.lunchEnd" class="field-error">{{ errors.lunchEnd }}</p>
        </label>
      </div>
      <p class="field-hint">{{ t('workdays') }}</p>
      <div class="chips" :class="{ invalid: shown('workdays') && errors.workdays }">
        <button
          v-for="day in weekdayOrder"
          :key="day"
          class="chip"
          :class="{ on: form.workDays.includes(day) }"
          type="button"
          @click="toggleDay(day); touched.workdays = true"
        >
          {{ t(`weekday.${day}`) }}
        </button>
      </div>
      <p v-if="shown('workdays') && errors.workdays" class="field-error">{{ errors.workdays }}</p>

      <h2>{{ t('sectionPay') }}</h2>
      <div class="choices">
        <label class="choice"><input v-model="form.payMode" type="radio" value="monthly" /> <span>{{ t('monthly') }}</span></label>
        <label class="choice"><input v-model="form.payMode" type="radio" value="hourly" /> <span>{{ t('hourly') }}</span></label>
      </div>
      <div class="time-grid">
        <label class="field" :class="{ invalid: shown('monthly') && errors.monthly }">
          <span>{{ t('monthlyYuan') }}</span>
          <input v-model="form.monthlySalary" class="field-input" inputmode="decimal" placeholder="10000" autocomplete="off" :disabled="!monthly" @blur="touched.monthly = true" />
          <p v-if="shown('monthly') && errors.monthly" class="field-error">{{ errors.monthly }}</p>
        </label>
        <label class="field" :class="{ invalid: shown('hourly') && errors.hourly }">
          <span>{{ t('hourlyYuan') }}</span>
          <input v-model="form.hourlyRate" class="field-input" inputmode="decimal" placeholder="50" autocomplete="off" :disabled="monthly" @blur="touched.hourly = true" />
          <p v-if="shown('hourly') && errors.hourly" class="field-error">{{ errors.hourly }}</p>
        </label>
      </div>
      <p class="preview">{{ preview || t('payPreviewDefault') }}</p>
      <div class="stat-block">
        <p class="stat-line"><span>{{ t('hourlyLabel') }}</span> <b class="secret">{{ hourlyText }}</b></p>
        <p class="stat-line"><span>{{ fullDayLabel }}</span> <b class="secret">{{ fullDayText }}</b></p>
      </div>
      <p class="field-hint">{{ speedText }}</p>
      <p class="field-hint">{{ t('attendanceHint') }}</p>
      <button v-show="showDayOff" class="text-btn" type="button" @click="api.toggleToday()">{{ dayOffLabel }}</button>

      <h2>{{ t('sectionItems') }}</h2>
      <p class="field-hint">{{ t('itemsHint') }}</p>
      <div v-for="(item, index) in form.items" :key="index" class="item-block">
        <div class="item-row">
          <label class="field" :class="{ invalid: shown(`item-${index}-name`) && errors.items[index].name }">
            <span>{{ t('itemName') }}</span>
            <input v-model="item.name" class="field-input" type="text" maxlength="20" :placeholder="t('itemPlaceholder')" @blur="touched[`item-${index}-name`] = true" />
            <p v-if="shown(`item-${index}-name`) && errors.items[index].name" class="field-error">{{ errors.items[index].name }}</p>
          </label>
          <label class="field" :class="{ invalid: shown(`item-${index}-price`) && errors.items[index].price }">
            <span>{{ t('itemPrice') }}</span>
            <input v-model="item.price" class="field-input" inputmode="decimal" :placeholder="t('itemPrice')" @blur="touched[`item-${index}-price`] = true" />
            <p v-if="shown(`item-${index}-price`) && errors.items[index].price" class="field-error">{{ errors.items[index].price }}</p>
          </label>
          <button class="text-btn" type="button" @click="removeItem(index)">{{ t('remove') }}</button>
        </div>
      </div>
      <button class="text-btn" type="button" @click="addItem">{{ t('addItem') }}</button>

      <h2>{{ t('sectionPet') }}</h2>
      <div class="locale-field">
        <span>{{ t('language') }}</span>
        <LanguageMenu :model-value="form.locale" @update:model-value="onPickLocale" />
      </div>
      <label class="check"><input v-model="form.openAtLogin" type="checkbox" /> <span>{{ t('openAtLogin') }}</span></label>
      <label class="check"><input v-model="form.alwaysOnTop" type="checkbox" /> <span>{{ t('alwaysOnTop') }}</span></label>
      <label class="check"><input v-model="form.blurMoney" type="checkbox" /> <span>{{ t('blurCheck') }}</span></label>
      <label class="field">
        <span>{{ t('deepseekKey') }}</span>
        <input v-model="form.deepseekApiKey" class="field-input" type="password" autocomplete="off" spellcheck="false" />
        <p class="field-hint">{{ t('deepseekHint') }}</p>
      </label>

      <p class="save-msg" :class="messageOk ? 'good' : 'bad'">{{ message }}</p>
      <div class="save-row">
        <button class="text-btn" type="button" @click="onReset">{{ t('reset') }}</button>
        <button class="primary" type="submit">{{ t('save') }}</button>
      </div>
      <p class="footnote">{{ t('footnote') }}</p>
      </template>
    </form>
  </div>
</template>
