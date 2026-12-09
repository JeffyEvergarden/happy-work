// Electron 主进程。桌宠是透明无边框窗口，空白处要点穿到桌面。
// 窗口一直按账单展开后的高度摆放，打开账单不再改窗口大小，避免透明窗口闪一下。
// 点窗口关闭只是藏起来。退出可以从程序坞、任务栏或菜单栏图标的菜单里选。

import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  net,
  screen,
  shell,
  Tray,
  type MenuItemConstructorOptions,
  type MessageBoxOptions,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { buildSnapshot, dateKey, defaultConfig, nextMilestone, normalizeConfig, normalizePetScale } from '../shared/calc';
import { celebrateHoldMs, celebrateId } from '../shared/scenes';
import { normalizeLocale, t } from '../shared/i18n';
import { localReply } from '../shared/localChat';
import { fortuneFor } from '../shared/plays';
import type { AppConfig, PetState, Snapshot } from '../shared/types';
import { createTrayPng } from './icon';
import { askDeepseek, askPetLine, cancelDeepseek } from './chat';
import { chatStore } from './chats';
import { dayStore } from './days';
import { poemLog } from './poemLog';
import { rhythmStore } from './rhythm';
// 聊天请求走 Electron 的网络栈，避免主进程里的 fetch 一直不返回。

// 设计稿宽 380、高 760。实际窗口乘 petScale，脚底锚点不动。收起账单时上面留空，不缩小窗口。
const WIDTH = 380;
const DESIGN = { w: WIDTH, h: 760 };
const POPUP_DESIGN = {
  welcome: { w: 520, h: 560, minW: 480, minH: 480 },
  settings: { w: 520, h: 1200, minW: 480, minH: 640 },
  chat: { w: 980, h: 760, minW: 820, minH: 560 },
  scenes: { w: 1100, h: 820, minW: 860, minH: 560 },
} as const;
const CONFIG_FILE = 'config.json';
// 仓库里不放钥匙。没填时聊天仍可用本地短句；要接 DeepSeek，在设置里贴上自己的。
const BUILTIN_DEEPSEEK_KEY = '';

app.setName('上班鼓励器');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

let config: AppConfig = defaultConfig();
let petWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let settingsKind: 'welcome' | 'settings' = 'settings';
let chatWindow: BrowserWindow | null = null;
let scenesWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let panelOpen = false;
let quitting = false;
// 跨过一件物价后庆祝 8 秒。earned 记上一帧金额，用来判断是新跨过还是刚打开应用。
const milestone: { earned: number | null; until: number; text: string } = { earned: null, until: 0, text: '' };
let seenPhase = '';
let days: ReturnType<typeof dayStore> | null = null;

function configPath() {
  return path.join(app.getPath('userData'), CONFIG_FILE);
}

function applyBuiltinKey() {
  if (!config.deepseekApiKey.trim()) config.deepseekApiKey = BUILTIN_DEEPSEEK_KEY;
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(configPath(), 'utf8');
    config = normalizeConfig(JSON.parse(raw));
  } catch {
    config = defaultConfig(systemLocale());
  }
  applyBuiltinKey();
}

function systemLocale() {
  try {
    return normalizeLocale(app.getLocale());
  } catch {
    return 'zh-CN' as const;
  }
}

function tr(key: string, vars?: Record<string, string | number>) {
  return t(config.locale, key, vars);
}

function persistConfig() {
  const file = configPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(config, null, 2));
  fs.renameSync(temp, file);
}

// HAPPY_WORK_NOW 只给截图用，让界面停在某个时刻。正式运行始终用系统时间。
function nowDate() {
  if (!process.env.HAPPY_WORK_NOW) return new Date();
  const parsed = new Date(process.env.HAPPY_WORK_NOW);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function daysFile() {
  if (!days) days = dayStore(path.join(app.getPath('userData'), 'days.json'));
  return days;
}

let poems: ReturnType<typeof poemLog> | null = null;
function poemFile() {
  if (!poems) poems = poemLog(path.join(app.getPath('userData'), 'poems.json'));
  return poems;
}

let rhythm: ReturnType<typeof rhythmStore> | null = null;
function rhythmFile() {
  if (!rhythm) rhythm = rhythmStore(path.join(app.getPath('userData'), 'rhythm.json'));
  return rhythm;
}

function yesterdayKey(now: Date) {
  return dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
}

function hhmm(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function recordDay(now: Date, snap: Snapshot) {
  if (snap.phase === 'after' && snap.shiftOrigin) {
    const overwrite = seenPhase === 'working' || seenPhase === 'lunch';
    daysFile().remember(snap.shiftOrigin, overwrite ? hhmm(now) : snap.shiftEndClock, overwrite);
  }
  seenPhase = snap.phase;
}

function lastUserText(history: unknown) {
  if (!Array.isArray(history)) return '';
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const item = history[index] as { role?: string; content?: string };
    if (item?.role === 'user') return String(item.content || '').trim();
  }
  return '';
}

function present(now = nowDate()): PetState {
  const snap = buildSnapshot(now, config, {
    yesterdayWorked: daysFile().workedOn(yesterdayKey(now)),
    treatedYesterday: rhythmFile().treatedOn(yesterdayKey(now)),
  });
  recordDay(now, snap);
  const hit = nextMilestone(config.items, milestone.earned, snap.earned);
  if (hit?.name) {
    milestone.until = Date.now() + celebrateHoldMs();
    milestone.text = tr('milestone', { name: hit.name });
  }
  milestone.earned = snap.earned;
  const celebrating = Date.now() < milestone.until;
  return {
    ...snap,
    speech: celebrating ? milestone.text : snap.speech,
    expression: celebrating ? celebrateId() : snap.expression,
    milestone: celebrating,
    blur: config.blurMoney,
    panelOpen,
    petScale: config.petScale,
    devScenes: !!process.env.ELECTRON_RENDERER_URL && !process.env.HAPPY_WORK_CAPTURE,
  };
}

function broadcast() {
  const state = present();
  if (petWindow && !petWindow.isDestroyed()) petWindow.webContents.send('state', state);
  updateTray(state);
  return state;
}

function updateTray(state: PetState) {
  if (!tray) return;
  const showMoney = state.payReady && !config.blurMoney;
  const title = showMoney ? ` ${state.earnedShort}` : '';
  if (process.platform === 'darwin') tray.setTitle(title);
  tray.setToolTip(showMoney ? `${tr('appName')} ${state.earnedShort}` : tr('appName'));
}

function applyLoginItem() {
  app.setLoginItemSettings({
    openAtLogin: !!config.openAtLogin,
    openAsHidden: false,
    path: process.execPath,
    args: app.isPackaged ? [] : [app.getAppPath()],
  });
}

function applyAlwaysOnTop() {
  if (!petWindow || petWindow.isDestroyed()) return;
  if (config.alwaysOnTop) petWindow.setAlwaysOnTop(true, 'floating');
  else petWindow.setAlwaysOnTop(false);
}

function currentAnchor() {
  if (!petWindow || petWindow.isDestroyed()) return config.anchor || defaultAnchor();
  const bounds = petWindow.getBounds();
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height };
}

function defaultAnchor() {
  const area = screen.getPrimaryDisplay().workArea;
  return { x: area.x + area.width - 150, y: area.y + area.height - 16 };
}

function petBox() {
  const scale = config.petScale;
  return {
    w: Math.round(DESIGN.w * scale),
    h: Math.round(DESIGN.h * scale),
  };
}

function placePet(anchor = currentAnchor()) {
  if (!petWindow || petWindow.isDestroyed()) return;
  const size = petBox();
  const area = screen.getDisplayNearestPoint({ x: Math.round(anchor.x), y: Math.round(anchor.y) }).workArea;
  const width = size.w;
  const height = Math.min(size.h, area.height - 16);
  let x = Math.round(anchor.x - width / 2);
  let y = Math.round(anchor.y - height);
  x = Math.min(Math.max(x, area.x), area.x + area.width - width);
  y = Math.min(Math.max(y, area.y), area.y + area.height - height);
  petWindow.setBounds({ x, y, width, height });
}

function rememberAnchor() {
  config.anchor = currentAnchor();
  persistConfig();
}

function preloadFile() {
  return path.join(import.meta.dirname, '../preload/index.js');
}

function loadPage(win: BrowserWindow, query: Record<string, string>) {
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (devUrl) {
    const target = new URL(devUrl);
    for (const [key, value] of Object.entries(query)) target.searchParams.set(key, value);
    win.loadURL(target.toString());
    return;
  }
  win.loadFile(path.join(import.meta.dirname, '../renderer/index.html'), { query });
}

function createPetWindow() {
  panelOpen = false;
  const size = petBox();
  petWindow = new BrowserWindow({
    width: size.w,
    height: size.h,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: false,
    show: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    acceptFirstMouse: true,
    webPreferences: {
      preload: preloadFile(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  petWindow.setAlwaysOnTop(true, 'floating');
  if (process.platform === 'darwin') petWindow.setWindowButtonVisibility(false);
  petWindow.webContents.setBackgroundThrottling(false);
  petWindow.setIgnoreMouseEvents(true, { forward: true });

  petWindow.once('ready-to-show', () => {
    placePet(config.anchor || defaultAnchor());
    applyAlwaysOnTop();
    if (!process.env.HAPPY_WORK_CAPTURE) petWindow?.showInactive();
  });

  petWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    petWindow?.hide();
  });

  petWindow.webContents.on('did-finish-load', () => {
    broadcast();
  });

  if (process.env.HAPPY_WORK_CAPTURE) queueCapture();
  loadPage(petWindow, {
    view: 'pet',
    capture: process.env.HAPPY_WORK_CAPTURE ? '1' : '0',
  });
}

let mouseIgnored = true;

const popupTimers = new Map<number, ReturnType<typeof setTimeout>>();

function armPopup(win: BrowserWindow) {
  const id = win.id;
  const timer = setTimeout(() => {
    popupTimers.delete(id);
    if (!win.isDestroyed() && !win.isVisible()) {
      win.show();
      win.focus();
    }
  }, 1200);
  popupTimers.set(id, timer);
  win.on('closed', () => {
    const pending = popupTimers.get(id);
    if (pending) clearTimeout(pending);
    popupTimers.delete(id);
  });
}

function revealPopup(win: BrowserWindow) {
  const pending = popupTimers.get(win.id);
  if (pending) clearTimeout(pending);
  popupTimers.delete(win.id);
  if (win.isDestroyed()) return;
  if (!win.isVisible()) win.show();
  win.focus();
}

type PopupKind = keyof typeof POPUP_DESIGN;

function workAreaFor(win?: BrowserWindow | null) {
  if (win && !win.isDestroyed()) return screen.getDisplayMatching(win.getBounds()).workArea;
  if (petWindow && !petWindow.isDestroyed()) return screen.getDisplayMatching(petWindow.getBounds()).workArea;
  return screen.getPrimaryDisplay().workArea;
}

function popupBox(kind: PopupKind, area = workAreaFor()) {
  const design = POPUP_DESIGN[kind];
  const screenFit = Math.min(1, (area.width - 48) / design.w, (area.height - 32) / design.h);
  // 设置页不跟着桌宠缩小，否则英文和日文会把按钮挤成两行。
  const fit = kind === 'welcome' || kind === 'settings' ? screenFit : Math.min(config.petScale, screenFit);
  const zoom = Math.max(0.5, fit);
  const width = Math.min(area.width - 24, Math.round(design.w * zoom));
  const height = Math.min(area.height - 24, Math.round(design.h * zoom));
  return {
    zoom,
    width,
    height,
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    minW: Math.min(width, Math.max(240, Math.round(design.minW * zoom))),
    minH: Math.min(height, Math.max(280, Math.round(design.minH * zoom))),
  };
}

function placePopup(win: BrowserWindow, kind: PopupKind) {
  const area = workAreaFor(win);
  const box = popupBox(kind, area);
  const bounds = win.getBounds();
  const width = box.width;
  const height = box.height;
  let x = kind === 'welcome' || bounds.width < 80 ? box.x : bounds.x;
  let y = kind === 'welcome' || bounds.height < 80 ? box.y : bounds.y;
  if (x + width > area.x + area.width) x = area.x + area.width - width;
  if (y + height > area.y + area.height) y = area.y + area.height - height;
  x = Math.max(area.x, x);
  y = Math.max(area.y, y);
  win.setMinimumSize(Math.min(box.minW, width), Math.min(box.minH, height));
  win.setBounds({ x, y, width, height });
  win.webContents.setZoomFactor(box.zoom);
}

function rescalePopups() {
  const pairs: Array<[BrowserWindow | null, PopupKind]> = [
    [settingsWindow, settingsKind],
    [chatWindow, 'chat'],
    [scenesWindow, 'scenes'],
  ];
  for (const [win, kind] of pairs) {
    if (!win || win.isDestroyed()) continue;
    const area = workAreaFor(win);
    const box = popupBox(kind, area);
    const prev = win.webContents.getZoomFactor() || box.zoom;
    const bounds = win.getBounds();
    const width = Math.min(area.width - 24, Math.max(box.minW, Math.round((bounds.width / prev) * box.zoom)));
    const height = Math.min(area.height - 24, Math.max(box.minH, Math.round((bounds.height / prev) * box.zoom)));
    let x = bounds.x + Math.round((bounds.width - width) / 2);
    let y = bounds.y + Math.round((bounds.height - height) / 2);
    x = Math.min(Math.max(x, area.x), area.x + area.width - width);
    y = Math.min(Math.max(y, area.y), area.y + area.height - height);
    win.setMinimumSize(Math.min(box.minW, width), Math.min(box.minH, height));
    win.webContents.setZoomFactor(box.zoom);
    win.setBounds({ x, y, width, height });
  }
}

function createSettingsWindow(mode: 'settings' | 'welcome' = 'settings') {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    if (mode === 'settings') {
      settingsKind = 'settings';
      placePopup(settingsWindow, 'settings');
      loadPage(settingsWindow, { view: 'settings' });
    }
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  settingsKind = mode;
  const box = popupBox(mode);
  settingsWindow = new BrowserWindow({
    width: box.width,
    height: box.height,
    x: box.x,
    y: box.y,
    minWidth: box.minW,
    minHeight: box.minH,
    title: tr('settingsTitle'),
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#FFF6E8',
    webPreferences: {
      preload: preloadFile(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  settingsWindow.webContents.setZoomFactor(box.zoom);
  settingsWindow.setAlwaysOnTop(true, 'floating');
  armPopup(settingsWindow);
  settingsWindow.on('closed', () => {
    if (!config.welcomed) {
      config.welcomed = true;
      persistConfig();
    }
    settingsWindow = null;
    settingsKind = 'settings';
  });
  loadPage(settingsWindow, { view: mode === 'welcome' ? 'welcome' : 'settings' });
}

function createChatWindow() {
  if (chatWindow && !chatWindow.isDestroyed()) {
    chatWindow.show();
    chatWindow.focus();
    return;
  }
  const box = popupBox('chat');
  chatWindow = new BrowserWindow({
    width: box.width,
    height: box.height,
    x: box.x,
    y: box.y,
    minWidth: box.minW,
    minHeight: box.minH,
    title: tr('chatTitle'),
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#FFF6E8',
    webPreferences: {
      preload: preloadFile(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  chatWindow.webContents.setZoomFactor(box.zoom);
  chatWindow.setAlwaysOnTop(true, 'floating');
  armPopup(chatWindow);
  chatWindow.on('closed', () => {
    chatWindow = null;
  });
  loadPage(chatWindow, { view: 'chat' });
}

// 只有本地开发、并且从右键菜单点开才出现。窗口不置顶，用来对照每一种状态。
function createScenesWindow() {
  if (!process.env.ELECTRON_RENDERER_URL || process.env.HAPPY_WORK_CAPTURE) return;
  if (scenesWindow && !scenesWindow.isDestroyed()) {
    scenesWindow.show();
    return;
  }
  const box = popupBox('scenes', screen.getPrimaryDisplay().workArea);
  scenesWindow = new BrowserWindow({
    width: box.width,
    height: box.height,
    x: box.x,
    y: box.y,
    minWidth: box.minW,
    minHeight: box.minH,
    title: '场景一览',
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#E7EEF3',
    webPreferences: {
      preload: preloadFile(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  scenesWindow.webContents.setZoomFactor(box.zoom);
  armPopup(scenesWindow);
  scenesWindow.on('closed', () => {
    scenesWindow = null;
  });
  loadPage(scenesWindow, { view: 'scenes' });
}

function togglePanel() {
  panelOpen = !panelOpen;
  broadcast();
}

function showPet() {
  if (!petWindow || petWindow.isDestroyed()) return;
  if (!petWindow.isVisible()) {
    // macOS 上 showInactive 唤不回 hide 过的窗口。
    petWindow.show();
    applyAlwaysOnTop();
    petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
  petWindow.moveTop();
}

const RELEASES_URL = 'https://github.com/JeffyEvergarden/happy-work/releases';

function versionNewer(latest: string, current: string) {
  const parse = (value: string) => value.replace(/^v/, '').split('.').map((part) => Number(part) || 0);
  const next = parse(latest);
  const now = parse(current);
  for (let index = 0; index < 3; index += 1) {
    const left = next[index] || 0;
    const right = now[index] || 0;
    if (left !== right) return left > right;
  }
  return false;
}

async function checkUpdate() {
  const parent = petWindow && !petWindow.isDestroyed() ? petWindow : undefined;
  const show = (options: MessageBoxOptions) => (
    parent ? dialog.showMessageBox(parent, options) : dialog.showMessageBox(options)
  );
  try {
    const response = await net.fetch('https://api.github.com/repos/JeffyEvergarden/happy-work/releases/latest', {
      headers: {
        'User-Agent': 'happy-work',
        Accept: 'application/vnd.github+json',
      },
    });
    if (!response.ok) throw new Error(String(response.status));
    const body = await response.json() as { tag_name?: string; html_url?: string };
    const latest = String(body.tag_name || '').replace(/^v/, '');
    const current = app.getVersion();
    const newer = !!latest && versionNewer(latest, current);
    const url = typeof body.html_url === 'string' && body.html_url.startsWith('https://github.com/')
      ? body.html_url
      : RELEASES_URL;
    const result = await show({
      type: 'info',
      message: newer ? tr('updateTitleNew') : tr('updateTitleSame'),
      detail: newer ? tr('updateReady', { current, latest }) : tr('updateCurrent', { current }),
      buttons: newer ? [tr('updateOpen'), tr('updateLater')] : [tr('updateOk')],
      defaultId: 0,
      cancelId: newer ? 1 : 0,
    });
    if (newer && result.response === 0) await shell.openExternal(url);
  } catch {
    await show({
      type: 'info',
      message: tr('updateOffline'),
      buttons: [tr('updateOk')],
    });
  }
}

function popupMenu() {
  const state = present();
  const template: MenuItemConstructorOptions[] = [
    {
      label: panelOpen ? tr('closeBill') : tr('openBill'),
      click: () => {
        showPet();
        if (!panelOpen) togglePanel();
        else {
          panelOpen = false;
          broadcast();
        }
      },
    },
    { label: tr('settings'), click: () => createSettingsWindow() },
    { label: tr('chat'), click: () => createChatWindow() },
    {
      label: tr('blurMoney'),
      type: 'checkbox',
      checked: config.blurMoney,
      click: (item) => {
        config.blurMoney = item.checked;
        persistConfig();
        broadcast();
      },
    },
    {
      label: state.quiet ? tr('quietOff') : tr('quietOn'),
      click: () => toggleQuiet(),
    },
    {
      label: state.showDayOffButton ? state.dayOffLabel : tr('notWorkdayMenu'),
      enabled: state.showDayOffButton,
      click: () => toggleToday(),
    },
    { type: 'separator' },
    { label: tr('checkUpdate'), click: () => { void checkUpdate(); } },
    {
      label: petWindow?.isVisible() ? tr('hidePet') : tr('showPet'),
      click: () => {
        if (!petWindow) return;
        if (petWindow.isVisible()) petWindow.hide();
        else showPet();
      },
    },
    { label: tr('quit'), click: () => app.quit() },
  ];
  const menu = Menu.buildFromTemplate(template);
  if (tray && !tray.isDestroyed()) tray.popUpContextMenu(menu);
  else menu.popup();
}

function toggleQuiet() {
  const key = dateKey(nowDate());
  config.quietDate = config.quietDate === key ? '' : key;
  persistConfig();
  broadcast();
}

function toggleToday() {
  const key = dateKey(nowDate());
  const dates = new Set(config.dayOffDates);
  if (dates.has(key)) dates.delete(key);
  else dates.add(key);
  config.dayOffDates = [...dates];
  persistConfig();
  broadcast();
}

function createTray() {
  let image = nativeImage.createFromBuffer(createTrayPng(44), { scaleFactor: 2 });
  if (!image || image.isEmpty()) image = nativeImage.createFromBuffer(createTrayPng(22));
  tray = new Tray(image);
  tray.setToolTip(tr('appName'));
  tray.on('click', () => {
    showPet();
  });
  tray.on('right-click', popupMenu);
}

function scheduleTicks() {
  // 0.2 秒刷新一次，四位小数才会跟着往上爬。
  const tick = () => {
    broadcast();
    setTimeout(tick, 200);
  };
  tick();
}

function setupMenu() {
  const template: MenuItemConstructorOptions[] = [
    {
      label: tr('appName'),
      submenu: [
        {
          label: tr('about'),
          click: () => {
            app.setAboutPanelOptions({
              applicationName: tr('appName'),
              applicationVersion: app.getVersion(),
              copyright: tr('aboutCopyright'),
            });
            app.showAboutPanel();
          },
        },
        { type: 'separator' },
        { label: tr('checkUpdate'), click: () => { void checkUpdate(); } },
        { role: 'quit', label: tr('quit') },
      ],
    },
    {
      label: tr('edit'),
      submenu: [
        { role: 'undo', label: tr('undo') },
        { role: 'redo', label: tr('redo') },
        { type: 'separator' },
        { role: 'cut', label: tr('cut') },
        { role: 'copy', label: tr('copy') },
        { role: 'paste', label: tr('paste') },
        { role: 'selectAll', label: tr('selectAll') },
      ],
    },
    {
      label: tr('window'),
      submenu: [
        { label: tr('settings'), accelerator: 'CommandOrControl+,', click: () => createSettingsWindow() },
        { label: tr('openBill'), click: () => { showPet(); if (!panelOpen) togglePanel(); } },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function chats() {
  return chatStore(path.join(app.getPath('userData'), 'chats.json'));
}

function registerIpc() {
  ipcMain.handle('get-config', () => config);
  ipcMain.handle('get-defaults', () => ({
    ...defaultConfig(config.locale),
    welcomed: true,
    anchor: config.anchor,
    deepseekApiKey: config.deepseekApiKey,
  }));
  ipcMain.handle('save-config', (_event, partial: Partial<AppConfig>) => {
    config = normalizeConfig({
      ...config,
      ...partial,
      dayOffDates: config.dayOffDates,
      anchor: config.anchor,
      quietDate: config.quietDate,
      welcomed: true,
    });
    applyBuiltinKey();
    persistConfig();
    applyLoginItem();
    applyAlwaysOnTop();
    setupMenu();
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.setTitle(tr('settingsTitle'));
    if (chatWindow && !chatWindow.isDestroyed()) chatWindow.setTitle(tr('chatTitle'));
    broadcast();
    return { ok: true, summary: present().paySummary };
  });
  ipcMain.handle('preview', (_event, partial: Partial<AppConfig>) => {
    const draft = normalizeConfig({
      ...config,
      ...partial,
      dayOffDates: config.dayOffDates,
      anchor: config.anchor,
    });
    return { text: buildSnapshot(nowDate(), draft).paySummary };
  });
  ipcMain.on('toggle-panel', () => {
    showPet();
    togglePanel();
  });
  ipcMain.on('toggle-blur', () => {
    config.blurMoney = !config.blurMoney;
    persistConfig();
    broadcast();
  });
  ipcMain.on('toggle-today', toggleToday);
  ipcMain.on('toggle-quiet', toggleQuiet);
  ipcMain.on('move-by', (_event, dx: number, dy: number) => {
    if (!petWindow || petWindow.isDestroyed()) return;
    const [x, y] = petWindow.getPosition();
    petWindow.setPosition(Math.round(x + dx), Math.round(y + dy));
  });
  ipcMain.on('save-anchor', () => {
    clampPet();
    rememberAnchor();
  });
  ipcMain.on('set-pet-scale', (_event, scale: number) => {
    config.petScale = normalizePetScale(scale);
    placePet();
  });
  ipcMain.on('save-pet-scale', () => {
    persistConfig();
    rescalePopups();
    broadcast();
  });
  ipcMain.on('ignore-mouse', (_event, ignore: boolean) => {
    if (!petWindow || petWindow.isDestroyed() || ignore === mouseIgnored) return;
    mouseIgnored = ignore;
    if (ignore) petWindow.setIgnoreMouseEvents(true, { forward: true });
    else petWindow.setIgnoreMouseEvents(false);
  });
  ipcMain.on('popup-painted', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) revealPopup(win);
  });
  ipcMain.on('show-menu', popupMenu);
  ipcMain.on('hide-pet', () => {
    if (petWindow && !petWindow.isDestroyed()) petWindow.hide();
  });
  ipcMain.on('quit-app', () => app.quit());
  ipcMain.on('open-settings', () => createSettingsWindow());
  ipcMain.on('open-chat', () => createChatWindow());
  ipcMain.on('open-scenes', () => createScenesWindow());
  ipcMain.handle('load-chat', () => chats().load(config.locale));
  ipcMain.handle('new-chat', () => chats().start(config.locale));
  ipcMain.handle('select-chat', (_event, id: unknown) => chats().select(String(id || ''), config.locale));
  ipcMain.handle('send-chat', async (event, threadId: unknown, history: unknown) => {
    const id = String(threadId || '');
    if (!chats().saveTurns(id, history, config.locale)) return { ok: false as const, error: 'chatFailed' };
    if (!config.deepseekApiKey.trim()) {
      const reply = localReply(config.locale, lastUserText(history));
      chats().addTurn(id, { role: 'assistant', content: reply.text, face: reply.face, at: Date.now() }, config.locale);
      return { ok: true as const, text: reply.text, face: reply.face };
    }
    const result = await askDeepseek(config.deepseekApiKey, config.locale, history, 'reply', (raw) => {
      if (!event.sender.isDestroyed()) event.sender.send('chat-delta', raw);
    });
    if (result.ok) {
      chats().addTurn(id, { role: 'assistant', content: result.text, face: result.face, at: Date.now() }, config.locale);
    }
    return result;
  });
  ipcMain.handle('greet-chat', async (event, threadId: unknown) => {
    const id = String(threadId || '');
    const store = chats();
    const history = store.turnsOf(id, config.locale);
    if (!history) return { ok: false as const, error: 'chatFailed' };
    if (!config.deepseekApiKey.trim()) {
      const text = tr('chatHello');
      store.addTurn(id, { role: 'assistant', content: text, face: 'hello', at: Date.now() }, config.locale);
      return { ok: true as const, text, face: 'hello' };
    }
    const result = await askDeepseek(config.deepseekApiKey, config.locale, history, 'greet', (raw) => {
      if (!event.sender.isDestroyed()) event.sender.send('chat-delta', raw);
    });
    if (!result.ok) {
      const text = tr('chatHello');
      store.addTurn(id, { role: 'assistant', content: text, face: 'hello', at: Date.now() }, config.locale);
      return { ok: true as const, text, face: 'hello', warning: result.error };
    }
    store.addTurn(id, { role: 'assistant', content: result.text, face: result.face, at: Date.now() }, config.locale);
    return result;
  });
  ipcMain.handle('delete-chat', (_event, id: unknown) => chats().remove(String(id || ''), config.locale));
  ipcMain.handle('rename-chat', (_event, id: unknown, title: unknown) => chats().rename(String(id || ''), title, config.locale));
  ipcMain.on('cancel-chat', () => cancelDeepseek());
  ipcMain.handle('pet-line', (_event, kind: unknown) => {
    const mode = kind === 'poem' ? 'poem' : 'cheer';
    const saved = rhythmFile();
    return askPetLine(config.deepseekApiKey, config.locale, mode, nowDate(), poemFile(), {
      recent: () => saved.recentCheers(),
      remember: (text, angle) => saved.rememberCheer(text, angle),
    });
  });
  ipcMain.handle('draw-fortune', async () => {
    const date = dateKey(nowDate());
    const saved = rhythmFile().fortuneOn(date);
    if (saved) return { again: true as const, face: saved.face, text: saved.text };
    const slip = fortuneFor(date);
    let face = slip.image;
    let text = tr(slip.line);
    if (config.deepseekApiKey.trim()) {
      const drawn = await askPetLine(config.deepseekApiKey, config.locale, 'fortune', nowDate());
      if (drawn.ok) {
        text = drawn.text;
        face = drawn.face;
      }
    }
    rhythmFile().rememberFortune({ date, face, text });
    return { again: false as const, face, text };
  });
  ipcMain.handle('rhythm', () => {
    const saved = rhythmFile().snapshot();
    return {
      waterDue: saved.waterDue,
      bathroomDue: saved.bathroomDue,
      pausedAt: saved.pausedAt,
      praiseMorning: saved.praiseMorning,
      praiseAfternoon: saved.praiseAfternoon,
    };
  });
  ipcMain.on('rhythm-pause', (_event, at: unknown) => {
    rhythmFile().setPaused(Number(at) || 0);
  });
  ipcMain.on('rhythm-due', (_event, kind: unknown, at: unknown) => {
    if (kind !== 'water' && kind !== 'bathroom') return;
    rhythmFile().setDue(kind, Number(at) || 0);
  });
  ipcMain.on('rhythm-praise', (_event, slot: unknown, date: unknown) => {
    if (slot !== 'morning' && slot !== 'afternoon') return;
    rhythmFile().markPraise(slot, String(date || ''));
  });
  ipcMain.on('rhythm-treat', (_event, date: unknown) => {
    rhythmFile().markTreat(String(date || ''));
  });
  ipcMain.on('check-update', () => { void checkUpdate(); });
  ipcMain.on('close-settings', () => {
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.close();
  });
  ipcMain.on('expand-settings', () => {
    if (!settingsWindow || settingsWindow.isDestroyed()) return;
    settingsKind = 'settings';
    placePopup(settingsWindow, 'settings');
  });
}

function clampPet() {
  if (!petWindow || petWindow.isDestroyed()) return;
  const bounds = petWindow.getBounds();
  const area = screen.getDisplayNearestPoint({
    x: bounds.x + bounds.width / 2,
    y: bounds.y + Math.max(0, bounds.height - 20),
  }).workArea;
  const minVisible = 96;
  const x = Math.min(Math.max(bounds.x, area.x - bounds.width + minVisible), area.x + area.width - minVisible);
  const y = Math.min(Math.max(bounds.y, area.y), area.y + area.height - minVisible);
  if (x !== bounds.x || y !== bounds.y) petWindow.setPosition(x, y);
}

function queueCapture() {
  const dir = process.env.HAPPY_WORK_CAPTURE;
  const win = petWindow;
  if (!dir || !win) return;
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  win.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      fs.mkdirSync(dir, { recursive: true });
      win.showInactive();
      await wait(300);
      fs.writeFileSync(path.join(dir, 'pet.png'), (await win.capturePage()).toPNG());
      panelOpen = true;
      placePet();
      broadcast();
      await wait(600);
      fs.writeFileSync(path.join(dir, 'card.png'), (await win.capturePage()).toPNG());
      createSettingsWindow();
      await wait(1000);
      if (settingsWindow && !settingsWindow.isDestroyed()) {
        fs.writeFileSync(path.join(dir, 'settings.png'), (await settingsWindow.capturePage()).toPNG());
      }
      app.exit(0);
    }, 600);
  });
}

if (gotLock) {
  app.on('second-instance', () => {
    showPet();
    createSettingsWindow();
  });

  app.on('before-quit', () => {
    quitting = true;
    if (petWindow && !petWindow.isDestroyed()) rememberAnchor();
  });

  app.on('activate', () => showPet());
  app.on('window-all-closed', () => {});

  app.whenReady().then(() => {
    loadConfig();
    if (process.platform === 'darwin') {
      const dockIcon = nativeImage.createFromBuffer(createTrayPng(128));
      if (dockIcon && !dockIcon.isEmpty()) app.dock.setIcon(dockIcon);
    }
    if (process.platform === 'win32') app.setAppUserModelId('com.happywork.deskpet');
    setupMenu();
    registerIpc();
    createTray();
    createPetWindow();
    scheduleTicks();
    if (config.openAtLogin) applyLoginItem();
    if (!config.welcomed && !process.env.HAPPY_WORK_CAPTURE) createSettingsWindow('welcome');
  });
}
