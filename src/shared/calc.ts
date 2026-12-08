// 计薪和桌宠文案。金额用当前时间戳现算，不靠每秒累加，休眠或改系统时间都不会漂。
// 跨天班次（如下班早于上班）归到开班那天。月薪按当月应出勤日平分；
// 已经过去的出勤日按满勤计入，今天只算已经走过的有效工时，午休不计。

import { t, normalizeLocale, defaultItems } from './i18n';
import { phaseSpeech, pickScene } from './scenes';
import type { AppConfig, Expression, Locale, PayFigures, Phase, PraiseSlot, Shift, ShiftKind, Snapshot, SpeechKind, WorkItem } from './types';

// workDays 用 Date#getDay()：0 是周日，1 是周一。
function defaultConfig(locale: string = 'zh-CN'): AppConfig {
  const lang = normalizeLocale(locale);
  return {
    locale: lang,
    start: '09:00',
    end: '18:00',
    lunchEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:30',
    workDays: [1, 2, 3, 4, 5],
    payMode: 'monthly',
    hourlyRate: 0,
    monthlySalary: 0,
    items: defaultItems(lang),
    dayOffDates: [],
    blurMoney: false,
    openAtLogin: false,
    alwaysOnTop: true,
    welcomed: false,
    anchor: null,
    petScale: 0.68,
    deepseekApiKey: '',
    quietDate: '',
  };
}

const PET_SCALE_MIN = 0.5;
const PET_SCALE_MAX = 1.45;

function normalizePetScale(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return defaultConfig().petScale;
  return Math.min(PET_SCALE_MAX, Math.max(PET_SCALE_MIN, Math.round(number * 100) / 100));
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function finiteNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function parseClock(value: unknown, fallback: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!match) {
    if (value === fallback) return 0;
    return parseClock(fallback, '00:00');
  }
  const hours = Math.min(23, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));
  return hours * 60 + minutes;
}

function clockText(minutes: number): string {
  const rounded = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${pad(Math.floor(rounded / 60))}:${pad(rounded % 60)}`;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + amount);
  return next;
}

function atMinutes(day: Date, minutes: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes, 0, 0);
}

function normalizeWorkDays(value: unknown): number[] {
  if (!Array.isArray(value)) return [1, 2, 3, 4, 5];
  return [...new Set(value.map(Number).filter((day) => day >= 0 && day <= 6))].sort((a, b) => a - b);
}

function normalizeItems(value: unknown): WorkItem[] {
  if (!Array.isArray(value)) {
    return defaultConfig().items.map((item) => ({ ...item }));
  }
  return value
    .map((item) => ({
      name: String(item?.name || '').trim(),
      price: Number(item?.price),
    }))
    .filter((item) => item.name && Number.isFinite(item.price) && item.price > 0)
    .slice(0, 30);
}

function normalizeConfig(input: unknown): AppConfig {
  const base = defaultConfig();
  const source = (input && typeof input === 'object' ? input : {}) as Partial<AppConfig>;
  return {
    ...base,
    ...source,
    start: clockText(parseClock(source.start ?? base.start, base.start)),
    end: clockText(parseClock(source.end ?? base.end, base.end)),
    lunchStart: clockText(parseClock(source.lunchStart ?? base.lunchStart, base.lunchStart)),
    lunchEnd: clockText(parseClock(source.lunchEnd ?? base.lunchEnd, base.lunchEnd)),
    lunchEnabled: source.lunchEnabled !== undefined ? !!source.lunchEnabled : base.lunchEnabled,
    workDays: normalizeWorkDays(source.workDays !== undefined ? source.workDays : base.workDays),
    payMode: source.payMode === 'hourly' ? 'hourly' : 'monthly',
    hourlyRate: finiteNumber(source.hourlyRate !== undefined ? source.hourlyRate : base.hourlyRate),
    monthlySalary: finiteNumber(source.monthlySalary !== undefined ? source.monthlySalary : base.monthlySalary),
    items: normalizeItems(source.items !== undefined ? source.items : base.items),
    dayOffDates: Array.isArray(source.dayOffDates) ? source.dayOffDates.map(String) : [],
    blurMoney: !!source.blurMoney,
    openAtLogin: !!source.openAtLogin,
    alwaysOnTop: source.alwaysOnTop !== false,
    welcomed: !!source.welcomed,
    locale: normalizeLocale(source.locale || base.locale),
    anchor: source.anchor && Number.isFinite(source.anchor.x) && Number.isFinite(source.anchor.y)
      ? { x: source.anchor.x, y: source.anchor.y }
      : null,
    petScale: normalizePetScale(source.petScale),
    deepseekApiKey: String(source.deepseekApiKey ?? '').trim().slice(0, 200),
    quietDate: /^\d{4}-\d{2}-\d{2}$/.test(String(source.quietDate || '')) ? String(source.quietDate) : '',
  };
}

function isMarkedOff(day: Date, config: AppConfig): boolean {
  return config.dayOffDates.includes(dateKey(day));
}

function isWorkday(day: Date, config: AppConfig): boolean {
  return config.workDays.includes(day.getDay()) && !isMarkedOff(day, config);
}

function sampleMonday(): Date {
  for (let offset = 0; offset < 7; offset += 1) {
    const day = new Date(2026, 0, 4 + offset);
    if (day.getDay() === 1) return day;
  }
  return new Date(2026, 0, 5);
}

// 生成某一天的班次。end <= start 时结束时间推到次日，午休若落在午夜后也一起推。
function buildShift(day: Date, config: AppConfig): Shift | null {
  if (!isWorkday(day, config)) return null;
  const origin = startOfDay(day);
  const startMin = parseClock(config.start, '09:00');
  const endMin = parseClock(config.end, '18:00');
  const start = atMinutes(origin, startMin);
  let end = atMinutes(origin, endMin);
  const crosses = endMin <= startMin;
  if (crosses) end = addDays(end, 1);
  if (end.getTime() === start.getTime()) end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  let lunch = null;
  if (config.lunchEnabled) {
    const lunchStartMin = parseClock(config.lunchStart, '12:00');
    const lunchEndMin = parseClock(config.lunchEnd, '13:30');
    let lunchStart = atMinutes(origin, lunchStartMin);
    let lunchEnd = atMinutes(origin, lunchEndMin);
    if (crosses && lunchStartMin < startMin) lunchStart = addDays(lunchStart, 1);
    if (lunchEnd.getTime() <= lunchStart.getTime() || (crosses && lunchEndMin <= startMin)) {
      lunchEnd = addDays(lunchEnd, 1);
    }
    lunch = { start: lunchStart, end: lunchEnd };
  }

  return { origin, start, end, lunch };
}

// 用一个固定的周一算出「一个普通工作日有多长」，不依赖今天是不是出勤日。
function standardShift(config: AppConfig): Shift | null {
  return buildShift(sampleMonday(), {
    ...config,
    workDays: [1],
    dayOffDates: [],
  });
}

// 从班次里挖掉午休，得到真正计薪的时间段。午休在班次外就当没设。
function paidIntervals(shift: Shift | null): Array<[number, number]> {
  if (!shift) return [];
  const spanStart = shift.start.getTime();
  const spanEnd = shift.end.getTime();
  if (!shift.lunch) return [[spanStart, spanEnd]];

  const cutStart = Math.max(shift.lunch.start.getTime(), spanStart);
  const cutEnd = Math.min(shift.lunch.end.getTime(), spanEnd);
  if (cutEnd <= cutStart) return [[spanStart, spanEnd]];

  const intervals: Array<[number, number]> = [];
  if (cutStart > spanStart) intervals.push([spanStart, cutStart]);
  if (cutEnd < spanEnd) intervals.push([cutEnd, spanEnd]);
  return intervals;
}

function intervalMs(intervals: Array<[number, number]>): number {
  return intervals.reduce((sum, [start, end]) => sum + Math.max(0, end - start), 0);
}

function paidMsUntil(shift: Shift, now: Date): number {
  const time = now.getTime();
  let worked = 0;
  for (const [start, end] of paidIntervals(shift)) {
    if (time <= start) continue;
    worked += Math.min(time, end) - start;
  }
  return worked;
}

function lunchActive(shift: Shift | null, now: Date): boolean {
  if (!shift?.lunch) return false;
  const time = now.getTime();
  const start = Math.max(shift.lunch.start.getTime(), shift.start.getTime());
  const end = Math.min(shift.lunch.end.getTime(), shift.end.getTime());
  return end > start && time >= start && time < end;
}

function containsShift(shift: Shift | null, now: Date): boolean {
  if (!shift) return false;
  const time = now.getTime();
  return time >= shift.start.getTime() && time < shift.end.getTime();
}

// 夜里可能还在昨天的夜班里，所以要同时看今天和昨天。
// phase：before 未到点，working 计薪中，lunch 午休，after 已下班，dayoff 手动休息，weekend 非出勤日。
function selectShift(now: Date, config: AppConfig): { shift: Shift | null; phase: Phase } {
  const today = startOfDay(now);
  const todayShift = buildShift(today, config);
  const yesterdayShift = buildShift(addDays(today, -1), config);

  if (containsShift(yesterdayShift, now) && !containsShift(todayShift, now)) {
    return { shift: yesterdayShift, phase: lunchActive(yesterdayShift, now) ? 'lunch' : 'working' };
  }
  if (containsShift(todayShift, now)) {
    return { shift: todayShift, phase: lunchActive(todayShift, now) ? 'lunch' : 'working' };
  }
  if (todayShift && now.getTime() < todayShift.start.getTime()) {
    return { shift: todayShift, phase: 'before' };
  }
  if (todayShift && now.getTime() >= todayShift.end.getTime()) {
    return { shift: todayShift, phase: 'after' };
  }

  const scheduledToday = config.workDays.includes(today.getDay());
  const markedOff = isMarkedOff(today, config);
  return { shift: null, phase: scheduledToday && markedOff ? 'dayoff' : 'weekend' };
}

// 只按星期几统计，不扣「今天休息」。请假把当天收入归零，但不把时薪抬高。
function countWorkdays(year: number, month: number, config: AppConfig): number {
  const days = new Date(year, month + 1, 0).getDate();
  let count = 0;
  for (let day = 1; day <= days; day += 1) {
    if (config.workDays.includes(new Date(year, month, day).getDay())) count += 1;
  }
  return count;
}

function monthlyDayPay(config: AppConfig, when: Date): number {
  const days = countWorkdays(when.getFullYear(), when.getMonth(), config);
  if (days <= 0) return 0;
  return config.monthlySalary / days;
}

// 月薪模式下一整天工资 = 月薪 / 当月出勤天数，再按已计薪比例切出「已赚」。
// 这样月底加总能回到月薪，而不是被四舍五入的时薪带偏。
function payFigures(config: AppConfig, shift: Shift | null, now: Date, phase: Phase): PayFigures {
  const basis = shift || standardShift(config);
  const total = intervalMs(paidIntervals(basis));
  const hours = total / 3600000;
  if (total <= 0) {
    return { full: 0, earned: 0, hourly: 0, perSecond: 0, totalMs: 0, doneMs: 0, hours: 0 };
  }
  const when = shift ? shift.origin : now;
  const full = config.payMode === 'monthly'
    ? monthlyDayPay(config, when)
    : config.hourlyRate * hours;
  const done = shift && phase !== 'before' ? Math.min(total, paidMsUntil(shift, now)) : 0;
  const hourly = full / hours;
  return {
    full,
    earned: full * (done / total),
    hourly,
    perSecond: phase === 'working' ? hourly / 3600 : 0,
    totalMs: total,
    doneMs: done,
    hours,
  };
}

// 从现在起还要多久才能再赚到 yuan。中间的午休算进墙上时间，但那段不涨钱。
// 这个班次里赚不到就返回 null，桌宠就不会承诺一件下班前够不着的东西。
function msToEarn(shift: Shift | null, now: Date, yuan: number, perMs: number): number | null {
  if (!shift || perMs <= 0 || yuan <= 0) return yuan <= 0 ? 0 : null;
  let remaining = yuan / perMs;
  const time = now.getTime();
  for (const [start, end] of paidIntervals(shift)) {
    if (end <= time) continue;
    const from = Math.max(start, time);
    const available = end - from;
    if (remaining <= available + 0.5) return from + remaining - time;
    remaining -= available;
  }
  return null;
}

function formatDuration(ms: number, withSeconds: boolean, locale: Locale): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (!withSeconds) {
    if (totalSeconds < 60) return t(locale, 'underMinute');
    const totalMinutes = Math.floor(totalSeconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0 && minutes > 0) return t(locale, 'hoursMinutes', { hours, minutes });
    if (hours > 0) return t(locale, 'hoursOnly', { hours });
    return t(locale, 'minutesOnly', { minutes });
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return t(locale, 'durationHms', { hours, minutes, seconds });
  if (minutes > 0) return t(locale, 'durationMs', { minutes, seconds });
  return t(locale, 'durationS', { seconds });
}

function formatYuan(value: number, digits: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const negative = safe < 0;
  const [whole, fraction] = Math.abs(safe).toFixed(digits).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}¥${grouped}${fraction ? `.${fraction}` : ''}`;
}

function formatNow(now: Date, locale: Locale): string {
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  return t(locale, 'nowLine', { date, weekday: t(locale, `weekday.${now.getDay()}`), time });
}

function sortedItems(items: WorkItem[]): WorkItem[] {
  return [...items].sort((a, b) => a.price - b.price);
}

function payReadyOf(config: AppConfig): boolean {
  return config.payMode === 'hourly' ? config.hourlyRate > 0 : config.monthlySalary > 0;
}

const SIT_MS = 45 * 60 * 1000;

function praiseSlotOf(phase: Phase, shift: Shift | null, now: Date): PraiseSlot {
  if (phase !== 'working' || !shift) return '';
  const time = now.getTime();
  const start = shift.start.getTime();
  const end = shift.end.getTime();
  const mid = start + (end - start) / 2;
  const morningUntil = shift.lunch ? Math.max(shift.lunch.start.getTime(), start) : mid;
  const afternoonFrom = shift.lunch ? Math.min(shift.lunch.end.getTime(), end) : mid;
  if (time >= afternoonFrom + 25 * 60 * 1000 && time < end) return 'afternoon';
  if (time >= start + 40 * 60 * 1000 && time < morningUntil) return 'morning';
  return '';
}

function joinedNames(items: WorkItem[], locale: Locale): string {
  return items.map((item) => item.name).join(t(locale, 'listSep'));
}

function closeSpeech(locale: Locale, earned: number, doneMs: number, items: WorkItem[], payReady: boolean, blur: boolean): string {
  const hours = formatDuration(doneMs, false, locale);
  if (!payReady) return t(locale, 'dayCloseNoPay', { hours });
  const reached = sortedItems(items).filter((item) => item.price <= earned + 0.0001);
  const names = joinedNames(reached, locale);
  if (blur) {
    return names ? t(locale, 'dayCloseBlur', { hours, names }) : t(locale, 'dayCloseBlurNone', { hours });
  }
  const money = formatYuan(earned, 2);
  return names ? t(locale, 'dayClose', { hours, money, names }) : t(locale, 'dayCloseNone', { hours, money });
}

// 上班中挑「还差一点就买得起」的下一件。快够到时，整点附近改口说这件东西。
// 下班改成当天的收束。昨天上班过，第二天早上提一句。
function buildSpeech(
  phase: Phase,
  shift: Shift | null,
  now: Date,
  earned: number,
  hourly: number,
  items: WorkItem[],
  locale: Locale,
  options: { payReady: boolean; quiet: boolean; yesterdayWorked: boolean; treatedYesterday: boolean; blur: boolean; doneMs: number },
): { text: string; kind: SpeechKind } {
  const time = shift ? `${pad(shift.start.getHours())}:${pad(shift.start.getMinutes())}` : '';
  if (phase === 'before' && !options.quiet) {
    if (options.yesterdayWorked && options.treatedYesterday) {
      return { text: t(locale, 'yesterdayBoth', { time }), kind: 'memory' };
    }
    if (options.yesterdayWorked) {
      return { text: t(locale, 'yesterdayDone', { time }), kind: 'memory' };
    }
    if (options.treatedYesterday) {
      return { text: t(locale, 'yesterdayTreat', { time }), kind: 'memory' };
    }
  }
  if (phase === 'after') {
    let text = closeSpeech(locale, earned, options.doneMs, items, options.payReady, options.blur);
    if (shift && shift.origin.getDay() === 5) text = `${text}${t(locale, 'weekClose')}`;
    return { text, kind: 'close' };
  }

  const fixed = phaseSpeech(phase, locale);
  if (fixed) return { text: fixed.replaceAll('{time}', time), kind: 'fixed' };
  if (!options.payReady) return { text: t(locale, 'speechAccompany'), kind: 'accompany' };

  const itemsByPrice = sortedItems(items);
  const next = itemsByPrice.find((item) => item.price > earned + 0.0001);
  const reached = [...itemsByPrice].reverse().find((item) => item.price <= earned + 0.0001);
  if (!next) {
    return { text: reached ? t(locale, 'speechAll', { name: reached.name }) : t(locale, 'speechKeep'), kind: 'next' };
  }
  const wait = msToEarn(shift, now, next.price - earned, hourly / 3600000);
  if (wait == null) {
    return { text: reached ? t(locale, 'speechGot', { name: reached.name }) : t(locale, 'speechSave'), kind: 'next' };
  }
  if (wait <= SIT_MS && now.getMinutes() % 5 === 0) {
    return { text: t(locale, 'speechSit', { name: next.name }), kind: 'sit' };
  }
  return { text: t(locale, 'speechNext', { wait: formatDuration(wait, false, locale), name: next.name }), kind: 'next' };
}

// 哪张脸对应哪个阶段，写在 scenes.json 的 scenes 里。
function baseExpression(phase: Phase, progress: number): Expression {
  return pickScene(phase, progress).id;
}

function countdownLabel(phase: Phase, shift: Shift | null, now: Date, locale: Locale): string {
  if (phase === 'before') return t(locale, 'countBefore', { time: formatDuration(shift!.start.getTime() - now.getTime(), true, locale) });
  if (phase === 'working') return t(locale, 'countWorking', { time: formatDuration(shift!.end.getTime() - now.getTime(), true, locale) });
  if (phase === 'lunch') {
    const lunchEnd = Math.min(shift!.lunch!.end.getTime(), shift!.end.getTime());
    return t(locale, 'countLunch', { time: formatDuration(lunchEnd - now.getTime(), true, locale) });
  }
  if (phase === 'after') return t(locale, 'countAfter');
  if (phase === 'dayoff') return t(locale, 'countDayoff');
  return t(locale, 'countWeekend');
}

function speedText(phase: Phase, perSecond: number, locale: Locale): string {
  if (phase === 'working') return t(locale, 'speedWorking', { money: formatYuan(perSecond, 4) });
  if (phase === 'lunch') return t(locale, 'speedLunch');
  if (phase === 'before') return t(locale, 'speedBefore');
  if (phase === 'after') return t(locale, 'speedAfter');
  return t(locale, 'speedNone');
}

// 本月累计以当前班次的开班日所在月份为准，夜班跨月时仍算在开班那个月。
function monthEarned(now: Date, config: AppConfig): number {
  const selected = selectShift(now, config);
  const anchor = selected.shift ? selected.shift.origin : startOfDay(now);
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  let total = 0;
  for (let day = 1; day <= days; day += 1) {
    const date = new Date(year, month, day);
    const shift = buildShift(date, config);
    if (!shift || shift.start.getTime() > now.getTime()) continue;
    const phase = now.getTime() >= shift.end.getTime()
      ? 'after'
      : containsShift(shift, now)
        ? (lunchActive(shift, now) ? 'lunch' : 'working')
        : 'before';
    total += payFigures(config, shift, now, phase).earned;
  }
  return total;
}

function shiftKind(config: AppConfig): ShiftKind {
  const start = parseClock(config.start, '09:00');
  const end = parseClock(config.end, '18:00');
  if (end === start) return 'full';
  if (end < start) return 'overnight';
  return 'same';
}

// 给界面和托盘用的一整帧。主进程每秒调一次，渲染进程只负责填字。
function buildSnapshot(now: Date, input: unknown, memory?: { yesterdayWorked?: boolean; treatedYesterday?: boolean }): Snapshot {
  const config = normalizeConfig(input);
  const { shift, phase } = selectShift(now, config);
  const pay = payFigures(config, shift, now, phase);
  const progress = shift && pay.totalMs > 0 && phase !== 'before'
    ? Math.min(1, pay.doneMs / pay.totalMs)
    : 0;
  const workedHours = shift && phase !== 'before' ? pay.doneMs / 3600000 : 0;
  const hasShiftToday = phase === 'before' || phase === 'working' || phase === 'lunch' || phase === 'after';
  const kind = shiftKind(config);
  const monthTotal = monthEarned(now, config);
  const locale = config.locale;
  const payReady = payReadyOf(config);
  const quiet = config.quietDate === dateKey(now);
  const spoken = buildSpeech(phase, shift, now, pay.earned, pay.hourly, config.items, locale, {
    payReady,
    quiet,
    yesterdayWorked: !!memory?.yesterdayWorked,
    treatedYesterday: !!memory?.treatedYesterday,
    blur: config.blurMoney,
    doneMs: pay.doneMs,
  });

  return {
    locale,
    phase,
    expression: baseExpression(phase, progress),
    speech: spoken.text,
    speechKind: spoken.kind,
    payReady,
    quiet,
    praiseSlot: praiseSlotOf(phase, shift, now),
    shiftOrigin: shift ? dateKey(shift.origin) : '',
    shiftEndClock: shift ? `${pad(shift.end.getHours())}:${pad(shift.end.getMinutes())}` : '',
    statusLabel: t(locale, `status.${phase}`),
    countdownLabel: countdownLabel(phase, shift, now, locale),
    nowText: formatNow(now, locale),
    earned: pay.earned,
    earnedText: formatYuan(pay.earned, 4),
    earnedShort: formatYuan(pay.earned, 2),
    perSecond: pay.perSecond,
    perSecondText: payReady ? speedText(phase, pay.perSecond, locale) : t(locale, 'payLater'),
    progress,
    progressText: `${(progress * 100).toFixed(1)}%`,
    hoursText: t(locale, 'hoursWorked', { done: workedHours.toFixed(2), total: pay.hours.toFixed(2) }),
    monthTotal,
    monthText: formatYuan(monthTotal, 2),
    hourlyText: formatYuan(pay.hourly, 2),
    fullDayText: formatYuan(pay.full, 2),
    fullDayLabel: t(locale, hasShiftToday ? 'fullDayToday' : 'fullDayGeneric'),
    showDayOffButton: config.workDays.includes(now.getDay()),
    dayOffLabel: t(locale, config.dayOffDates.includes(dateKey(now)) ? 'dayOffResume' : 'dayOffSet'),
    toggleDateKey: dateKey(now),
    crossesMidnight: kind !== 'same',
    shiftKind: kind,
    scheduledHours: pay.hours,
    paySummary: describePay(config, now, pay),
  };
}

function describePay(config: AppConfig, now: Date, pay: PayFigures | null): string {
  const locale = config.locale;
  if (config.workDays.length === 0) return t(locale, 'payNoDays');
  if (config.payMode === 'monthly' && config.monthlySalary <= 0) return t(locale, 'payNeedMonthly');
  if (config.payMode === 'hourly' && config.hourlyRate <= 0) return t(locale, 'payNeedHourly');
  const kindText = config.shiftKind || shiftKind(config);
  const span = kindText === 'overnight' ? t(locale, 'payOvernight') : kindText === 'full' ? t(locale, 'payFull') : '';
  const hourly = pay ? pay.hourly : payFigures(config, selectShift(now, config).shift, now, 'before').hourly;
  const hours = pay ? pay.hours : scheduledHoursOf(config);
  return t(locale, 'paySummary', { hours: hours.toFixed(2), span, money: formatYuan(hourly, 2) });
}

function scheduledHoursOf(config: AppConfig): number {
  const shift = standardShift(config);
  return intervalMs(paidIntervals(shift)) / 3600000;
}

// 第一次算出金额时 previous 为空，不庆祝，避免打开应用就把已经买得起的东西报一遍。
// 金额往回掉（新的一天、改了工资）只重置，不庆祝。
function nextMilestone(items: WorkItem[], previousEarned: number | null, earned: number): { name?: string; reset?: boolean } | null {
  if (previousEarned == null || !Number.isFinite(previousEarned)) return null;
  if (earned + 0.5 < previousEarned) return { reset: true };
  const crossed = sortedItems(items)
    .filter((item) => item.price > previousEarned + 0.0001 && item.price <= earned + 0.0001);
  if (!crossed.length) return null;
  return { name: crossed[crossed.length - 1].name };
}

export {
  defaultConfig,
  normalizeConfig,
  normalizePetScale,
  buildSnapshot,
  nextMilestone,
  dateKey,
  describePay,
};
