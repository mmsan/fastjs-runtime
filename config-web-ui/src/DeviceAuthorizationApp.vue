<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { ElConfigProvider } from 'element-plus'
import { createConfigI18n, provideConfigI18n } from './i18n'
import { deviceCatalogs } from './i18n/device-catalogs'
import { ConfigApiError, type ConfigApi, type ConfigSession, type HostEvent } from './api/contract'
import DeviceAuthorizationPanel from './components/DeviceAuthorizationPanel.vue'
import ConnectionNotice from './components/ConnectionNotice.vue'
import StartupLoading from './components/StartupLoading.vue'
import { useConnectionNotice } from './state/connection-notice'
import logo from './assets/fastgoto.svg'
const props = defineProps<{ api: ConfigApi }>()
const connectionTools = window.location.hash === '#connection-tools'
const i18n = provideConfigI18n(createConfigI18n())
const { locale, elementPlusLocale } = i18n
const t = (key: string) => (deviceCatalogs[locale.value] ?? deviceCatalogs.en)[key]
const session = shallowRef<ConfigSession>(), panel = ref<InstanceType<typeof DeviceAuthorizationPanel>>()
const loading = ref(true), unavailable = ref(false), expired = ref(false)
const disabled = computed(() => loading.value || unavailable.value || expired.value || !!session.value?.readOnly || !session.value?.capabilities?.apiDevices)
const sessionUnavailable = computed(() => !!session.value && (session.value.readOnly || !session.value.capabilities?.apiDevices))
const showConnectionNotice = useConnectionNotice(() => unavailable.value, () => expired.value || sessionUnavailable.value)
let retry: ReturnType<typeof setTimeout> | undefined
let alive = true, sequence = 0, unsubscribe: (() => void) | undefined
function theme(value: 'light' | 'dark') { document.documentElement.dataset.theme = value; document.documentElement.classList.toggle('dark', value === 'dark'); document.documentElement.style.colorScheme = value }
watch(locale, value => { document.documentElement.lang = value; document.title = t('title') }, { immediate: true })
async function connect() {
  if (expired.value) return
  clearTimeout(retry)
  const current = ++sequence; loading.value = true
  try {
    const next = await props.api.getSession()
    if (!alive || current !== sequence || expired.value) return
    if (next.entry !== 'apiDevices') { expired.value = true; unavailable.value = true; session.value = undefined; return }
    session.value = next; theme(next.effectiveTheme); i18n.setHostLocale(next.locale)
    unavailable.value = next.readOnly || !next.capabilities?.apiDevices
    if (unavailable.value) retry = setTimeout(() => void connect(), 3000)
    if (!unsubscribe) unsubscribe = props.api.subscribe(event)
  } catch (error) { if (alive && current === sequence) { unavailable.value = true; if (error instanceof ConfigApiError && error.code === 'SESSION_EXPIRED') expired.value = true
    else retry = setTimeout(() => void connect(), 3000) } }
  finally { if (alive && current === sequence) loading.value = false }
}
function event(value: HostEvent) {
  if (!alive || expired.value) return
  if (value.type === 'session-expired') { expired.value = true; ++sequence; clearTimeout(retry); unsubscribe?.(); return }
  if (value.type === 'connection-lost' || value.type === 'connection-retrying') { unavailable.value = true; ++sequence; loading.value = false; return }
  if (value.type === 'connection-restored') { void connect(); return }
  if (value.type === 'theme') theme(value.effectiveTheme)
  if (value.type === 'locale') i18n.setHostLocale(value.locale)
  if (value.type === 'open-request' && value.request.entry === 'apiDevices') void panel.value?.refresh()
}
onMounted(connect)
onBeforeUnmount(() => { alive = false; ++sequence; clearTimeout(retry); unsubscribe?.(); props.api.dispose() })
</script>
<template>
  <ElConfigProvider :locale="elementPlusLocale">
    <div class="app-shell api-device-app" role="region" :aria-label="t('title')">
      <header v-if="session && !session.windowManaged" class="app-header"><img :src="logo" alt="" class="brand-mark" /><h1>{{ t('title') }}</h1></header>
      <StartupLoading v-if="!session && loading && !expired && !unavailable" class="fg-startup-document" :label="i18n.t('正在载入配置')" />
      <section v-if="!session && (expired || unavailable)" class="initial-state" role="alert">
        <p>{{ t('reopen') }}</p>
      </section>
      <div v-if="session" class="device-connection-anchor">
        <ConnectionNotice :title="expired ? t('reopen') : sessionUnavailable ? (session?.readOnly ? i18n.t('当前为只读模式') : t('reopen')) : showConnectionNotice ? t('reconnecting') : undefined" :urgent="expired" />
      </div>
      <DeviceAuthorizationPanel v-if="session && api.deviceAuthorization" ref="panel" :api="api.deviceAuthorization" :disabled="disabled" :suspended="!expired && (loading || unavailable)" :can-pair="!!session.capabilities?.apiDevices" :can-inline-link="session.capabilities?.apiDeviceInlineLink === true" :can-code-pairing4="session.capabilities?.apiDeviceCodePairing4 === true" :can-copy-certificate="session.capabilities?.apiDeviceCertificateFileCopy === true" :can-edit-scopes="!connectionTools && session.capabilities?.apiDeviceScopeEdit === true" :can-zero-scope="session.capabilities?.apiDeviceZeroScope === true" :can-manage-tokens="session.windowManaged === true && session.capabilities?.apiDeviceTokens === true" :can-scan-link="session.capabilities?.apiDeviceLinkScan === true" :can-reconcile-link="session.capabilities?.apiDeviceLinkReconcile === true" :can-register-only="session.capabilities?.apiDeviceZeroRegistration === true" :can-pause="!!session.capabilities?.apiDevicePause" :can-direct-state="session.capabilities?.apiDeviceSingleState === true" :can-edit-name="session.capabilities?.apiDeviceInlineName === true" :can-inline-revoke="session.capabilities?.apiDeviceInlineRevoke === true" />
    </div>
  </ElConfigProvider>
</template>
<style scoped>
.device-connection-anchor{position:relative;flex:none;height:0}
.api-device-app h1{font-size:16px;font-weight:600}.api-device-app{min-height:360px}
</style>
