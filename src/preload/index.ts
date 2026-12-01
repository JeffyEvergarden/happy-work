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
  moveBy: (dx, dy) => ipcRenderer.send('move-by', dx, dy),
  saveAnchor: () => ipcRenderer.send('save-anchor'),
  setIgnoreMouse: (ignore) => ipcRenderer.send('ignore-mouse', ignore),
  showMenu: () => ipcRenderer.send('show-menu'),
  hidePet: () => ipcRenderer.send('hide-pet'),
  quit: () => ipcRenderer.send('quit-app'),
  openSettings: () => ipcRenderer.send('open-settings'),
  closeSettings: () => ipcRenderer.send('close-settings'),
};

contextBridge.exposeInMainWorld('api', api);
