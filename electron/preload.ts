import { contextBridge, ipcRenderer } from 'electron';
import type { CauNoiView, DesktopApi, DownloadDone, ReminderAction, ReminderPopupData, TramInState, UpdateState } from './contract';

const api: DesktopApi = {
  print: {
    createJob: (request) => ipcRenderer.invoke('print:create', request),
    listPrinters: () => ipcRenderer.invoke('print:list-printers'),
    send: (request) => ipcRenderer.invoke('print:send', request),
    savePdf: (request) => ipcRenderer.invoke('print:save-pdf', request),
    closeJob: (jobId) => ipcRenderer.invoke('print:close', jobId),
  },
  onDownloadDone: (listener) => {
    const handler = (_event: unknown, item: DownloadDone) => listener(item);
    ipcRenderer.on('download:done', handler);
    return () => ipcRenderer.removeListener('download:done', handler);
  },
  showInFolder: (filePath) => ipcRenderer.invoke('shell:show-in-folder', filePath),
  update: {
    getState: () => ipcRenderer.invoke('update:get-state'),
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    continueWithoutUpdate: () => ipcRenderer.invoke('update:continue'),
    setAutoDownload: (enabled) => ipcRenderer.invoke('update:set-auto-download', enabled),
    openDownloadPage: () => ipcRenderer.invoke('update:open-download-page'),
    onStateChange: (listener) => {
      const handler = (_event: unknown, state: UpdateState) => listener(state);
      ipcRenderer.on('update:state', handler);
      return () => ipcRenderer.removeListener('update:state', handler);
    },
  },
  tramIn: {
    getState: () => ipcRenderer.invoke('tram-in:get-state'),
    onState: (listener) => {
      const handler = (_event: unknown, state: TramInState) => listener(state);
      ipcRenderer.on('tram-in:state', handler);
      return () => ipcRenderer.removeListener('tram-in:state', handler);
    },
    onOpen: (listener) => {
      const handler = () => listener();
      ipcRenderer.on('tram-in:open', handler);
      return () => ipcRenderer.removeListener('tram-in:open', handler);
    },
    setEnabled: (enabled) => ipcRenderer.invoke('tram-in:set-enabled', enabled),
    setCode: (code) => ipcRenderer.invoke('tram-in:set-code', code),
    clearCode: () => ipcRenderer.invoke('tram-in:clear-code'),
    setSettings: (settings) => ipcRenderer.invoke('tram-in:set-settings', settings),
    refresh: () => ipcRenderer.invoke('tram-in:refresh'),
    print: (ids) => ipcRenderer.invoke('tram-in:print', ids),
    moveToTop: (id) => ipcRenderer.invoke('tram-in:move-to-top', id),
    remove: (ids) => ipcRenderer.invoke('tram-in:remove', ids),
    reprint: (id) => ipcRenderer.invoke('tram-in:reprint', id),
    clearDone: () => ipcRenderer.invoke('tram-in:clear-done'),
    preview: (id) => ipcRenderer.invoke('tram-in:preview', id),
    printTest: () => ipcRenderer.invoke('tram-in:print-test'),
    getQuality: () => ipcRenderer.invoke('tram-in:get-quality'),
    setQuality: (kind, optionId) => ipcRenderer.invoke('tram-in:set-quality', kind, optionId),
    openPrinterDialog: () => ipcRenderer.invoke('tram-in:open-printer-dialog'),
  },
  reminders: {
    showPopup: (data) => ipcRenderer.invoke('reminder:show', data),
    closePopup: (key) => ipcRenderer.invoke('reminder:close', key),
    getPopupData: () => ipcRenderer.invoke('reminder:popup-data'),
    onPopupItems: (listener) => {
      const handler = (_event: unknown, items: ReminderPopupData[]) => listener(items);
      ipcRenderer.on('reminder:popup-items', handler);
      return () => ipcRenderer.removeListener('reminder:popup-items', handler);
    },
    popupAction: (action) => ipcRenderer.invoke('reminder:popup-action', action),
    popupResize: (height) => ipcRenderer.invoke('reminder:popup-size', height),
    popupSound: (playing) => ipcRenderer.invoke('reminder:popup-sound', playing),
    onAction: (listener) => {
      const handler = (_event: unknown, action: ReminderAction) => listener(action);
      ipcRenderer.on('reminder:action', handler);
      return () => ipcRenderer.removeListener('reminder:action', handler);
    },
    onRecheck: (listener) => {
      const handler = () => listener();
      ipcRenderer.on('reminder:recheck', handler);
      return () => ipcRenderer.removeListener('reminder:recheck', handler);
    },
    getBackground: () => ipcRenderer.invoke('background:get'),
    setBackground: (settings) => ipcRenderer.invoke('background:set', settings),
    openLoginSettings: () => ipcRenderer.invoke('background:open-login-settings'),
    nhacViecPair: (code, deviceName) => ipcRenderer.invoke('nhacviec:pair', code, deviceName),
    nhacViecTasks: (token) => ipcRenderer.invoke('nhacviec:tasks', token),
    nhacViecDone: (token, body) => ipcRenderer.invoke('nhacviec:done', token, body),
    nhacViecFiles: (token, since) => ipcRenderer.invoke('nhacviec:files', token, since),
    nhacViecFile: (token, id) => ipcRenderer.invoke('nhacviec:file', token, id),
  },
  cauNoi: {
    getState: () => ipcRenderer.invoke('caunoi:get-state'),
    open: () => ipcRenderer.invoke('caunoi:open'),
    send: (command) => ipcRenderer.invoke('caunoi:send', command),
    onState: (listener) => {
      const handler = (_event: unknown, state: CauNoiView) => listener(state);
      ipcRenderer.on('caunoi:state', handler);
      return () => ipcRenderer.removeListener('caunoi:state', handler);
    },
    setEnabled: (enabled) => ipcRenderer.invoke('caunoi:set-enabled', enabled),
  },
};

contextBridge.exposeInMainWorld('stickerDesktop', api);
