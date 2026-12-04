<script setup lang="ts">
import { useConfigI18n } from '../i18n'
const { t, ui } = useConfigI18n()
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { ElInput, ElSelect, ElOption } from 'element-plus'
import 'element-plus/theme-chalk/el-select.css'
import 'element-plus/theme-chalk/el-option.css'
import TemporalInput from './TemporalInput.vue'
import { validateValue } from '../state/draft'
import type { ListPathPickerRequest } from '../state/path-picker'
import type { ConfigField } from '../api/contract'
const props = defineProps<{ modelValue: (string | number | boolean)[]; numeric?: boolean; itemType?: string; disabled: boolean; label: string; fieldId: string; required?: boolean; describedBy?: string; pickerAvailable?: boolean; pickerOpening?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: (string | number | boolean)[]]; invalid: [message: string]; pickPath: [request: ListPathPickerRequest] }>()
type Row = { id: number; value: string; included: boolean }
let sequence = 0
let changeEpoch = 0, pickerEpoch = 0, alive = true
onBeforeUnmount(() => { alive = false; changeEpoch++ })
const row = (value = '', included = false): Row => ({ id: ++sequence, value, included })
const rows = ref<Row[]>([])
const composing = new Set<number>()
let lastEmitted: string | undefined
const dragging = ref<number | null>(null)
const announcement = ref('')
const savedRows = computed(() => rows.value.filter(item => item.included))
const invalidNumber = (value: string) => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) || !Number.isFinite(Number(value))
const numeric = computed(() => props.numeric || props.itemType === 'number')
const pathType = computed(() => props.itemType === 'dir' || props.itemType === 'file')
const temporal = computed(() => ['date', 'datetime', 'time'].includes(props.itemType ?? ''))
const itemError = (value: string) => numeric.value ? (invalidNumber(value) ? '请输入有效数字' : '') : temporal.value ? validateValue({ type: props.itemType } as ConfigField, value) : ''
const invalidRow = computed(() => rows.value.findIndex(item => item.included && !!itemError(item.value)))
function sync(values: (string | number | boolean)[]) { changeEpoch++; rows.value = [...values.map(value => row(String(value), true)), row()]; composing.clear(); dragging.value = null }
watch(() => props.modelValue, value => { const serial = JSON.stringify(value); if (serial !== lastEmitted) sync(value); lastEmitted = undefined }, { immediate: true, deep: true })
function publish() {
  if (props.disabled || composing.size) return
  if (rows.value.at(-1)?.included || rows.value.at(-1)?.value) rows.value.push(row())
  emit('invalid', invalidRow.value < 0 ? '' : `第 ${invalidRow.value + 1} 项：${itemError(rows.value[invalidRow.value].value)}`)
  if (invalidRow.value >= 0) return
  const values = rows.value.filter(item => item.included).map(item => numeric.value ? Number(item.value) : props.itemType === 'boolean' ? item.value === 'true' : item.value)
  lastEmitted = JSON.stringify(values)
  emit('update:modelValue', values)
}
function update(item: Row, value: string) { if (props.disabled) return; changeEpoch++; item.value = value; item.included = value.length > 0; publish() }
function compositionEnd(item: Row, event: CompositionEvent) { changeEpoch++; item.value = (event.target as HTMLInputElement).value; composing.delete(item.id); void nextTick(() => { if (!props.disabled) { item.included = item.value.length > 0; publish() } }) }
function clear(item: Row) {
  if (props.disabled) return
  changeEpoch++; const index = rows.value.indexOf(item); rows.value.splice(index, 1); composing.delete(item.id)
  if (!rows.value.length || rows.value.at(-1)?.included) rows.value.push(row())
  publish(); announcement.value = '已移除一项'
  void nextTick(() => document.getElementById(`${props.fieldId}-item-${rows.value[Math.min(index, rows.value.length - 1)].id}`)?.focus())
}
function move(id: number, to: number) {
  if (props.disabled || composing.size || invalidRow.value >= 0) return
  const from = rows.value.findIndex(item => item.id === id)
  if (from < 0 || !rows.value[from].included || to < 0 || to >= savedRows.value.length || from === to) return
  changeEpoch++; const [item] = rows.value.splice(from, 1); rows.value.splice(to, 0, item); publish()
  announcement.value = `已移至第 ${to + 1} 项`
}
function keyboard(event: KeyboardEvent, item: Row) {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.shiftKey || !event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
  const fromHandle = (event.target as HTMLElement).closest('.text-list-drag')
  // Keep horizontal text editing and combobox/picker shortcuts native.
  if (!fromHandle && (temporal.value || props.itemType === 'boolean' || !['ArrowUp', 'ArrowDown'].includes(event.key))) return
  event.preventDefault(); move(item.id, rows.value.indexOf(item) + (['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1))
}
function dragStart(event: DragEvent, item: Row) {
  if (props.disabled || composing.size || !item.included) { event.preventDefault(); return }
  dragging.value = item.id
  if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(item.id)) }
}
function pickPath(item: Row) {
  if(props.disabled || !props.pickerAvailable || props.pickerOpening || !pathType.value || composing.size || invalidRow.value>=0)return
  const elementIndex=item.included?savedRows.value.indexOf(item):savedRows.value.length,listLength=savedRows.value.length
  if(elementIndex<0 || elementIndex>=9999 || listLength>=10000)return
  const epoch=changeEpoch,requestEpoch=++pickerEpoch,type=props.itemType
  const isCurrent=()=>alive && !props.disabled && epoch===changeEpoch && requestEpoch===pickerEpoch && props.itemType===type && rows.value.includes(item) && !composing.size && savedRows.value.length===listLength && (item.included?savedRows.value.indexOf(item):savedRows.value.length)===elementIndex
  emit('pickPath',{elementIndex,listLength,isCurrent,apply(path:string){if(isCurrent() && path.length>0 && path.length<=32768 && !path.includes('\0'))update(item,path)}})
}
function drop(item: Row) { if (dragging.value !== null) move(dragging.value, Math.min(rows.value.indexOf(item), savedRows.value.length - 1)); dragging.value = null }
</script>
<template>
  <div class="text-list-cards" :id="fieldId" role="group" :aria-label="label" :aria-describedby="describedBy">
    <div v-for="(item, index) in rows" :key="item.id" class="text-list-card" :class="{ 'is-placeholder': !item.included, 'is-dragging': dragging === item.id }" @dragover.prevent @drop.prevent="drop(item)" @keydown="keyboard($event, item)">
      <button v-if="item.included" type="button" tabindex="-1" class="text-list-drag" :disabled="disabled" :draggable="!disabled" :aria-label="ui(`移动${label}第 ${index + 1} 项；按 Alt 加方向键排序`)" :title="t('按住并拖动以排序；Alt + 方向键')" @dragstart="dragStart($event, item)" @dragend="dragging = null"><svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor" aria-hidden="true"><circle cx="4" cy="4" r="1"/><circle cx="8" cy="4" r="1"/><circle cx="4" cy="8" r="1"/><circle cx="8" cy="8" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="8" cy="12" r="1"/></svg></button>
      <div class="text-list-value">
        <ElSelect v-if="itemType === 'boolean'" :id="`${fieldId}-item-${item.id}`" :model-value="item.included ? item.value === 'true' : undefined" :disabled="disabled" :aria-label="ui(`${label} 第 ${index + 1} 项`)" :placeholder="t('选择新的一项')" @update:model-value="value => update(item, String(value))"><ElOption :label="t('开启')" :value="true"/><ElOption :label="t('关闭')" :value="false"/></ElSelect>
        <TemporalInput v-else-if="temporal" :id="`${fieldId}-item-${item.id}`" :value="item.value" :type="itemType as 'date' | 'time' | 'datetime'" :disabled="disabled" :label="ui(`${label} 第 ${index + 1} 项`)" :required="required" :error="item.included && !!itemError(item.value)" @update="value => update(item, value)"/>
        <ElInput v-else :id="`${fieldId}-item-${item.id}`" :model-value="item.value" :disabled="disabled" :aria-label="item.included ? ui(`${label} 第 ${index + 1} 项`) : ui(`${label} 新增一项`)" :aria-required="required || undefined" :aria-invalid="numeric && item.included && invalidNumber(item.value) || undefined" :inputmode="numeric ? 'decimal' : undefined" :placeholder="item.included ? undefined : itemType === 'dir' ? t('输入目录路径') : itemType === 'file' ? t('输入文件路径') : t('输入新的一项')" @update:model-value="value => update(item, value)" @compositionstart="changeEpoch++; composing.add(item.id)" @compositionend="compositionEnd(item, $event)">
          <template v-if="pathType" #suffix>
            <button type="button" tabindex="-1" class="list-path-picker-button" :disabled="disabled || !pickerAvailable || pickerOpening || composing.size > 0" :aria-busy="pickerOpening || undefined" :aria-label="itemType === 'dir' ? t('选择目录') : t('选择文件')" :title="!pickerAvailable ? t('主程序暂未提供选择器，可手动输入路径') : itemType === 'dir' ? t('选择目录') : t('选择文件')" @click="pickPath(item)">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9v3M3 7v13h16l3-10H7L4 20"/></svg>
            </button>
          </template>
        </ElInput>
      </div>
      <button v-if="item.included || item.value" type="button" tabindex="-1" class="text-list-clear" :disabled="disabled" :aria-label="ui(`清除${label}第 ${index + 1} 项`)" :title="t('清除')" @click="clear(item)"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><circle cx="8" cy="8" r="5.7"/><path d="m6 6 4 4m0-4-4 4"/></svg></button>
    </div>
    <span class="visually-hidden" role="status" aria-live="polite">{{ ui(announcement) }}</span>
  </div>
</template>
<style scoped>
.text-list-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:10px;padding:12px;background:var(--surface-subtle);border:1px solid var(--border);border-radius:8px}
.text-list-card{display:flex;align-items:center;width:100%;max-width:100%;min-width:0;padding:0 6px;background:var(--surface);border:1px solid var(--border);border-radius:6px}.text-list-card:focus-within{border-color:var(--accent)}.text-list-value{flex:1;min-width:0}.text-list-value :deep(.el-input__wrapper),.text-list-value :deep(.el-select__wrapper){box-shadow:none!important;background:transparent}.text-list-value :deep(.el-input),.text-list-value :deep(.el-date-editor){width:100%!important;min-width:0}.text-list-card.is-dragging{opacity:.5}
.list-path-picker-button{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:3px;background:transparent;color:var(--muted);cursor:pointer}.list-path-picker-button:not(:disabled):hover{color:var(--accent-text)}.list-path-picker-button:disabled{cursor:not-allowed;color:var(--el-disabled-text-color)}
.text-list-drag,.text-list-clear{display:inline-flex;align-items:center;justify-content:center;width:20px;height:24px;padding:0;border:0;border-radius:3px;background:transparent;color:var(--muted);flex-shrink:0}.text-list-drag{cursor:grab}.text-list-drag:active{cursor:grabbing}.text-list-drag:not(:disabled):hover,.text-list-clear:not(:disabled):hover{color:var(--accent-text)}.text-list-drag:disabled,.text-list-clear:disabled{cursor:not-allowed;color:var(--el-disabled-text-color)}
.text-list-card :deep(.el-input__prefix-inner){margin-right:2px}.text-list-card :deep(.el-input__suffix-inner){margin-left:2px}
@media(max-width:680px){.text-list-cards{grid-template-columns:minmax(0,1fr)}}
</style>
