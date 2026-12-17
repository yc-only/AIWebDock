import { app, type WebContents } from 'electron'
import { join } from 'node:path'

export const isMac = process.platform === 'darwin'
export const isWin = process.platform === 'win32'
export const isLinux = process.platform === 'linux'

export const runtime = {
  quitting: false
}

export function preloadPath(): string {
  return join(__dirname, '../preload/index.js')
}

export function loadPage(wc: WebContents, page: 'ball' | 'panel' | 'toolbar' | 'settings'): Promise<void> {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) return wc.loadURL(`${devUrl}/${page}.html`)
  return wc.loadFile(join(__dirname, `../renderer/${page}.html`))
}

export function appIconPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'resources', 'icon.png')
    : join(__dirname, '../../resources/icon.png')
}
