import { homedir } from 'os'
import { join } from 'path'

export interface RawNotification {
  id: number
  appId: string
  title: string
  subtitle?: string
  body: string
}

export type Reader = (afterId: number) => { items: RawNotification[]; maxId: number }

export const macDbPath = () => join(homedir(), 'Library/Group Containers/group.com.apple.usernoted/db2/db')
export const winDbPath = () =>
  join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData/Local'), 'Microsoft/Windows/Notifications/wpndatabase.db')
