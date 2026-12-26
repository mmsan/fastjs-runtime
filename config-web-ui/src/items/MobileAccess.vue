<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue'
import { ElAlert, ElButton, ElDialog, ElMessageBox, ElText } from 'element-plus'
import QRCode from 'qrcode'
import { useConfigI18n } from '../i18n'
import type { MobileAction, MobileStatus } from './model'

const props = defineProps<{
  access: (action: MobileAction, control: AbortController) => Promise<MobileStatus>
  locked: boolean
}>()
const { locale } = useConfigI18n()
const t = (zh: string, en: string) => (locale.value.startsWith('zh') ? zh : en)
const visible = ref(false),
  busy = ref(false),
  failed = ref(false)
const state = shallowRef<MobileStatus>()
const canvas = ref<HTMLCanvasElement>()
const now = ref(Date.now())
const active = computed(() => state.value && state.value.mode !== 'off')
const seconds = computed(() => Math.max(0, Math.ceil(((state.value?.expiresAt || 0) - now.value) / 1000)))
const code = computed(() => (!state.value?.connected && seconds.value > 0 ? state.value?.code : ''))
const url = computed(() => {
  const x = state.value
  if (!x || x.mode === 'off') return ''
  try {
    const selected = new URL(x.mode === 'https' ? x.httpsUrl : x.httpUrl)
    if (
      selected.protocol !== x.mode + ':' ||
      selected.pathname !== '/items/' ||
      selected.search ||
      selected.hash ||
      selected.username ||
      selected.password
    )
      return ''
    return selected.href
  } catch {
    return ''
  }
})
const warning = computed(() =>
  t(
    'HTTP 不加密。同一网络中的人可能截获连接码、物品资料或修改库存。仅在可信局域网中临时开启。',
    'HTTP is unencrypted. Others on this network could intercept your code and inventory or change stock. Use only on a trusted LAN.'
  )
)
let timer = 0,
  ticks = 0
let running: AbortController | undefined

/** A read never supersedes an explicit stop or activation. Do not cache codes after closing. */
async function request(action: MobileAction) {
  if (!visible.value || busy.value || (action === 'status' && running)) return
  running?.abort()
  const control = (running = new AbortController())
  busy.value = action !== 'status'
  try {
    const next = await props.access(action, control)
    if (control !== running || !visible.value) return
    failed.value = false
    now.value = Date.now()
    state.value = next
    await nextTick()
    if (canvas.value && url.value && control === running) {
      await QRCode.toCanvas(canvas.value, url.value, { width: 184, margin: 3, errorCorrectionLevel: 'M' })
    }
  } catch {
    if (control !== running) return
    failed.value = true
    state.value = undefined
  } finally {
    if (control === running) {
      running = undefined
      busy.value = false
    }
  }
}
/** Ask before starting an unencrypted listener or replacing a connected phone. */
async function activate(mode: 'https' | 'http') {
  if (mode === 'http' || state.value?.connected) {
    try {
      const disconnect = state.value?.connected ? t('现有手机连接将断开。', 'The current phone will disconnect.') : ''
      await ElMessageBox.confirm(
        (mode === 'http' ? warning.value : '') + disconnect,
        mode === 'http' ? t('开启 HTTP 手机访问？', 'Enable HTTP access?') : t('替换当前手机？', 'Replace this phone?'),
        {
          type: 'warning',
          confirmButtonText: t('确认开启', 'Enable'),
          cancelButtonText: t('取消', 'Cancel'),
        }
      )
    } catch {
      return
    }
  }
  await request(mode)
}
/** Status polling only runs while the computer's sharing dialog is visible. */
function open() {
  visible.value = true
  failed.value = false
  ticks = 0
  void request('status')
  timer = window.setInterval(() => {
    now.value = Date.now()
    if (++ticks % 3 === 0 && !document.hidden) void request('status')
  }, 1000)
}
/** Discard the code and abort any delayed status response. */
function close() {
  clearInterval(timer)
  running?.abort()
  running = undefined
  state.value = undefined
  busy.value = false
}
onBeforeUnmount(close)
defineExpose({ open })
</script>
<template>
  <ElDialog
    v-model="visible"
    :title="t('手机访问', 'Phone access')"
    width="min(448px,94vw)"
    align-center
    :close-on-click-modal="!busy"
    :show-close="!busy"
    :close-on-press-escape="!busy"
    @close="close"
  >
    <div class="sharing">
      <ElAlert
        v-if="failed"
        type="warning"
        :closable="false"
        :title="t('暂时无法确认访问状态，请核对网络设置。', 'Unable to check sharing. Verify network settings.')"
      />
      <template v-else-if="state">
        <ElAlert v-if="state.mode === 'http'" :closable="false" type="warning" :title="warning" />
        <template v-if="!active">
          <h3>{{ t('手机访问已关闭', 'Phone access is off') }}</h3>
          <p>
            {{
              t(
                '手机和电脑需连接同一局域网。开启后，用手机扫码并输入一次性连接码。',
                'Connect both devices to the same LAN. Once enabled, scan the QR code and enter the one-time code on your phone.'
              )
            }}
          </p>
          <ElText v-if="!state.httpUrl && !state.httpsUrl" type="warning">{{
            t('未检测到可用的局域网地址。', 'No LAN address is available.')
          }}</ElText>
          <ElText v-else-if="!state.httpsUrl" size="small" type="info">{{
            t(
              'HTTPS 暂不可用。请在主窗口打开「API 设备授权」检查 HTTPS 设置，并按指引让手机信任本机证书。',
              'HTTPS is unavailable. Open API device authorization in FastGoTo to check HTTPS and follow the certificate trust guide on your phone.'
            )
          }}</ElText>
        </template>
        <template v-else>
          <h3>
            {{ state.mode.toUpperCase() }} ·
            {{
              state.connected
                ? t('手机已连接', 'Phone connected')
                : code
                  ? t('请用手机扫码', 'Scan with your phone')
                  : t('连接码已失效', 'Code expired')
            }}
          </h3>
          <template v-if="code && url">
            <canvas ref="canvas" :aria-label="t('仅包含访问地址的二维码', 'QR code containing the URL only')" />
            <small class="share-url">{{ url }}</small>
            <small v-if="state.mode === 'https'">{{
              t(
                '首次使用请按「API 设备授权」中的指引在手机上信任本机证书。',
                'For first use, follow the certificate trust guide in API device authorization on your phone.'
              )
            }}</small>
            <p>{{ t('一次性连接码', 'One-time code') }} · {{ seconds }} {{ t('秒', 's') }}</p>
            <strong class="one-time">{{ code }}</strong>
          </template>
          <ElText v-else-if="code" type="warning">{{ t('没有可用的局域网地址。', 'No LAN address is available.') }}</ElText>
          <small>{{
            t(
              '仅限一部手机。关闭电脑上的物品管理窗口会断开连接。',
              'One phone at a time. Closing the inventory window disconnects it.'
            )
          }}</small>
        </template>
      </template>
      <ElText v-else>{{ t('读取中…', 'Loading…') }}</ElText>
    </div>
    <template #footer>
      <div class="sharing-actions">
        <ElButton v-if="active || failed" id="access-off" :disabled="busy" @click="request('off')">{{
          t('关闭访问', 'Stop sharing')
        }}</ElButton>
        <ElButton
          v-if="state?.httpUrl && (!active || (!code && !state.connected)) && (!active || state.mode === 'http')"
          id="access-http"
          type="warning"
          plain
          :disabled="locked || busy"
          @click="activate('http')"
        >
          {{ active ? t('重新生成连接码', 'New code') : t('开启 HTTP', 'Enable HTTP') }}
        </ElButton>
        <ElButton
          v-if="state?.httpsUrl && (!active || (!code && !state.connected)) && (!active || state.mode === 'https')"
          id="access-https"
          type="primary"
          :disabled="locked || busy"
          @click="activate('https')"
        >
          {{ active ? t('重新生成连接码', 'New code') : t('开启 HTTPS', 'Enable HTTPS') }}
        </ElButton>
      </div>
    </template>
  </ElDialog>
</template>
