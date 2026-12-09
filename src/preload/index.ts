// 渲染进程没有 Node 权限。这里只把桌宠需要的 IPC 暴露成 window.api。

import { contextBridge, ipcRenderer } from 'electron';
import type { AppConfig, DesktopApi, PetState } from '../shared/types';

const api: DesktopApi = {
  onState: (callback) => {
    const listener = (_event: unknown, state: PetState) => callback(state);
    ipcRenderer.on('state', listener);
    return () => ipcRenderer.removeListener('state', listener);
  },
  getConfig: () => ipcRenderer.invoke('get-config'),
  getDefaults: () => ipcRenderer.invoke('get-defaults'),
  saveConfig: (config: Partial<AppConfig>) => ipcRenderer.invoke('save-config', config),
  preview: (config: Partial<AppConfig>) => ipcRenderer.invoke('preview', config),
  togglePanel: () => ipcRenderer.send('toggle-panel'),
  toggleBlur: () => ipcRenderer.send('toggle-blur'),
  toggleToday: () => ipcRenderer.send('toggle-today'),
  toggleQuiet: () => ipcRenderer.send('toggle-quiet'),
  moveBy: (dx, dy) => ipcRenderer.send('move-by', dx, dy),
  saveAnchor: () => ipcRenderer.send('save-anchor'),
  setPetScale: (scale) => ipcRenderer.send('set-pet-scale', scale),
  savePetScale: () => ipcRenderer.send('save-pet-scale'),
  setIgnoreMouse: (ignore) => ipcRenderer.send('ignore-mouse', ignore),
  showMenu: () => ipcRenderer.send('show-menu'),
  hidePet: () => ipcRenderer.send('hide-pet'),
  quit: () => ipcRenderer.send('quit-app'),
  openSettings: () => ipcRenderer.send('open-settings'),
  closeSettings: () => ipcRenderer.send('close-settings'),
  expandSettings: () => ipcRenderer.send('expand-settings'),
  openChat: () => ipcRenderer.send('open-chat'),
  openScenes: () => ipcRenderer.send('open-scenes'),
  popupPainted: () => ipcRenderer.send('popup-painted'),
  loadChat: () => ipcRenderer.invoke('load-chat'),
  newChat: () => ipcRenderer.invoke('new-chat'),
  selectChat: (id: string) => ipcRenderer.invoke('select-chat', id),
  sendChat: (threadId, messages) => ipcRenderer.invoke('send-chat', threadId, messages.map((turn) => ({
    role: turn.role,
    content: turn.content,
    ...(turn.face ? { face: turn.face } : {}),
    ...(turn.at ? { at: turn.at } : {}),
  }))),
  greetChat: (threadId: string) => ipcRenderer.invoke('greet-chat', threadId),
  deleteChat: (id: string) => ipcRenderer.invoke('delete-chat', id),
  renameChat: (id: string, title: string) => ipcRenderer.invoke('rename-chat', id, title),
  cancelChat: () => ipcRenderer.send('cancel-chat'),
  petLine: (kind) => ipcRenderer.invoke('pet-line', kind),
  drawFortune: () => ipcRenderer.invoke('draw-fortune'),
  rhythm: () => ipcRenderer.invoke('rhythm'),
  noteDue: (kind, at) => ipcRenderer.send('rhythm-due', kind, at),
  notePause: (at) => ipcRenderer.send('rhythm-pause', at),
  markPraise: (slot, date) => ipcRenderer.send('rhythm-praise', slot, date),
  markTreat: (date) => ipcRenderer.send('rhythm-treat', date),
  checkUpdate: () => ipcRenderer.send('check-update'),
  onChatDelta: (callback) => {
    const listener = (_event: unknown, raw: string) => callback(raw);
    ipcRenderer.on('chat-delta', listener);
    return () => ipcRenderer.removeListener('chat-delta', listener);
  },
};

contextBridge.exposeInMainWorld('api', api);
