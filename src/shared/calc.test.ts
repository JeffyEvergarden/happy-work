// 第一组数字锁住参考图：2026-11-02 15:05:38、时薪 17.24、午休 12:00–13:30。
// 进度 61.3%、已工作 4.59/7.50 小时、激励句「再过 2小时53分」都从这里来。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSnapshot, nextMilestone, normalizeConfig } from './calc';
import { t, catalog, LOCALES } from './i18n';

const office = {
  start: '09:00',
  end: '18:00',
  lunchEnabled: true,
  lunchStart: '12:00',
  lunchEnd: '13:30',
  workDays: [1, 2, 3, 4, 5],
  payMode: 'hourly',
  hourlyRate: 17.24,
  monthlySalary: 0,
  items: [{ name: '一件 T 恤', price: 129 }],
  dayOffDates: [],
};

test('工作日下午的金额、进度和激励句与参考图一致', () => {
  const now = new Date(2026, 10, 2, 15, 5, 38);
  assert.equal(now.getDay(), 1);
  const snap = buildSnapshot(now, office);

  const workedSeconds = 3 * 3600 + (1 * 3600 + 35 * 60 + 38);
  const earned = (workedSeconds * 17.24) / 3600;
  assert.ok(Math.abs(snap.earned - earned) < 1e-6);
  assert.equal(snap.phase, 'working');
  assert.equal(snap.statusLabel, '上班中');
  assert.equal(snap.expression, 'calm');
  assert.equal(snap.progressText, '61.3%');
  assert.equal(snap.hoursText, '已工作 4.59 / 7.50 小时');
  assert.equal(snap.countdownLabel, '距离下班还有 2小时54分22秒');
  assert.equal(snap.speech, '再过 2小时53分，\n一件 T 恤就赚回来了。');
  assert.equal(snap.perSecondText, '当前赚钱速度 ¥0.0048 / 秒');
  assert.equal(snap.fullDayText, '¥129.30');
  assert.equal(snap.earnedText, '¥79.1986');
  assert.equal(snap.nowText, '2026-11-02 周一 15:05:38');
  assert.ok(Math.abs(snap.monthTotal - earned) < 1e-6);
});

test('午休停薪，下班封顶，上班前还没开始', () => {
  const lunch = buildSnapshot(new Date(2026, 10, 2, 12, 30, 0), office);
  assert.equal(lunch.phase, 'lunch');
  assert.equal(lunch.expression, 'lunch');
  assert.ok(Math.abs(lunch.earned - 3 * 17.24) < 1e-6);
  assert.equal(lunch.perSecondText, '午休不计薪，回来再继续跳。');
  assert.equal(lunch.countdownLabel, '午休还剩 1小时0分0秒');

  const morning = buildSnapshot(new Date(2026, 10, 2, 10, 0, 0), office);
  assert.equal(morning.phase, 'working');
  assert.equal(morning.expression, 'calm');

  const late = buildSnapshot(new Date(2026, 10, 2, 17, 0, 0), office);
  assert.equal(late.expression, 'calm');

  const almostDone = buildSnapshot(new Date(2026, 10, 2, 17, 40, 0), office);
  assert.equal(almostDone.expression, 'expectant');

  const before = buildSnapshot(new Date(2026, 10, 2, 8, 0, 0), office);
  assert.equal(before.phase, 'before');
  assert.equal(before.expression, 'morning');
  assert.equal(before.earned, 0);
  assert.equal(before.speech, '早。09:00 我再开始算。');

  const after = buildSnapshot(new Date(2026, 10, 2, 19, 0, 0), office);
  assert.equal(after.phase, 'after');
  assert.equal(after.expression, 'offwork');
  assert.ok(Math.abs(after.earned - 129.3) < 1e-6);
  assert.equal(after.speech, '今天干了 7小时30分。赚了 ¥129.30。够一件 T 恤。');
  assert.equal(after.speechKind, 'close');
});

test('休息日不计薪，本月已过工作日按满勤计入', () => {
  const sunday = buildSnapshot(new Date(2026, 10, 1, 15, 0, 0), office);
  assert.equal(sunday.phase, 'weekend');
  assert.equal(sunday.expression, 'beach');
  assert.equal(sunday.earned, 0);
  assert.equal(sunday.speech, '今天去海边。我陪你躺着。');

  const wednesday = buildSnapshot(new Date(2026, 10, 4, 15, 5, 38), office);
  const oneDay = (3 * 3600 + (1 * 3600 + 35 * 60 + 38)) * 17.24 / 3600;
  assert.ok(Math.abs(wednesday.monthTotal - (129.3 * 2 + oneDay)) < 1e-4);
});

test('月薪按当月工作日平分，月底加总回到月薪', () => {
  const config = {
    ...office,
    payMode: 'monthly',
    monthlySalary: 10000,
    hourlyRate: 0,
    items: [],
  };
  const end = buildSnapshot(new Date(2026, 10, 30, 19, 0, 0), config);
  assert.ok(Math.abs(end.monthTotal - 10000) < 0.02);

  const withLeave = buildSnapshot(new Date(2026, 10, 30, 19, 0, 0), {
    ...config,
    dayOffDates: ['2026-11-02'],
  });
  assert.equal(withLeave.phase, 'after');
  assert.ok(Math.abs(withLeave.monthTotal - (10000 * 20) / 21) < 0.05);
  assert.ok(withLeave.monthTotal < end.monthTotal);
});

test('跨天班次算在开班那天', () => {
  const config = {
    start: '22:00',
    end: '06:00',
    lunchEnabled: false,
    workDays: [0, 1, 2, 3, 4, 5, 6],
    payMode: 'hourly',
    hourlyRate: 100,
    items: [],
    dayOffDates: [],
  };
  const during = buildSnapshot(new Date(2026, 10, 2, 1, 0, 0), config);
  assert.equal(during.phase, 'working');
  assert.ok(Math.abs(during.earned - 300) < 1e-6);
  assert.equal(during.countdownLabel, '距离下班还有 5小时0分0秒');

  const morning = buildSnapshot(new Date(2026, 10, 2, 10, 0, 0), config);
  assert.equal(morning.phase, 'before');
  assert.equal(morning.earned, 0);
  assert.ok(Math.abs(morning.monthTotal - 800) < 1e-6);
});

test('今天休息会从本月累计里拿掉这一天', () => {
  const off = buildSnapshot(new Date(2026, 10, 2, 15, 0, 0), {
    ...office,
    dayOffDates: ['2026-11-02'],
  });
  assert.equal(off.phase, 'dayoff');
  assert.equal(off.earned, 0);
  assert.equal(off.dayOffLabel, '恢复今天上班');
  assert.equal(off.monthTotal, 0);
});

test('物价跨过阈值时只庆祝新到手的那一件', () => {
  const items = [
    { name: '一杯奶茶', price: 18 },
    { name: '一份午饭', price: 35 },
  ];
  assert.equal(nextMilestone(items, null, 40), null);
  assert.equal(nextMilestone(items, 10, 20)?.name, '一杯奶茶');
  assert.equal(nextMilestone(items, 10, 40)?.name, '一份午饭');
  assert.equal(nextMilestone(items, 40, 3)?.reset, true);
});

test('英文、日文和繁体使用各自的文案', () => {
  const now = new Date(2026, 10, 2, 15, 5, 38);
  const en = buildSnapshot(now, { ...office, locale: 'en' });
  assert.equal(en.statusLabel, 'At work');
  assert.equal(en.countdownLabel, '2 hr 54 min 22 sec until clock-out');
  assert.equal(en.hoursText, 'Worked 4.59 / 7.50 hr');
  assert.match(en.speech, /In 2 hr 53 min/);

  const ja = buildSnapshot(now, { ...office, locale: 'ja' });
  assert.equal(ja.statusLabel, '仕事中');
  assert.match(ja.countdownLabel, /退勤まで/);

  const tw = buildSnapshot(now, { ...office, locale: 'zh-TW' });
  assert.equal(tw.countdownLabel, '距離下班還有 2小時54分22秒');
  assert.equal(tw.nowText, '2026-11-02 週一 15:05:38');
});

test('四种语言的词条键一致，校准后的句子还在', () => {
  const baseKeys = Object.keys(catalog('zh-CN')).filter((key) => key !== 'items').sort();
  for (const locale of LOCALES) {
    const pack = catalog(locale);
    const keys = Object.keys(pack).filter((key) => key !== 'items').sort();
    assert.deepEqual(keys, baseKeys);
    for (const key of baseKeys) assert.equal(typeof pack[key], 'string', `${locale} ${key}`);
    assert.ok(pack.items.length >= 1);
  }
  assert.equal(t('zh-CN', 'speechNext', { wait: '2小时53分', name: '一件 T 恤' }), '再过 2小时53分，\n一件 T 恤就赚回来了。');
  assert.equal(t('zh-CN', 'treatSpeech'), '好吃。这口算我请的。');
  assert.equal(t('zh-TW', 'petAlt'), '哆啦A夢');
  assert.equal(t('zh-TW', 'redo'), '重做');
  assert.equal(t('en', 'speechNext', { wait: '2 hr 53 min', name: 'a T-shirt' }), 'In 2 hr 53 min,\na T-shirt is paid for.');
  assert.equal(t('ja', 'status.working'), '仕事中');
  assert.equal(t('ja', 'paySummary', { hours: '7.50', span: '', money: '¥17.24' }).includes('有給'), false);
  assert.match(t('ja', 'paySummary', { hours: '7.50', span: '（日またぎ）', money: '¥17.24' }), /計算時間/);
});

test('下班收一天，早上记得昨天，快够到时改口说东西', () => {
  const morning = buildSnapshot(new Date(2026, 10, 3, 8, 0, 0), office, { yesterdayWorked: true });
  assert.equal(morning.phase, 'before');
  assert.equal(morning.speech, '昨天也撑到下班了。09:00 我再开始算。');
  assert.equal(morning.speechKind, 'memory');

  const quietMorning = buildSnapshot(new Date(2026, 10, 3, 8, 0, 0), {
    ...office,
    quietDate: '2026-11-03',
  }, { yesterdayWorked: true });
  assert.equal(quietMorning.quiet, true);
  assert.equal(quietMorning.speech, '早。09:00 我再开始算。');

  const unpaid = buildSnapshot(new Date(2026, 10, 2, 15, 5, 38), {
    ...office,
    hourlyRate: 0,
  });
  assert.equal(unpaid.payReady, false);
  assert.equal(unpaid.speech, '你忙你的。我就在旁边。');
  assert.equal(unpaid.perSecond, 0);

  const close = buildSnapshot(new Date(2026, 10, 2, 17, 15, 0), office);
  assert.equal(close.speechKind, 'sit');
  assert.equal(close.speech, '再坐一会儿，\n够一件 T 恤。');
  const nextMinute = buildSnapshot(new Date(2026, 10, 2, 17, 16, 0), office);
  assert.equal(nextMinute.speechKind, 'next');

  const midMorning = buildSnapshot(new Date(2026, 10, 2, 10, 0, 0), office);
  assert.equal(midMorning.praiseSlot, 'morning');
  const afternoon = buildSnapshot(new Date(2026, 10, 2, 15, 5, 38), office);
  assert.equal(afternoon.praiseSlot, 'afternoon');
  const lunch = buildSnapshot(new Date(2026, 10, 2, 12, 30, 0), office);
  assert.equal(lunch.praiseSlot, '');
});

test('周五下班带一句这周，昨天的铜锣烧早上会提', () => {
  const friday = buildSnapshot(new Date(2026, 10, 6, 19, 0, 0), office);
  assert.equal(friday.phase, 'after');
  assert.equal(new Date(2026, 10, 6).getDay(), 5);
  assert.equal(friday.speech, '今天干了 7小时30分。赚了 ¥129.30。够一件 T 恤。这周也过来了。');

  const morning = buildSnapshot(new Date(2026, 10, 3, 8, 0, 0), office, { treatedYesterday: true });
  assert.equal(morning.speech, '昨天的铜锣烧我还记着。09:00 我再开始算。');
  const both = buildSnapshot(new Date(2026, 10, 3, 8, 0, 0), office, {
    yesterdayWorked: true,
    treatedYesterday: true,
  });
  assert.equal(both.speech, '昨天也撑到下班了。铜锣烧我请过。09:00 我再开始算。');
  const quiet = buildSnapshot(new Date(2026, 10, 3, 8, 0, 0), {
    ...office,
    quietDate: '2026-11-03',
  }, { yesterdayWorked: true, treatedYesterday: true });
  assert.equal(quiet.speech, '早。09:00 我再开始算。');
});

test('非法时间会退回默认班次', () => {
  const config = normalizeConfig({ start: 'bad', end: '18:00', payMode: 'hourly', hourlyRate: 10 });
  assert.equal(config.start, '09:00');
  assert.equal(config.payMode, 'hourly');
  assert.equal(config.petScale, 0.68);
  assert.equal(normalizeConfig({ petScale: 9 }).petScale, 1.45);
  assert.equal(normalizeConfig({ petScale: 0.1 }).petScale, 0.5);
});
