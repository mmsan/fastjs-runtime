<script setup lang="ts">
import { useConfigI18n } from '../i18n'
const { ui } = useConfigI18n()
import { computed, nextTick, ref, watch } from 'vue'
import { ElDatePicker, ElInput, ElTimePicker } from 'element-plus'
import { validateValue } from '../state/draft'
const props = defineProps<{ value: string; type: 'date' | 'time' | 'datetime'; disabled: boolean; id: string; label: string; required?: boolean; describedBy?: string; error?: string | boolean }>()
const emit = defineEmits<{ update: [value: string] }>()
const validationField = computed(() => ({ key: props.id, label: props.label, type: props.type, hasOverride: false }))
const invalid = (value: string) => validateValue(validationField.value, value)
// Keep saved precision and offsets out of the simple display without rewriting
// untouched values. Date objects are disposable wall-clock picker views only.
const text = ref(props.value)
const typing = ref(false)
const typedText = ref('')
let typingOffset = ''
const fallbackFocus = ref(false)
const renderKey = ref(0)
let textCommit = false
let pendingPick: string | undefined
const partsOf = (value: string) => /^(?:(\d{4}-\d{2}-\d{2})T)?(\d{2}:\d{2})(:\d{2})?(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})?$/.exec(value)
let retainedOffset = partsOf(props.value)?.[5] ?? ''
function pickerDate(value: string): Date | null {
  if (!value || invalid(value)) return null
  const parts = partsOf(value)
  const [year, month, day] = (props.type === 'date' ? value : parts?.[1] ?? '2000-01-01').split('-').map(Number)
  // Day.js startOf('month') turns 0001–0099 into 1901–1999 even when
  // its initial Date uses setFullYear. Never open that unsafe calendar.
  if (year < 100) return null
  const [hour, minute, second] = props.type === 'date' ? [0, 0, 0] : `${parts?.[2]}${parts?.[3] ?? ':00'}`.split(':').map(Number)
  const date = new Date(0)
  date.setFullYear(year, month - 1, day)
  date.setHours(hour, minute, second, 0)
  // Local DST gaps must not silently normalize valid wall-clock strings.
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day && date.getHours() === hour && date.getMinutes() === minute && date.getSeconds() === second ? date : null
}
const model = computed(() => pickerDate(text.value))
const fallback = computed(() => fallbackFocus.value || (!typing.value && !!text.value && !model.value))
const fallbackNote = computed(() => /^00\d{2}-/.test(text.value) && !invalid(text.value)
  ? '此年份超出选择器的可靠范围，请直接输入。'
  : !invalid(text.value) ? '此值无法由本地选择器无损显示，请直接输入。' : '')
const timeFormat = 'HH:mm:ss'
const format = computed(() => props.type === 'date' ? 'YYYY-MM-DD' : props.type === 'time' ? timeFormat : `YYYY-MM-DD ${timeFormat}`)
const placeholder = format
function display(value: string): string {
  if (!value || invalid(value) || props.type === 'date') return value
  const parts = partsOf(value)!
  return `${props.type === 'datetime' ? `${parts[1]} ` : ''}${parts[2]}${parts[3] ?? ':00'}`
}
const fallbackText = computed(() => typing.value ? typedText.value : display(text.value))
function editedValue(value: string): string {
  const canonical = props.type === 'datetime' ? value.replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T') : value
  // Validate before normalizing: incomplete/invalid typing must remain visible
  // and block saving, never become a different valid date via native parsing.
  if (!canonical || invalid(canonical) || props.type === 'date') return canonical
  const parts = partsOf(canonical)!
  const time = `${parts[2]}${parts[3] ?? ':00'}`
  return props.type === 'time' ? time : `${parts[1]}T${time}${parts[5] ?? typingOffset}`
}
watch(() => props.value, value => {
  // Keep timezone context across an invalid intermediate edit, even after blur.
  // An explicit clear or externally supplied valid value replaces that context.
  if (!value || !invalid(value)) retainedOffset = partsOf(value)?.[5] ?? ''
  if (!typing.value && !fallbackFocus.value) text.value = value
})
function update(value: string) { if (!props.disabled) emit('update', value) }
function guardText() {
  if (!typing.value) return
  // Native blur/change/Enter parsing can normalize invalid dates or discard
  // precision/offsets. The raw typed string must win over those emissions.
  textCommit = true
  nextTick(() => { textCommit = false })
}
function typeText(value: string) {
  if (props.disabled) return
  const unchangedDisplay = !typing.value && value === display(props.value)
  if (!typing.value) typingOffset = partsOf(props.value)?.[5] ?? retainedOffset
  if (fallback.value) fallbackFocus.value = true
  typing.value = true; typedText.value = value; pendingPick = undefined
  if (!unchangedDisplay) update(editedValue(value))
}
function input(event: Event) {
  const target = event.target as HTMLInputElement
  if (target.tagName === 'INPUT') typeText(target.value)
}
function finishText() {
  if (!typing.value && !fallbackFocus.value) return
  guardText()
  nextTick(() => {
    typing.value = false; fallbackFocus.value = false; pendingPick = undefined
    text.value = props.value
    // Rebuild only after a text commit to discard stale native parse/cancel state.
    renderKey.value++
  })
}
function keydown(event: Event) {
  if (!('key' in event)) return
  if (event.key === 'Enter' || event.key === 'Escape' || event.key === 'Tab') guardText()
  if (event.key === 'Enter' || event.key === 'Escape') finishText()
}
function visibility(visible: boolean) {
  if (!visible) {
    finishText()
    nextTick(() => { pendingPick = undefined })
  }
}
function pick(value: unknown) {
  if (props.disabled || textCommit) return
  let next = ''
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    const pad = (number: number, length = 2) => String(number).padStart(length, '0')
    const date = `${pad(value.getFullYear(), 4)}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
    const parts = partsOf(props.value)
    const time = `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`
    next = props.type === 'date' ? date : props.type === 'time' ? time : `${date}T${time}${parts?.[5] ?? ''}`
  } else if (value !== null && value !== undefined && value !== '') return
  typing.value = false
  pendingPick = next; text.value = next
}
function commitPick() {
  if (props.disabled || textCommit || pendingPick === undefined) return
  // Opening/confirming an unchanged picker must not erase hidden precision.
  if (display(pendingPick) !== display(props.value)) update(pendingPick)
  else text.value = props.value
  pendingPick = undefined
}
const disabledDate = (date: Date) => date.getFullYear() < 100 || date.getFullYear() > 9999
function syncInputA11y(element: HTMLElement) {
  // Element Plus forwards aria-label, but not these attributes, to its input.
  const input = element.querySelector('input')
  if (!input) return
  for (const [name, value] of Object.entries({ 'aria-describedby': props.describedBy, 'aria-required': props.required ? 'true' : undefined, 'aria-invalid': String(!!props.error) })) {
    if (value === undefined) input.removeAttribute(name)
    else input.setAttribute(name, value)
  }
}
const vInputA11y = { mounted: syncInputA11y, updated: syncInputA11y }
</script>
<template>
  <div v-input-a11y class="temporal-control">
    <div :class="{ 'scalar-control-frame': !!$slots.suffix, 'is-disabled': disabled }">
      <ElInput v-if="fallback" :id="id" :model-value="fallbackText" :disabled="disabled" :placeholder="placeholder" :aria-label="label" :aria-describedby="describedBy" :aria-required="required || undefined" :aria-invalid="!!error" @focus="fallbackFocus = true" @blur="finishText" @update:model-value="typeText" @keydown.capture="keydown" />
    <div v-else class="native-temporal-control" @input.capture="input" @change.capture="finishText" @keydown.capture="keydown">
      <component :is="type === 'time' ? ElTimePicker : ElDatePicker" :key="renderKey" :id="id" :type="type === 'datetime' ? 'datetime' : 'date'" :model-value="model" :format="format" date-format="YYYY-MM-DD" :time-format="timeFormat" :disabled-date="disabledDate" :disabled="disabled" :save-on-blur="false" :placeholder="placeholder" :aria-label="label" :aria-describedby="describedBy" :aria-required="required || undefined" :aria-invalid="!!error" @blur="finishText" @visible-change="visibility" @update:model-value="pick" @change="commitPick" />
    </div>
      <slot name="suffix" />
    </div>
    <p v-if="fallback && fallbackNote" class="secret-note">{{ ui(fallbackNote) }}</p>
  </div>
</template>
<style scoped>
.native-temporal-control :deep(.el-date-editor.el-input) { width: 100%; }
</style>
