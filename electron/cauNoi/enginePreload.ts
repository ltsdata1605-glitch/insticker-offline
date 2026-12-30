// Preload của cửa sổ ẩn Cầu nối in. Chỉ mở đúng vài lệnh phần này cần, không có API nào của giao diện chính.
import { contextBridge, ipcRenderer } from 'electron';
import type { CauNoiCommand, CauNoiEngineApi } from '../contract';

const api: CauNoiEngineApi = {
  info: () => ipcRenderer.invoke('caunoi-engine:info'),
  listPrinters: () => ipcRenderer.invoke('caunoi-engine:printers'),
  print: (request) => ipcRenderer.invoke('caunoi-engine:print', request),
  postState: (state) => ipcRenderer.send('caunoi-engine:state', state),
  onCommand: (listener) => {
    ipcRenderer.on('caunoi-engine:command', (_event, command: CauNoiCommand) => listener(command));
  },
  onResume: (listener) => {
    ipcRenderer.on('caunoi-engine:resume', () => listener());
  },
};

contextBridge.exposeInMainWorld('cauNoiEngine', api);
