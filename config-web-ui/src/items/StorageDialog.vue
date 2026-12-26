<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElOption,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
} from 'element-plus'
import type { Change, Item, StorageDevice } from './model'
import { useConfigI18n } from '../i18n'

const props = defineProps<{
  items: Item[]
  paired: StorageDevice[]
  discovered: StorageDevice[]
  change: Change
  locked: boolean
}>()
const emit = defineEmits<{ receipt: [item: Item]; select: [folder: string] }>()
const { locale } = useConfigI18n()
const t = (zh: string, en: string) => (locale.value.startsWith('zh') ? zh : en)
const kind = ref<'add' | 'store' | 'pair' | 'addDevice'>('add')
const opened = ref(false),
  deviceId = ref(''),
  boxName = ref(''),
  code = ref('')
const input = ref<{ select(): void }>()
let continueToReceipt = false
const isBox = computed(() => kind.value === 'pair' || kind.value === 'addDevice')
const target = computed(() => props.paired.find((d) => d.id === deviceId.value))
const discoveredBox = computed(() => props.discovered.find((d) => d.id === deviceId.value))
const local = computed(() => target.value?.link === 'local')
const storeAvailable = computed(() => !!target.value?.online && !local.value)
const codeValid = computed(() => (local.value ? /^[A-Za-z0-9_.:/-]{1,96}$/ : /^[A-Za-z0-9_.:-]{1,64}$/).test(code.value.trim()))
const existing = computed(() =>
  kind.value === 'add' ? props.items.find((x) => x.device === deviceId.value && x.code === code.value.trim()) : undefined
)
const blocked = computed(() => {
  if (props.locked) return true
  if (isBox.value) return !boxName.value.trim() || (kind.value === 'pair' && !discoveredBox.value)
  if (existing.value) return false
  if (!target.value || (!local.value && !storeAvailable.value)) return true
  return kind.value === 'store' ? !storeAvailable.value : !codeValid.value
})
const labels = computed(() => ({
  pair: t('绑定设备', 'Pair device'),
  addDevice: t('添加本地盒', 'Create box'),
  add: existing.value ? t('查看已有物品', 'View item') : t('下一步', 'Next'),
  store: t('请求存入', 'Request storage'),
}))

/** Keep device pairing separate from creating an offline, manually tracked box. */
function openBox() {
  continueToReceipt = false
  kind.value = props.discovered.length ? 'pair' : 'addDevice'
  deviceId.value = props.discovered[0]?.id ?? ''
  boxName.value = discoveredBox.value?.name ?? ''
  opened.value = true
}
/** Select the current box directly where possible; the first receipt is always attributable. */
function openReceipt(selected?: string) {
  if (!props.paired.length) {
    openBox()
    continueToReceipt = true
    return
  }
  const available = props.paired.filter((d) => d.link === 'local' || d.online)
  deviceId.value = props.paired.find((d) => d.id === selected)?.id ?? available[0]?.id ?? props.paired[0].id
  resetReceipt()
  opened.value = true
}
/** Suggest an editable local identifier. Hardware identifiers always come from the box or operator. */
function resetReceipt() {
  kind.value = storeAvailable.value ? 'store' : 'add'
  code.value = ''
  if (local.value) {
    const used = new Set(props.items.filter((x) => x.device === deviceId.value).map((x) => x.code))
    let n = 1
    do {
      code.value = 'A' + String(n++).padStart(3, '0')
    } while (used.has(code.value))
  }
}
/** Focus the next editable field without additional navigation. */
function focusEditor() {
  nextTick(() => input.value?.select())
}
/** Switch between entry modes without carrying another device's name or code. */
function chooseDevice() {
  if (isBox.value) boxName.value = kind.value === 'pair' ? (discoveredBox.value?.name ?? '') : ''
  else resetReceipt()
  focusEditor()
}
defineExpose({ openBox, openReceipt })
/** Only the committed state can supply IDs or designate a pending receipt. */
async function submit() {
  if (blocked.value) return
  if (existing.value) {
    opened.value = false
    emit('receipt', existing.value)
    return
  }
  const action = kind.value,
    name = boxName.value.trim(),
    device = deviceId.value,
    normalized = code.value.trim()
  const known = new Set(props.paired.map((d) => d.id))
  const args =
    action === 'pair'
      ? { device, name }
      : action === 'addDevice'
        ? { name }
        : action === 'add'
          ? { device, code: normalized }
          : { device }
  const result = await props.change(action, args)
  if (!result) return
  if (action === 'pair' || action === 'addDevice') {
    const added = result.devices.find(
      (d) => d.paired && (action === 'pair' ? d.id === device : !known.has(d.id) && d.name === name)
    )
    emit('select', added ? 'd:' + added.id : 'all')
    ElMessage.success(t('已添加储物盒', 'Box added.'))
    if (continueToReceipt && added && (added.online || added.link === 'local')) {
      await nextTick()
      openReceipt(added.id)
      focusEditor()
      return
    }
  } else if (action === 'add') {
    const registered = result.items.find((x) => x.device === device && x.code === normalized)
    if (registered) emit('receipt', registered)
    else emit('select', 'pending')
  } else {
    emit('select', 'pending')
    ElMessage.info(t('设备回传编号后，物品会出现在待命名列表。', 'The item will appear under Unnamed once its code arrives.'))
  }
  opened.value = false
}
</script>
<template>
  <ElDialog
    v-model="opened"
    @opened="focusEditor"
    class="inventory-modal"
    width="min(440px,94vw)"
    :close-on-click-modal="false"
    align-center
    :title="isBox ? t('添加储物盒', 'Add a box') : t('存入物品', 'Store an item')"
  >
    <ElForm label-position="top" :disabled="locked" @submit.prevent="submit">
      <template v-if="isBox">
        <ElRadioGroup v-model="kind" @change="chooseDevice">
          <ElRadioButton value="pair">{{ t('附近设备', 'Nearby devices') }} · {{ discovered.length }}</ElRadioButton>
          <ElRadioButton value="addDevice">{{ t('本地储物盒', 'Local box') }}</ElRadioButton>
        </ElRadioGroup>
        <ElFormItem v-if="kind === 'pair'" :label="t('可绑定设备', 'Available devices')">
          <ElSelect
            v-model="deviceId"
            :placeholder="t('请选择设备', 'Select a device')"
            :no-data-text="t('暂无设备', 'No devices')"
            @change="chooseDevice"
          >
            <ElOption v-for="d in discovered" :key="d.id" :label="d.name + ' · ' + d.id" :value="d.id" />
          </ElSelect>
        </ElFormItem>
        <small class="aux-info" v-if="kind === 'pair' && !discovered.length">{{
          t('请确认设备已通电并处于可发现状态。', 'Power on the device and make it discoverable.')
        }}</small>
        <small class="aux-info" v-if="kind === 'addDevice'">{{
          t('无需外设，手动登记物品编号和数量。', 'Record item codes and quantities without a connected device.')
        }}</small>
        <ElFormItem :label="t('储物盒名称', 'Box name')"
          ><ElInput
            ref="input"
            id="box-name"
            v-model="boxName"
            maxlength="64"
            :placeholder="t('例如，工作室储物柜', 'Example: Workshop')"
        /></ElFormItem>
      </template>
      <template v-else>
        <ElFormItem :label="t('储物盒', 'Box')">
          <ElSelect v-model="deviceId" @change="chooseDevice">
            <ElOption
              v-for="d in paired"
              :key="d.id"
              :label="d.name + (d.link === 'local' ? ' · ' + t('本地', 'Local') : ' · ' + d.id)"
              :disabled="!d.online && d.link !== 'local'"
              :value="d.id"
            />
          </ElSelect>
        </ElFormItem>
        <ElRadioGroup v-if="storeAvailable" v-model="kind" @change="focusEditor">
          <ElRadioButton value="store" :disabled="!storeAvailable">{{ t('设备存入', 'Device') }}</ElRadioButton>
          <ElRadioButton value="add">{{ t('已有编号', 'Existing code') }}</ElRadioButton>
        </ElRadioGroup>
        <p class="aux-info" v-if="!local && !storeAvailable">
          {{ t('设备离线，请选择在线设备或本地储物盒。', 'Device offline. Select a connected device or local box.') }}
        </p>
        <ElFormItem v-else-if="kind === 'add'" :label="t('物品编号', 'Item code')">
          <ElInput ref="input" id="receipt-code" v-model="code" :maxlength="local ? 96 : 64" placeholder="A001" />
          <small v-if="existing" class="aux-info"
            >{{ t('已有编号', 'Already registered') }} · {{ existing.name || t('待命名', 'Unnamed') }}</small
          >
          <small v-else-if="code && !codeValid" class="aux-info"
            >{{ t('可使用字母、数字和', 'Use letters, numbers and') }} {{ local ? '_ . : - /' : '_ . : -' }}</small
          >
          <small v-else class="aux-info">{{
            local
              ? t('已建议可用编号，可直接修改。', 'Edit the suggested code if needed.')
              : t('请填写储物盒上的物品编号。', 'Enter the item code from the box.')
          }}</small>
        </ElFormItem>
        <p v-else class="aux-info">
          {{
            t('发出请求后，请按照设备提示存入，等待编号回传。', 'Follow the device instructions, then wait for the item code.')
          }}
        </p>
      </template>
    </ElForm>
    <template #footer>
      <ElButton @click="opened = false">{{ t('取消', 'Cancel') }}</ElButton>
      <ElButton id="register" type="primary" :disabled="blocked" @click="submit">{{ labels[kind] }}</ElButton>
    </template>
  </ElDialog>
</template>
