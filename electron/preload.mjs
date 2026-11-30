import { contextBridge, ipcRenderer } from 'electron'

const app = {
  read: () => ipcRenderer.invoke('config:read'),
  write: (data) => ipcRenderer.invoke('config:write', data),
  readPacks: () => ipcRenderer.invoke('packs:read'),
  writePacks: (data) => ipcRenderer.invoke('packs:write', data),
  readFavs: () => ipcRenderer.invoke('favs:read'),
  writeFavs: (data) => ipcRenderer.invoke('favs:write', data),
  showOpenDialog: (options) => ipcRenderer.invoke('dialog:showOpenDialog', options),
  fsMkdir: (path) => ipcRenderer.invoke('fs:mkdir', path),
  readDir: (path) => ipcRenderer.invoke('fs:readdir', path),
  fsWriteFile: (path, content) => ipcRenderer.invoke('fs:writeFile', path, content),
  fsReadFile: (path) => ipcRenderer.invoke('fs:readFile', path),
  fsStat: (path) => ipcRenderer.invoke('fs:stat', path),
  fsUnlink: (path) => ipcRenderer.invoke('fs:unlink', path),
  showMessageBox: (options) => ipcRenderer.invoke('dialog:showMessageBox', options)
}

contextBridge.exposeInMainWorld('app', app)