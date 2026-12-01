import { ref } from 'vue';
import { LOCALES, normalizeLocale, t as translate } from '../../shared/i18n';
import type { Locale } from '../../shared/types';

// 每个窗口各自记当前语言。模板里调用 t() 时会读到 locale，切换后整页跟着刷新。
const locale = ref<Locale>('zh-CN');

export function useI18n() {
  function setLocale(next: unknown) {
    const normalized = normalizeLocale(next);
    if (locale.value === normalized && document.documentElement.lang === normalized) return;
    locale.value = normalized;
    document.documentElement.lang = normalized;
    document.title = translate(normalized, 'appName');
  }

  function t(key: string, vars?: Record<string, string | number>) {
    return translate(locale.value, key, vars);
  }

  return { locale, setLocale, t, LOCALES };
}
