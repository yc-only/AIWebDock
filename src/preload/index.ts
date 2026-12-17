import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { EVENT_CHANNELS, INVOKE_CHANNELS, type DockApi } from '../shared/ipc'

const invokeSet = new Set<string>(INVOKE_CHANNELS)
const eventSet = new Set<string>(EVENT_CHANNELS)

const api: DockApi = {
  invoke(channel, ...args) {
    if (!invokeSet.has(channel)) return Promise.reject(new Error(`Blocked channel: ${channel}`))
    return ipcRenderer.invoke(channel, ...args)
  },
  on(channel, cb) {
    if (!eventSet.has(channel)) throw new Error(`Blocked channel: ${channel}`)
    const listener = (_e: IpcRendererEvent, payload: unknown): void => cb(payload as never)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  },
  platform: process.platform
}

contextBridge.exposeInMainWorld('dock', api)
