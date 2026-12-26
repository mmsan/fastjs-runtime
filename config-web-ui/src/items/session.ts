import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import type { Inventory, Change, MobileAction, MobileStatus } from './model'
import { createConfigI18n, provideConfigI18n } from '../i18n'

interface PhoneLogin {
  token: string
  expiresAt: number
  theme?: string
  locale?: string
}
interface Session {
  authenticated: boolean
  entry: string
  csrfToken: string
  expiresAt: number
  readOnly?: boolean
  continuation?: boolean
  effectiveTheme?: string
  theme: string
  locale: string
  windowManaged: boolean
}
class RequestFailure extends Error {
  constructor(
    readonly status: number,
    code: string
  ) {
    super(code)
  }
}

/** A private Host-bound browser lease. Failed or interrupted mutations are never replayed. */
export function useInventorySession(apply: (snapshot: Inventory) => void) {
  const i18n = provideConfigI18n(createConfigI18n())
  const t = (zh: string, en: string) => (i18n.locale.value.startsWith('zh') ? zh : en)
  const phone = location.pathname === '/items/' || location.pathname === '/items'
  const insecure = phone && location.protocol === 'http:'
  const signedIn = ref(false)
  const phoneError = ref('')
  let phoneLease: PhoneLogin | undefined
  const system = window.matchMedia('(prefers-color-scheme: dark)')
  const disconnected = ref(false),
    expired = ref(false),
    saving = ref(false),
    readOnly = ref(false)
  const disabled = computed(() => disconnected.value || expired.value || saving.value || readOnly.value)
  const uncertain = ref(false)
  const locked = computed(() => disabled.value || uncertain.value)
  let session: Session | undefined,
    revision = '',
    alive = true
  let renewal = 0,
    timer = 0
  let reader: AbortController | undefined, writer: AbortController | undefined

  /** Match the application's effective color scheme without persisting a browser override. */
  function theme() {
    const selected = session?.effectiveTheme ?? session?.theme ?? phoneLease?.theme ?? 'system'
    const dark = selected === 'dark' || (selected === 'system' && system.matches)
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  }
  /** Keep auth credentials same-origin and timeout even if the response body stalls. */
  async function request<T>(path: string, control: AbortController, body?: object): Promise<T> {
    const timeout = window.setTimeout(() => control.abort(), path === 'change' ? 30000 : 12000)
    try {
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (body) {
        headers['Content-Type'] = 'application/json'
        if (!phone) headers['X-CSRF-Token'] = session!.csrfToken
        else if (path !== 'login') headers['X-Items-Token'] = phoneLease!.token
      }
      const result = await fetch((phone ? '/items/' : '/api/items/') + path, {
        method: body ? 'POST' : 'GET',
        signal: control.signal,
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        mode: 'same-origin',
        credentials: phone ? 'omit' : 'same-origin',
        headers,
        body: body ? JSON.stringify(body) : undefined,
      })
      if (!result.ok) {
        const error = await result.json().catch(() => undefined)
        throw new RequestFailure(result.status, error?.error?.code || 'UNAVAILABLE')
      }
      return await result.json()
    } finally {
      clearTimeout(timeout)
    }
  }
  /** Refuse cross-entry pages or token replacement on refresh. */
  function acceptSession(next: Session) {
    if (
      !next?.authenticated ||
      next.entry !== 'items' ||
      !next.windowManaged ||
      !next.csrfToken ||
      !Number.isFinite(next.expiresAt) ||
      next.expiresAt <= Date.now() ||
      (session && next.csrfToken !== session.csrfToken)
    )
      throw new RequestFailure(403, 'FORBIDDEN')
    session = next
    readOnly.value = next.readOnly === true
    renewal = Math.min(Date.now() + 30000, next.expiresAt - 15000)
    applyLocale(next.locale)
  }
  /** Use the Host language once authenticated. */
  function applyLocale(locale: string) {
    i18n.setHostLocale(locale)
    document.documentElement.lang = i18n.locale.value
    document.title = 'FastGoTo · ' + t('物品管理', 'Inventory')
    theme()
  }
  /** Authenticate once from a code typed on this phone. Tokens never leave this page's memory. */
  async function login(code: string) {
    if (!phone || !alive || saving.value || phoneLease || expired.value || !/^\d{8}$/.test(code)) return
    const control = (writer = new AbortController())
    saving.value = true
    phoneError.value = ''
    try {
      const result = await request<PhoneLogin>('login', control, { code })
      if (!alive || writer !== control) return
      if (!/^[\w-]{43}$/.test(result?.token ?? '') || !Number.isFinite(result.expiresAt)) throw Error()
      phoneLease = result
      signedIn.value = true
      applyLocale(result.locale ?? i18n.locale.value)
    } catch (error) {
      if (!alive || writer !== control) return
      phoneError.value =
        error instanceof RequestFailure && [400, 401, 403, 429].includes(error.status)
          ? t('连接码无效或已过期，请在电脑上核对。', 'Check the code on your PC. It may have expired.')
          : t('无法连接，请检查网络和电脑上的访问设置。', 'Check your network and access settings on the PC.')
    } finally {
      writer = undefined
      saving.value = false
      if (signedIn.value) void refresh()
    }
  }
  /** Only a desktop lease may inspect or modify sharing. No retry of a mode change. */
  async function mobileAccess(action: MobileAction, control: AbortController): Promise<MobileStatus> {
    if (phone || !alive || !session || expired.value || (!['status', 'off'].includes(action) && locked.value)) throw Error()
    const result = await request<MobileStatus>('mobile', control, { action })
    if (!alive || expired.value || control.signal.aborted) throw Error()
    return result
  }
  /** Reject incomplete results before exposing them to the edit model. */
  function acceptState(state: Inventory) {
    if (
      !state ||
      typeof state.revision !== 'string' ||
      !state.revision ||
      ![state.items, state.devices, state.batch, state.archives, state.icons].every(Array.isArray)
    )
      throw new Error('Invalid inventory state')
    apply(state)
    revision = state.revision
    disconnected.value = false
  }
  /** Surface a closed session permanently. A replacement window must get its own authority. */
  function lost(error: unknown, duringAuth = false) {
    if (
      error instanceof RequestFailure &&
      (phone ? [401, 403, 404].includes(error.status) : duringAuth && [401, 403].includes(error.status))
    ) {
      expired.value = true
      session = undefined
      phoneLease = undefined
    }
    disconnected.value = true
  }
  /** Poll only while visible. A writer invalidates the active read and never overlaps another write. */
  async function refresh() {
    if (!alive || document.hidden || reader || writer || expired.value) return
    if (phone && !phoneLease) return
    if (phoneLease && phoneLease.expiresAt <= Date.now()) {
      lost(new RequestFailure(401, 'UNAUTHENTICATED'))
      return
    }
    const control = (reader = new AbortController())
    let duringAuth = false
    try {
      if (!phone && (!session || renewal <= Date.now() || disconnected.value || readOnly.value)) {
        duringAuth = true
        const renew = session?.continuation === true
        const next = await request<Session>(renew ? 'session/continue' : 'session', control, renew ? {} : undefined)
        if (reader !== control || !alive) return
        acceptSession(next)
        duringAuth = false
      }
      if (readOnly.value) return
      const snapshot = await request<Inventory>('state', control, {})
      if (reader === control && alive) acceptState(snapshot)
    } catch (error) {
      if (reader === control && alive) lost(error, duringAuth)
    } finally {
      if (reader === control) reader = undefined
    }
  }
  /** Submit the captured revision exactly once. Refresh after conflicts or ambiguous outcomes. */
  const change: Change = async (action, args = {}) => {
    if (!alive || !revision || locked.value) return
    if (phone && (!phoneLease || ['pair', 'addDevice', 'delete'].includes(action))) return
    if (phoneLease && phoneLease.expiresAt <= Date.now()) {
      lost(new RequestFailure(401, 'UNAUTHENTICATED'))
      return
    }
    if (!phone && (!session || Date.now() >= session.expiresAt)) {
      disconnected.value = true
      void refresh()
      return
    }
    reader?.abort()
    reader = undefined
    const control = (writer = new AbortController())
    saving.value = true
    try {
      const snapshot = await request<Inventory>('change', control, { ...args, action, revision })
      if (!alive || writer !== control) return
      acceptState(snapshot)
      if (snapshot.warning === 'DEVICE_UNCONFIRMED')
        ElMessage.warning(
          t('清单已更新，设备未确认，请核对指示灯。', 'Inventory updated. Check the indicator, the device did not acknowledge.')
        )
      return snapshot
    } catch (error) {
      if (!alive || writer !== control) return
      const messages: Record<string, string> = {
        DUPLICATE_CODE: t('储物盒中已有此编号', 'This code is already in use.'),
        INSUFFICIENT_STOCK: t('库存不足', 'Not enough stock.'),
        ITEM_IN_BATCH: t('请先处理清单中的这件物品', 'Finish this item in the picking list first.'),
        LIMIT_EXCEEDED: t('已达到存储上限', 'Storage limit reached.'),
        DEVICE_OFFLINE: t('设备离线', 'Device offline.'),
        DEVICE_UNCONFIRMED: t('设备未确认，请核实实物状态', 'No device acknowledgement. Check the box.'),
        INVALID_ICON: t('请检查图标格式和大小', 'Check the icon format and size.'),
        INVALID_QUANTITY: t('请检查数量', 'Check the quantity.'),
        DEVICE_UNAVAILABLE: t('设备暂不可用', 'Device unavailable.'),
      }
      if (error instanceof RequestFailure && error.status === 409)
        ElMessage.warning(t('数据有更新，请核对后重新操作', 'Inventory changed. Review the latest values first.'))
      else if (error instanceof RequestFailure && [400, 422].includes(error.status))
        ElMessage.warning(messages[error.message] ?? t('请检查输入和设备状态', 'Check the input and device status.'))
      else {
        uncertain.value = true
        lost(error)
      }
      disconnected.value = true
    } finally {
      writer = undefined
      saving.value = false
      if (disconnected.value) void refresh()
    }
  }
  onMounted(() => {
    if (phone) applyLocale(navigator.language)
    system.addEventListener('change', theme)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    timer = window.setInterval(refresh, 2000)
    void refresh()
  })
  onBeforeUnmount(() => {
    alive = false
    phoneLease = undefined
    clearInterval(timer)
    reader?.abort()
    writer?.abort()
    system.removeEventListener('change', theme)
    window.removeEventListener('focus', refresh)
    document.removeEventListener('visibilitychange', refresh)
  })
  return {
    t,
    phone,
    insecure,
    signedIn,
    phoneError,
    login,
    mobileAccess,
    elementPlusLocale: i18n.elementPlusLocale,
    change,
    saving,
    locked,
    disconnected,
    expired,
    sessionReadOnly: readOnly,
    uncertain,
    refresh,
  }
}
