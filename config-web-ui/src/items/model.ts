export interface StorageDevice {
  id: string
  name: string
  paired: boolean
  online: boolean
  link: string
}
export interface ItemFields {
  name: string
  alias: string
  memo: string
  icon: string
  color: string
  unit: string
}
export interface Item extends ItemFields {
  id: string
  device: string
  code: string
  pinyin?: string[]
  qty: number
  log: { reason: string; time: string; change: string; type: string; balance: string }[]
}
export interface Draft extends ItemFields {
  qty: string
}
export interface Pick {
  id: string
  name: string
  unit: string
  amount: number
  status: 'on' | 'offline' | 'ready' | 'done'
  time: string
}
export interface CustomIcon {
  id: string
  name: string
  src: string
}
export interface MobileStatus {
  mode: 'https' | 'http' | 'off'
  httpsUrl: string
  httpUrl: string
  code: string
  expiresAt: number
  connected: boolean
}
export type MobileAction = 'status' | MobileStatus['mode']
export interface Inventory {
  revision: string
  devices: StorageDevice[]
  items: Item[]
  batch: Pick[]
  batchNumber: number
  archives: { id: number; time: string; entries: { id: string; name: string; amount: number; unit: string }[] }[]
  icons: CustomIcon[]
  picking?: boolean
  focusItemId?: string
  warning?: 'DEVICE_UNCONFIRMED'
  importedIconId?: string
}
export type Action =
  | 'pair'
  | 'addDevice'
  | 'add'
  | 'store'
  | 'save'
  | 'move'
  | 'take'
  | 'flash'
  | 'remove'
  | 'confirm'
  | 'finish'
  | 'delete'
  | 'importIcon'
export type Change = (action: Action, args?: Record<string, unknown>) => Promise<Inventory | undefined>
export const limit = 999999999
/** Empty text must never be interpreted as a stocktake of zero. */
export function validQuantity(value: string, minimum = 1) {
  return /^[0-9]{1,9}$/.test(value) && Number(value) >= minimum
}
/** Snapshot just the editable fields. Incoming updates to other rows leave this draft alone. */
export function fields(x: Item): Draft {
  return {
    name: x.name,
    alias: x.alias,
    memo: x.memo,
    qty: x.name ? String(x.qty) : '1',
    unit: x.unit || '件',
    icon: x.icon || 'Box',
    color: x.color || '#b56327',
  }
}
/** Detect changed fields, excluding logs and transient device connection status. */
export function differs(left: Draft, right: Draft) {
  return (Object.keys(left) as (keyof Draft)[]).some((k) => left[k] !== right[k])
}
