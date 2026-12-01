// Electron 主进程。桌宠是透明无边框窗口，空白处要点穿到桌面。
// 展开账单时窗口变高，但脚底锚点不动，角色不会跳位置。
// 点窗口关闭只是藏起来。退出可以从程序坞、任务栏或菜单栏图标的菜单里选。

import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  Tray,
  type MenuItemConstructorOptions,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { buildSnapshot, dateKey, defaultConfig, nextMilestone, normalizeConfig } from '../shared/calc';
import { celebrateHoldMs, celebrateId } from '../shared/scenes';
import { normalizeLocale, t } from '../shared/i18n';
import type { AppConfig, PetState } from '../shared/types';
import { createTrayPng } from './icon';

// 宽始终 380，打开账单只往上长，角色脚底不动。高度按气泡/账单加角色槽算死，避免跟着文案伸缩。
const WIDTH = 380;
const COLLAPSED = { w: WIDTH, h: 404 };
const EXPANDED = { w: WIDTH, h: 760 };
const CONFIG_FILE = 'config.json';

app.setName('上班鼓励器');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

let config: AppConfig = defaultConfig();
let petWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let scenesWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let panelOpen = false;
let quitting = false;
// 跨过一件物价后庆祝 8 秒。earned 记上一帧金额，用来判断是新跨过还是刚打开应用。
const milestone: { earned: number | null; until: number; text: string } = { earned: null, until: 0, text: '' };

function configPath() {
  return path.join(app.getPath('userData'), CONFIG_FILE);
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(configPath(), 'utf8');
    config = normalizeConfig(JSON.parse(raw));
  } catch {
    config = defaultConfig(systemLocale());
  }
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

function present(now = nowDate()): PetState {
  const snap = buildSnapshot(now, config);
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
  const title = config.blurMoney ? '' : ` ${state.earnedShort}`;
  if (process.platform === 'darwin') tray.setTitle(title);
  tray.setToolTip(config.blurMoney ? tr('appName') : `${tr('appName')} ${state.earnedShort}`);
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

function placePet(open: boolean, anchor = currentAnchor()) {
  if (!petWindow || petWindow.isDestroyed()) return;
  const size = open ? EXPANDED : COLLAPSED;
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
  petWindow = new BrowserWindow({
    width: COLLAPSED.w,
    height: COLLAPSED.h,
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
    placePet(false, config.anchor || defaultAnchor());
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

function createSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  const area = petWindow && !petWindow.isDestroyed()
    ? screen.getDisplayMatching(petWindow.getBounds()).workArea
    : screen.getPrimaryDisplay().workArea;
  const width = 460;
  const height = Math.min(780, area.height - 32);
  settingsWindow = new BrowserWindow({
    width,
    height,
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    minWidth: 400,
    minHeight: 560,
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
  settingsWindow.setAlwaysOnTop(true, 'floating');
  settingsWindow.once('ready-to-show', () => {
    settingsWindow?.show();
    settingsWindow?.focus();
  });
  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
  loadPage(settingsWindow, { view: 'settings' });
}

// 只有本地开发才开。窗口不置顶，桌宠浮在它前面，用来对照每一种状态。
function createScenesWindow() {
  if (!process.env.ELECTRON_RENDERER_URL || process.env.HAPPY_WORK_CAPTURE) return;
  if (scenesWindow && !scenesWindow.isDestroyed()) {
    scenesWindow.show();
    return;
  }
  const area = screen.getPrimaryDisplay().workArea;
  const width = Math.min(1100, area.width - 48);
  const height = Math.min(820, area.height - 48);
  scenesWindow = new BrowserWindow({
    width,
    height,
    x: area.x + 24,
    y: area.y + 24,
    minWidth: 640,
    minHeight: 480,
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
  scenesWindow.once('ready-to-show', () => {
    scenesWindow?.show();
  });
  scenesWindow.on('closed', () => {
    scenesWindow = null;
  });
  loadPage(scenesWindow, { view: 'scenes' });
}

function togglePanel() {
  panelOpen = !panelOpen;
  placePet(panelOpen);
  broadcast();
}

function showPet() {
  if (!petWindow || petWindow.isDestroyed()) return;
  petWindow.showInactive();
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
          placePet(false);
          broadcast();
        }
      },
    },
    { label: tr('settings'), click: () => createSettingsWindow() },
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
      label: state.showDayOffButton ? state.dayOffLabel : tr('notWorkdayMenu'),
      enabled: state.showDayOffButton,
      click: () => toggleToday(),
    },
    { type: 'separator' },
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
  Menu.buildFromTemplate(template).popup(petWindow && !petWindow.isDestroyed() ? { window: petWindow } : undefined);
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
    togglePanel();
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

function registerIpc() {
  ipcMain.handle('get-config', () => config);
  ipcMain.handle('get-defaults', () => ({ ...defaultConfig(config.locale), welcomed: true, anchor: config.anchor }));
  ipcMain.handle('save-config', (_event, partial: Partial<AppConfig>) => {
    config = normalizeConfig({
      ...config,
      ...partial,
      dayOffDates: config.dayOffDates,
      anchor: config.anchor,
      welcomed: true,
    });
    persistConfig();
    applyLoginItem();
    applyAlwaysOnTop();
    setupMenu();
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.setTitle(tr('settingsTitle'));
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
  ipcMain.on('move-by', (_event, dx: number, dy: number) => {
    if (!petWindow || petWindow.isDestroyed()) return;
    const [x, y] = petWindow.getPosition();
    petWindow.setPosition(Math.round(x + dx), Math.round(y + dy));
  });
  ipcMain.on('save-anchor', () => {
    clampPet();
    rememberAnchor();
  });
  ipcMain.on('ignore-mouse', (_event, ignore: boolean) => {
    if (!petWindow || petWindow.isDestroyed()) return;
    if (ignore) petWindow.setIgnoreMouseEvents(true, { forward: true });
    else petWindow.setIgnoreMouseEvents(false);
  });
  ipcMain.on('show-menu', popupMenu);
  ipcMain.on('hide-pet', () => {
    if (petWindow && !petWindow.isDestroyed()) petWindow.hide();
  });
  ipcMain.on('quit-app', () => app.quit());
  ipcMain.on('open-settings', () => createSettingsWindow());
  ipcMain.on('close-settings', () => {
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.close();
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
      placePet(true);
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
    createScenesWindow();
    scheduleTicks();
    if (config.openAtLogin) applyLoginItem();
    if (!config.welcomed && !process.env.HAPPY_WORK_CAPTURE) {
      config.welcomed = true;
      persistConfig();
      createSettingsWindow();
    }
  });
}
