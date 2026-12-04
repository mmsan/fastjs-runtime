<script setup lang="ts">
import { useConfigI18n } from '../i18n'
const { t, ui } = useConfigI18n()
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { stringify } from 'yaml'
import { ElButton, ElInput, ElInputNumber, ElSwitch, ElTag } from 'element-plus'
import { isSecret, normalizeFieldType, type ConfigField, type JsonValue } from '../api/contract'
import { isMissingValue } from '../state/presence'
import { acceptSecretAutofill, acceptSecretPaste, needsSecretConfirmation, revokeSecretPaste, secretConfirmationError, changeSecretConfirmation, changeScalar, changeYaml, draftIsMissing, isComplex, resetDraft, restoreLastValid, type FieldDraft } from '../state/draft'
import TemporalInput from './TemporalInput.vue'
import FieldResetButton from './FieldResetButton.vue'
import TextListEditor from './TextListEditor.vue'
import type { ListPathPickerRequest } from '../state/path-picker'
const props = withDefaults(defineProps<{ field: ConfigField; draft: FieldDraft; disabled: boolean; editorAvailable: boolean; scriptId?: string; savedRevision?: string; disabledReason?: string; pickerAvailable?: boolean; pickerOpening?: boolean; synthetic?: boolean; secretSnapshotKnown?: boolean }>(), { pickerAvailable: false, pickerOpening: false, secretSnapshotKnown: true })
const emit = defineEmits<{ save: []; openEditor: [fieldKey: string]; pickPath: [fieldKey: string, request?: ListPathPickerRequest] }>()
const missing = computed(() => draftIsMissing(props.field, props.draft))
const requiredMissing = computed(() => props.field.required === true && missing.value)
const hasDefault = computed(() => isSecret(props.field.type) ? props.field.hasDefaultValue === true : !isMissingValue(props.field.defaultValue))
const describedBy = computed(() => [props.field.description ? `help-${props.field.key}` : '', requiredMissing.value ? `missing-${props.field.key}` : '', props.field.needsAdjustment ? `adjustment-${props.field.key}` : '', props.draft.error ? `error-${props.field.key}` : ''].filter(Boolean).join(' ') || undefined)
// Use only the host's stable script ID; missing-ID file references are never accounts.
const credentialAccount = computed(() => isSecret(props.field.type) && props.scriptId ? `${props.scriptId}:${props.field.key}` : '')
const credentialSection = computed(() => credentialAccount.value ? `section-fgt-${encodeURIComponent(credentialAccount.value)}` : '')
const usernameInput = ref<HTMLInputElement>()
const primaryInput = ref<{ input?: HTMLInputElement }>()
function credentialAutocomplete(role: 'username' | 'new-password') { return [credentialSection.value, role].filter(Boolean).join(' ') }
function checkCredentialAccount(): boolean {
  if (!credentialAccount.value || !usernameInput.value || usernameInput.value.value === credentialAccount.value) return true
  clearPasteEvidence()
  usernameInput.value.value = credentialAccount.value
  Object.assign(props.draft, { secretConfirmation: '', mode: 'unchanged', value: '', text: '', lastValid: '', lastValidText: '', error: '浏览器填入了其他账号，请选择此配置项的账号后重试。' })
  return false
}
function validateCredentialAccount(): boolean {
  if (!isSecret(props.field.type)) return true
  const input = primaryInput.value?.input
  const displayed = props.draft.mode === 'set' ? String(props.draft.value ?? '') : ''
  if (props.draft.mode !== 'set' && (!input || input.value === displayed)) return true
  if (!checkCredentialAccount()) return false
  // Native autofill can arrive without an input event. All save routes reconcile
  // the same browser-owned state before building the request.
  if (input && reconcileBrowserAutofill(input)) return !props.draft.error
  if (input && input.value !== displayed) {
    clearPasteEvidence()
    update(input.value)
    return false
  }
  return !props.draft.error
}
defineExpose({ validateCredentialAccount })
function submitSecret() {
  if (!props.disabled && checkCredentialAccount() && props.draft.mode === 'set' && !props.draft.error) emit('save')
}
const confirmingSecret = computed(() => needsSecretConfirmation(props.field, props.draft))
const compactField = computed(() => !isComplex(props.field))
const booleanField = computed(() => normalizeFieldType(props.field.type) === 'boolean')
const compactScalar = computed(() => compactField.value && !booleanField.value)
// A fixed placeholder represents presence only; it never enters the draft.
const secretPlaceholder = computed(() => isSecret(props.field.type) ? (props.secretSnapshotKnown && props.field.hasValue === true && props.draft.mode === 'unchanged' ? '••••••' : '') : undefined)
const pathTooltipDismissed = ref(false)
const clearTooltipDismissed = ref(false)
const yamlOnly = ref(false)
const listErrors = ref<Record<number, string>>({})
const listRenderKey = ref(0)
const temporal = computed(() => ['date', 'datetime', 'time'].includes(props.field.type))
const simpleListType = computed(() => /^list<(string|text|number|boolean|dir|file|date|datetime|time)>$/.exec(normalizeFieldType(props.field.declaredType ?? props.field.type) ?? '')?.[1])
const simpleList = computed(() => {
  const type = simpleListType.value
  return !!type && Array.isArray(props.draft.value) && props.draft.value.every(value => type === 'number' ? typeof value === 'number' && Number.isFinite(value) : type === 'boolean' ? typeof value === 'boolean' : typeof value === 'string')
})
const listValues = computed(() => Array.isArray(props.draft.value) ? props.draft.value : [])
watch(() => props.draft, () => { listErrors.value = {}; yamlOnly.value = false; listRenderKey.value++ })
// Observe the actual native edit on the primary input, before Element Plus emits
// update:model-value. A paste token lives for this event turn only. No timing,
// length or isTrusted-only heuristic grants an exemption. Native :autofill
// is browser-owned state, not a color/style guess.
let pasteCandidate: { input: HTMLInputElement; values: string[] } | undefined
let pendingSecretInput: { wholePaste: boolean; browserAutofill: boolean; value: string } | undefined
let autofillBlockedInput: HTMLInputElement | undefined
let pendingEditIntent: object | undefined
function clearPasteEvidence() {
  pasteCandidate = undefined; pendingSecretInput = undefined
  autofillBlockedInput = primaryInput.value?.input
  pendingEditIntent = undefined
  revokeSecretPaste(props.draft)
}
function primarySecretInput(event: Event): HTMLInputElement | undefined {
  return isSecret(props.field.type) && event.target instanceof HTMLInputElement && event.target.id === `field-${props.field.key}` ? event.target : undefined
}
function invalidateSecretEdit(event: Event) {
  const input = primarySecretInput(event)
  if (!input) return
  pendingSecretInput = undefined
  autofillBlockedInput = input
  const intent = {}
  pendingEditIntent = intent
  setTimeout(() => { if (pendingEditIntent === intent) pendingEditIntent = undefined }, 0)
  if (!(event instanceof InputEvent && event.inputType === 'insertFromPaste')) pasteCandidate = undefined
  revokeSecretPaste(props.draft)
  props.draft.secretConfirmation = ''
  props.draft.error = secretConfirmationError(props.field, props.draft)
}
function isBrowserAutofilled(input: HTMLInputElement): boolean {
  // Query separately: an unsupported selector must not disable the fallback.
  for (const selector of [':autofill', ':-webkit-autofill']) {
    try { if (input.matches(selector)) return true } catch { /* Unsupported engine. */ }
  }
  return false
}
function reconcileBrowserAutofill(input: HTMLInputElement): boolean {
  const matched = isBrowserAutofilled(input)
  if (!matched) { if (autofillBlockedInput === input) autofillBlockedInput = undefined; return false }
  if (autofillBlockedInput === input || props.disabled || !input.value || !checkCredentialAccount()) return false
  if (props.draft.mode !== 'set' || props.draft.value !== input.value) changeScalar(props.field, props.draft, input.value)
  acceptSecretAutofill(props.field, props.draft)
  return true
}
function observeAutofillState(event: Event) {
  const input = primarySecretInput(event)
  if (!input || !event.isTrusted) return
  // Animation is only a wake-up signal; selector and edit guard remain mandatory.
  reconcileBrowserAutofill(input)
}
function observePaste(event: ClipboardEvent) {
  const input = primarySecretInput(event)
  if (!input) return
  clearPasteEvidence()
  invalidateSecretEdit(event)
  if (props.disabled || !event.isTrusted || !event.clipboardData || !checkCredentialAccount()) return
  const fullSelection = input.selectionStart === 0 && input.selectionEnd === input.value.length
  if (input.value !== '' && !fullSelection) return
  const text = event.clipboardData.getData('text/plain')
  // Compare only exact known native results; never rewrite the actual password.
  // HTML value sanitization removes CR/LF. Chromium's insertion path removes
  // trailing CR/LF, then folds internal CRLF pairs and lone CR/LF into spaces.
  const values = [text.replace(/[\r\n]/g, ''), text.replace(/[\r\n]+$/, '').replace(/\r\n|[\r\n]/g, ' ')]
  if (!values.some(value => value !== '')) return
  const candidate = { input, values }
  pasteCandidate = candidate
  setTimeout(() => { if (pasteCandidate === candidate) pasteCandidate = undefined }, 0)
}
function observeSecretInput(event: Event) {
  const input = primarySecretInput(event)
  if (!input) return
  const wholePaste = !!(event.isTrusted && event instanceof InputEvent && event.inputType === 'insertFromPaste' && !event.isComposing && pasteCandidate?.input === input && pasteCandidate.values.includes(input.value))
  pasteCandidate = undefined
  const matched = isBrowserAutofilled(input)
  // Chrome's password-manager input has no editing inputType. Explicit editing
  // input types (including replacement/undo/IME) must not revive stale autofill.
  const browserAutofill = event.isTrusted && matched && !pendingEditIntent && !(event instanceof InputEvent && (event.inputType || event.isComposing))
  pendingEditIntent = undefined
  autofillBlockedInput = matched && !browserAutofill ? input : undefined
  const token = { wholePaste, browserAutofill, value: input.value }
  pendingSecretInput = token
  setTimeout(() => { if (pendingSecretInput === token) pendingSecretInput = undefined }, 0)
  revokeSecretPaste(props.draft)
  // Unknown/programmatic input, drop, IME and undo still require confirmation.
  if (!wholePaste && !browserAutofill) {
    props.draft.secretConfirmation = ''
    props.draft.error = secretConfirmationError(props.field, props.draft) || props.draft.error
  }
  // Element Plus does not emit a model update when the value is unchanged.
  if (props.draft.value === input.value && !props.disabled && checkCredentialAccount()) {
    if (wholePaste) acceptSecretPaste(props.field, props.draft)
    else if (browserAutofill) acceptSecretAutofill(props.field, props.draft)
  }
}
watch(() => [props.draft, props.scriptId, props.field.key, props.savedRevision, props.disabled], (_, previous) => {
  if (previous?.[0] && typeof previous[0] === 'object') revokeSecretPaste(previous[0] as FieldDraft)
  clearPasteEvidence()
  if (isSecret(props.field.type)) props.draft.error = secretConfirmationError(props.field, props.draft) || props.draft.error
}, { flush: 'sync' })
onBeforeUnmount(clearPasteEvidence)
function update(value: string | number | boolean | undefined | null) {
  const wholePaste = pendingSecretInput?.wholePaste === true && pendingSecretInput.value === value
  const browserAutofill = pendingSecretInput?.browserAutofill === true && pendingSecretInput.value === value
  pendingSecretInput = undefined
  if (props.disabled || !checkCredentialAccount()) return
  if (isSecret(props.field.type) && value === '') { clearPasteEvidence(); Object.assign(props.draft, { secretConfirmation: '', mode: 'unchanged', value: '', text: '', lastValid: '', lastValidText: '', error: '' }); return }
  // Clearing a numeric control is invalid; it must never silently become zero.
  changeScalar(props.field, props.draft, value ?? '')
  if (wholePaste) acceptSecretPaste(props.field, props.draft)
  else if (browserAutofill) acceptSecretAutofill(props.field, props.draft)
}
function confirmSecret(value: string) {
  if (!props.disabled && checkCredentialAccount()) changeSecretConfirmation(props.field, props.draft, value)
}
function reset() {
  if (props.disabled) return
  listErrors.value = {}; listRenderKey.value++
  clearPasteEvidence()
  resetDraft(props.field, props.draft)
}
function yaml(text: string) { if (!props.disabled) changeYaml(props.field, props.draft, text) }
function restore() { if (!props.disabled) { listErrors.value = {}; listRenderKey.value++; restoreLastValid(props.draft) } }
function setListError(error: string) { if (props.disabled) return; listErrors.value = error ? { 0: error } : {}; props.draft.error = error; if (error) props.draft.mode = 'set' }
function setList(values: JsonValue[]) {
  if (props.disabled) return
  changeYaml(props.field, props.draft, stringify(values))
  if (Object.keys(listErrors.value).length) props.draft.error = Object.values(listErrors.value).join('；')
}
function updateItem(index: number, value: string | number | boolean | null | undefined) {
  if (props.disabled) return
  if (simpleListType.value === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
    listErrors.value[index] = `第 ${index + 1} 项：请输入有效数字`; props.draft.mode = 'set'; props.draft.error = Object.values(listErrors.value).join('；'); return
  }
  delete listErrors.value[index]
  const values = [...listValues.value]; values[index] = value ?? ''; setList(values)
}
function addItem() {
  if (props.disabled || props.draft.error) return
  setList([...listValues.value, simpleListType.value === 'number' ? 0 : simpleListType.value === 'boolean' ? false : ''])
}
function removeItem(index: number) { if (!props.disabled && !props.draft.error) setList(listValues.value.filter((_, i) => i !== index)) }
function switchToYaml() { if (!props.disabled && !Object.keys(listErrors.value).length) yamlOnly.value = true }
function pickPath() { if (!props.disabled && props.pickerAvailable && !props.pickerOpening) emit('pickPath', props.field.key) }
function openEditor() { if (!props.disabled && props.editorAvailable) emit('openEditor', props.field.key) }
</script>
<template>
  <section class="field-card" :class="{ 'field-invalid': draft.error, 'field-missing': requiredMissing, 'compact-scalar': compactField }" tabindex="-1" :data-field="field.key" :data-field-type="field.type">
    <div class="field-heading">
      <label :for="`field-${field.key}`">{{ field.label }} <template v-if="field.required"><span class="required" aria-hidden="true">*</span><span class="visually-hidden">{{ t("（必填）") }}</span></template></label>
      <p v-if="field.description" class="field-description" :id="`help-${field.key}`">{{ field.description }}</p>
      <div class="field-meta">
        <ElTag v-if="draft.mode === 'reset'" size="small" type="warning" effect="plain">{{ isSecret(field.type) ? t('待清除凭据') : t('待恢复默认') }}</ElTag>
        <ElTag v-else-if="draft.mode === 'set'" size="small" type="warning" effect="plain">{{ t("已修改") }}</ElTag>
        <span v-else class="value-origin">{{ missing ? t('尚未设置') : isSecret(field.type) ? (field.hasValue ? t('已保存凭据') : t('默认凭据')) : field.hasOverride ? t('自定义值') : t('默认值') }}</span>
        <FieldResetButton v-if="!compactField" :field-key="field.key" :label="field.label" :disabled="disabled" @reset="reset" />
      </div>
    </div>
    <p v-if="field.needsAdjustment" class="required-warning" :id="`adjustment-${field.key}`" role="status">{{ t("恢复值需要在本机检查并重新设置或恢复默认。调整完成前不能运行。") }}</p>
    <p v-if="requiredMissing" class="required-warning" :id="`missing-${field.key}`" role="status">{{ t("必填项尚未配置。可先保存，补齐后才能运行。") }}</p>
    <p v-else-if="field.required && hasDefault && !field.hasOverride && draft.mode !== 'set'" class="secret-note required-default">{{ t("已有默认值，可满足此必填项。") }}</p>
    <div v-if="simpleListType && (simpleList || missing)" class="list-card-editor">
      <TextListEditor :key="listRenderKey" :model-value="listValues as (string | number | boolean)[]" :item-type="simpleListType" :disabled="disabled" :label="field.label" :field-id="`field-${field.key}`" :required="field.required" :described-by="describedBy" :picker-available="pickerAvailable" :picker-opening="pickerOpening" @pick-path="request => emit('pickPath', field.key, request)" @invalid="setListError" @update:model-value="setList"/>
      <div v-if="draft.error" class="parse-error" :id="`error-${field.key}`" role="alert"><span>{{ t("无法保存：{error}", {error: ui(draft.error)}) }}</span><ElButton text type="danger" size="small" :disabled="disabled" @click="restore">{{ t("恢复最近有效值") }}</ElButton></div>
    </div>
    <div v-else-if="isComplex(field)" class="yaml-area">
      <div class="yaml-toolbar"><span>{{ simpleList && !yamlOnly ? t('列表') : 'YAML' }} · {{ field.key }}</span><div><ElButton v-if="simpleList && !yamlOnly" text size="small" :disabled="disabled || !!draft.error" @click="switchToYaml">{{ t("编辑完整 YAML") }}</ElButton><ElButton v-else-if="simpleList && !draft.error" text size="small" :disabled="disabled" @click="yamlOnly = false">{{ t("逐项编辑") }}</ElButton><ElButton text size="small" :title="t('打开主程序中当前已保存的配置；本页未保存草稿不会传给外部编辑器')" :disabled="disabled || !editorAvailable" @click="openEditor">{{ t("在外部编辑器打开 ↗") }}</ElButton></div></div>
      <div v-if="simpleList && !yamlOnly" class="list-editor" :id="`field-${field.key}`">
        <p v-if="!listValues.length" class="list-empty">{{ t("列表为空") }}</p>
        <div v-for="(item, index) in listValues" :key="`${listRenderKey}:${index}`" class="list-item">
          <span class="list-index">{{ index + 1 }}</span>
          <ElInputNumber :min="-Infinity" :max="Infinity" v-if="simpleListType === 'number'" :model-value="item as number" :disabled="disabled" :aria-label="ui(`${field.label} 第 ${index + 1} 项`)" controls-position="right" @update:model-value="value => updateItem(index, value)" />
          <ElSwitch v-else-if="simpleListType === 'boolean'" :model-value="item as boolean" :disabled="disabled" :aria-label="ui(`${field.label} 第 ${index + 1} 项`)" @update:model-value="value => updateItem(index, value)" />
          <ElInput v-else :model-value="String(item)" :disabled="disabled" :aria-label="ui(`${field.label} 第 ${index + 1} 项`)" @update:model-value="value => updateItem(index, value)" />
          <ElButton :tabindex="-1" text type="danger" size="small" :disabled="disabled || !!draft.error" :aria-label="ui(`删除${field.label}第 ${index + 1} 项`)" @click="removeItem(index)">{{ t("删除") }}</ElButton>
        </div>
        <ElButton size="small" :disabled="disabled || !!draft.error" @click="addItem">{{ t("添加一项") }}</ElButton>
      </div>
      <textarea v-else :id="`field-${field.key}`" :value="draft.text" :disabled="disabled" spellcheck="false" autocapitalize="off" autocomplete="off" :aria-describedby="describedBy" :aria-required="field.required || undefined" :aria-invalid="!!draft.error" :rows="Math.min(16, Math.max(5, draft.text.split('\n').length))" @input="yaml(($event.target as HTMLTextAreaElement).value)"></textarea>
      <div v-if="draft.error" class="parse-error" :id="`error-${field.key}`" role="alert"><span>{{ t("无法保存：{error}", {error: ui(draft.error)}) }}</span><ElButton text type="danger" size="small" :disabled="disabled" @click="restore">{{ t("恢复最近有效值") }}</ElButton></div>
      <div v-else class="yaml-status"><span class="status-dot" :class="{ modified: missing }"></span>{{ missing ? t('尚未设置有效值') : t('格式有效') }} <span>{{ t("主程序会在保存时再次验证") }}</span></div>
    </div>
    <div v-else-if="booleanField" class="switch-control compact-field-control"><ElSwitch :id="`field-${field.key}`" :model-value="Boolean(draft.value)" :disabled="disabled" :aria-label="field.label" :aria-describedby="describedBy" :aria-required="field.required || undefined" @update:model-value="update" /><span>{{ missing ? t('尚未设置') : draft.value ? t('开启') : t('关闭') }}</span><ElButton v-if="missing" text size="small" :disabled="disabled" @click="update(false)">{{ t("设为关闭") }}</ElButton><FieldResetButton :field-key="field.key" :label="field.label" :disabled="disabled" @reset="reset" /></div>
    <div v-else-if="field.type === 'number'" class="number-control compact-field-control"><div class="scalar-control-frame" :class="{ 'is-disabled': disabled }"><FieldResetButton :field-key="field.key" :label="field.label" :disabled="disabled" @reset="reset" /><ElInputNumber :min="-Infinity" :max="Infinity" :id="`field-${field.key}`" :model-value="typeof draft.value === 'number' ? draft.value : undefined" :disabled="disabled" controls-position="right" :aria-label="field.label" :aria-describedby="describedBy" :aria-required="field.required || undefined" :aria-invalid="!!draft.error" @update:model-value="update" /></div></div>
    <TemporalInput v-else-if="temporal" class="compact-field-control" :key="listRenderKey" :id="`field-${field.key}`" :value="String(draft.value ?? '')" :type="field.type as 'date' | 'time' | 'datetime'" :disabled="disabled" :label="field.label" :described-by="describedBy" :required="field.required" :error="draft.error" @update="update"><template #suffix><FieldResetButton :field-key="field.key" :label="field.label" :disabled="disabled" @reset="reset" /></template></TemporalInput>
    <component :is="isSecret(field.type) ? 'form' : 'div'" v-else :key="isSecret(field.type) ? `${credentialAccount}:${savedRevision ?? ''}` : undefined" class="text-control" :class="{ 'compact-field-control': compactScalar }" :id="credentialAccount ? `credential-${credentialAccount}` : undefined" :name="credentialAccount ? `credential-${credentialAccount}` : undefined" :method="isSecret(field.type) ? 'post' : undefined" @submit.prevent="submitSecret">
      <div class="scalar-input-row" @paste.capture="observePaste" @beforeinput.capture="invalidateSecretEdit" @input.capture="observeSecretInput" @change.capture="observeAutofillState" @focusin.capture="observeAutofillState" @animationstart.capture="observeAutofillState" @compositionstart.capture="invalidateSecretEdit" @drop.capture="invalidateSecretEdit" :class="{ 'scalar-control-frame': compactScalar, 'is-disabled': disabled }">
        <ElInput ref="primaryInput" :id="`field-${field.key}`" :model-value="isSecret(field.type) && draft.mode !== 'set' ? '' : String(draft.value ?? '')" :disabled="disabled" :type="isSecret(field.type) ? 'password' : 'text'" :name="isSecret(field.type) ? `password-${credentialAccount || field.key}` : undefined" :autocomplete="isSecret(field.type) ? credentialAutocomplete('new-password') : 'off'" :placeholder="secretPlaceholder" :aria-describedby="describedBy" :aria-required="field.required || undefined" :aria-invalid="!!draft.error" @update:model-value="update">
          <template v-if="field.type === 'file' || field.type === 'dir'" #suffix>
            <span class="field-reset-control path-picker-control" :data-dismissed="pathTooltipDismissed" @mouseenter="pathTooltipDismissed = false" @focusin="pathTooltipDismissed = false" @keydown.esc.stop.prevent="pathTooltipDismissed = true">
              <button type="button" tabindex="-1" class="path-picker-button" :disabled="disabled || !pickerAvailable || pickerOpening" :aria-busy="pickerOpening" :aria-label="field.type === 'dir' ? t('选择目录') : t('选择文件')" :aria-describedby="`path-tip-${field.key}`" @click="pickPath">
                <span v-if="pickerOpening" class="spinner small" aria-hidden="true"></span>
                <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9v3M3 7v13h16l3-10H7L4 20"/></svg>
              </button>
              <span class="field-reset-tooltip" :id="`path-tip-${field.key}`" role="tooltip">{{ !pickerAvailable ? t('主程序暂未提供选择器，可手动输入路径') : field.type === 'dir' ? t('选择目录') : t('选择文件') }}</span>
            </span>
          </template>
        </ElInput>
        <span v-if="isSecret(field.type)" class="field-reset-control credential-clear-control" :data-dismissed="clearTooltipDismissed" @mouseenter="clearTooltipDismissed = false" @focusin="clearTooltipDismissed = false" @keydown.esc.stop.prevent="clearTooltipDismissed = true">
          <ElButton :tabindex="-1" class="credential-clear-button" text size="small" :disabled="disabled" :aria-label="ui(`${field.label}：清除已保存凭据`)" :aria-describedby="`clear-tip-${field.key}`" @click="reset">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="5.7"/><path d="m6 6 4 4m0-4-4 4"/></svg>
          </ElButton>
          <span class="field-reset-tooltip" :id="`clear-tip-${field.key}`" role="tooltip">{{ t("清除") }}</span>
        </span>
        <FieldResetButton v-if="compactScalar && !isSecret(field.type)" :field-key="field.key" :label="field.label" :disabled="disabled" @reset="reset" />
      </div>
      <div v-if="confirmingSecret" class="secret-confirmation">
        <label :for="`confirm-${field.key}`">{{ t('再次输入{label}', { label: field.label }) }}</label>
        <ElInput :id="`confirm-${field.key}`" :model-value="draft.secretConfirmation ?? ''" :disabled="disabled" type="password" :name="`confirm-password-${credentialAccount || field.key}`" :autocomplete="credentialAutocomplete('new-password')" :placeholder="t('请再次输入以确认。')" :aria-describedby="draft.error ? `error-${field.key}` : undefined" :aria-required="true" :aria-invalid="!!draft.error" @update:model-value="confirmSecret" />
      </div>
      <input v-if="credentialAccount" ref="usernameInput" class="credential-username" type="text" name="username" :id="`username-${credentialAccount}`" :value="credentialAccount" :autocomplete="credentialAutocomplete('username')" :disabled="disabled" readonly tabindex="-1" aria-hidden="true" />
      <button v-if="isSecret(field.type)" class="credential-submit" type="submit" tabindex="-1" aria-hidden="true" :disabled="disabled || draft.mode !== 'set' || !!draft.error">{{ t('保存配置') }}</button>
      <p v-if="isSecret(field.type)" class="secret-note">{{ draft.mode === 'reset' ? (hasDefault ? t('保存后将清除自定义凭据并恢复默认凭据。') : t('保存后将清除已存凭据，此项将未设置。')) : draft.mode === 'set' ? t('保存后将替换凭据；页面不会再显示此值。') : t('已存凭据不会传到此页面。') }}</p>
    </component>
    <p v-if="draft.error && !isComplex(field)" class="parse-error" :id="`error-${field.key}`" role="alert">{{ ui(draft.error) }}</p>
    <p v-if="disabledReason" class="secret-note">{{ ui(disabledReason) }}</p>
  </section>
</template>
<style scoped>
.scalar-input-row, .list-item { display: flex; align-items: center; gap: 8px; }
.scalar-input-row > .el-input { flex: 1; min-width: 0; }
.credential-username, .credential-submit { display: none; }
/* No visual animation; wake up when the browser marks a silently filled input. */
@keyframes secret-autofill { from { opacity: 1; } to { opacity: 1; } }
.scalar-input-row :deep(input:autofill) { animation-name: secret-autofill; animation-duration: 1ms; }
.scalar-input-row :deep(input:-webkit-autofill) { animation-name: secret-autofill; animation-duration: 1ms; }
.secret-confirmation { display: grid; gap: 6px; margin-top: 12px; }
.secret-confirmation > label { color: var(--el-text-color-secondary); font-size: 13px; }
.list-editor { padding: 12px; display: grid; gap: 10px; }
.list-item > .el-input { flex: 1; min-width: 0; }
.list-index { color: var(--el-text-color-secondary); width: 24px; flex: 0 0 24px; }
.list-empty { margin: 0; color: var(--el-text-color-secondary); font-size: 13px; }
.list-editor > .el-button { justify-self: start; }
.number-control :deep(.el-input-number) { width: min(100%, 240px); }
@media (max-width: 620px) { .scalar-input-row { flex-wrap: wrap; } .scalar-input-row > .el-input { flex-basis: 100%; } }
</style>
