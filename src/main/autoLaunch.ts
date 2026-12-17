import { app } from 'electron'
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { isLinux } from './env'

function linuxDesktopFile(): string {
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'autostart', 'aiwebdock.desktop')
}

export function applyAutoLaunch(enabled: boolean): void {
  if (!app.isPackaged) {
    // Avoid registering the dev Electron binary as a login item.
    console.log(`[autoLaunch] (dev) would set openAtLogin=${enabled}`)
    return
  }
  try {
    if (isLinux) {
      const file = linuxDesktopFile()
      if (enabled) {
        mkdirSync(join(file, '..'), { recursive: true })
        const exec = process.env.APPIMAGE || process.execPath
        writeFileSync(
          file,
          ['[Desktop Entry]', 'Type=Application', 'Name=AIWebDock', `Exec="${exec}"`, 'X-GNOME-Autostart-enabled=true', ''].join('\n')
        )
      } else if (existsSync(file)) {
        unlinkSync(file)
      }
      return
    }
    app.setLoginItemSettings({ openAtLogin: enabled })
  } catch (err) {
    console.error('[autoLaunch] failed', err)
  }
}
