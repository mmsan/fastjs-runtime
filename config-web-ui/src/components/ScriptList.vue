<script setup lang="ts">
import { useConfigI18n } from '../i18n'
const { t, ui, locale } = useConfigI18n()
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { ElButton, ElInput, ElTag } from 'element-plus'
import type { ScriptSummary } from '../api/contract'
import { ancestorKeys, buildScriptTree, flattenScriptTree, visibleTreeRows, type ScriptTreeRow } from '../state/tree'
const props = defineProps<{ items: ScriptSummary[]; selectedId: string | null; query: string; loading: boolean; hasMore: boolean; total: number; error: string }>()
const emit = defineEmits<{ query: [value: string]; select: [id: string]; openScript: [id: string]; more: []; retry: [] }>()
const scroller = ref<HTMLElement>();
const searchInput = ref<InstanceType<typeof ElInput>>(); const scrollTop = ref(0); const height = ref(560)
const collapsed = ref(new Set<string>()); const searchCollapsed = ref(new Set<string>()); const focusedKey = ref<string>()
const tree = computed(() => buildScriptTree(props.items, locale.value))
const activeCollapsed = computed(() => props.query.trim() ? searchCollapsed.value : collapsed.value)
const rows = computed(() => flattenScriptTree(tree.value, activeCollapsed.value))
const totalHeight = computed(() => { const last = rows.value.at(-1); return last ? last.top + last.height : 0 })
const visible = computed(() => visibleTreeRows(rows.value, scrollTop.value, height.value))
const treeId = useId()
function scriptRowId(id: string) { return `${treeId}-${encodeURIComponent(id)}` }
const activeDescendant = computed(() => !props.loading && !props.error && visible.value.some(row => row.script?.id === props.selectedId) && props.selectedId ? scriptRowId(props.selectedId) : undefined)
const stateText = { pending: '', disabled: '已停用', conflict: '有冲突', enabled: '' }
let observer: ResizeObserver | undefined
function setCollapsed(key: string, value: boolean) { const next = new Set(activeCollapsed.value); value ? next.add(key) : next.delete(key); if (props.query.trim()) searchCollapsed.value = next; else collapsed.value = next }
function toggle(row: ScriptTreeRow, event: MouseEvent) {
  focusedKey.value = row.key
  if (row.script && event.ctrlKey && event.button === 0) { event.preventDefault(); emit('openScript', row.script.id) }
  else if (row.script) emit('select', row.script.id)
  else setCollapsed(row.key, !!row.expanded)
}
function openSelectedAncestors() { if (!props.selectedId) return; const next = new Set(activeCollapsed.value); for (const key of ancestorKeys(tree.value, props.selectedId)) next.delete(key); if (props.query.trim()) searchCollapsed.value = next; else collapsed.value = next }
watch(() => props.query, () => { searchCollapsed.value = new Set(); if (scroller.value) scroller.value.scrollTop = 0; scrollTop.value = 0; focusedKey.value = undefined })
watch(() => props.selectedId, async () => {openSelectedAncestors();await nextTick();if(props.selectedId)await focusRow(rows.value.find(row=>row.script?.id===props.selectedId), document.activeElement !== searchInput.value?.input)})
watch(tree, async () => {
  openSelectedAncestors(); await nextTick()
  const selected = rows.value.find(row => row.script?.id === props.selectedId)
  if (selected) await focusRow(selected, false)
  else if (scrollTop.value > totalHeight.value) { scrollTop.value = 0; if (scroller.value) scroller.value.scrollTop = 0 }
})
function onScroll(event: Event) { const target = event.target as HTMLElement; scrollTop.value = target.scrollTop; height.value = target.clientHeight || 560 }
async function focusRow(row: ScriptTreeRow | undefined, moveFocus = true) {
  if (!row || !scroller.value) return
  focusedKey.value = row.key
  if (row.top < scrollTop.value) scroller.value.scrollTop = row.top
  else if (row.top + row.height > scrollTop.value + height.value) scroller.value.scrollTop = row.top + row.height - height.value
  scrollTop.value = scroller.value.scrollTop; await nextTick()
  if (!moveFocus) return
  const target = [...scroller.value.querySelectorAll<HTMLElement>('[data-tree-key]')].find(element => element.dataset.treeKey === row.key); target?.focus()
}
function searchKeydown(event: Event) {
  if (!(event instanceof KeyboardEvent) || !['ArrowUp', 'ArrowDown'].includes(event.key) || event.isComposing || event.keyCode === 229 || searchInput.value?.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || props.loading || props.error) return
  const files = rows.value.filter(row => row.script)
  const index = files.findIndex(row => row.script?.id === props.selectedId)
  const down = event.key === 'ArrowDown'
  const target = files[index < 0 ? (down ? 0 : files.length - 1) : Math.max(0, Math.min(files.length - 1, index + (down ? 1 : -1)))]
  if (!target?.script) return
  event.preventDefault()
  if (target.script.id === props.selectedId) void focusRow(target, false)
  else emit('select', target.script.id)
}
function keydown(event: KeyboardEvent, row: ScriptTreeRow) {
  const index = rows.value.findIndex(item => item.key === row.key)
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  if (event.key === 'ArrowDown') void focusRow(rows.value[index + 1])
  if (event.key === 'ArrowUp') void focusRow(rows.value[index - 1])
  if (event.key === 'Home') void focusRow(rows.value[0])
  if (event.key === 'End') void focusRow(rows.value.at(-1))
  if (event.key === 'ArrowRight') { if (!row.script && !row.expanded) setCollapsed(row.key, false); else if (!row.script) void focusRow(rows.value[index + 1]) }
  if (event.key === 'ArrowLeft') { if (!row.script && row.expanded) setCollapsed(row.key, true); else void focusRow(rows.value.find(item => item.key === row.parentKey)) }
}
function observe(element?: HTMLElement) { observer?.disconnect(); if (!element) return; height.value = element.clientHeight || 560; if (typeof ResizeObserver !== 'undefined') { observer = new ResizeObserver(entries => { height.value = entries[0]?.contentRect.height || 560 }); observer.observe(element) } }
watch(scroller, element => observe(element))
onMounted(() => observe(scroller.value)); onBeforeUnmount(() => observer?.disconnect())
function focusSearch() { searchInput.value?.focus() }
defineExpose({ focusSearch })
</script>
<template>
  <aside class="script-sidebar" :aria-label="t('脚本文件树')">
    <ElInput ref="searchInput" class="script-search" size="default" :model-value="query" :placeholder="t('搜索命令、文件名或 ID')" clearable :aria-label="t('搜索主命令、文件名或 ID')" :aria-controls="items.length && !error ? treeId : undefined" :aria-activedescendant="activeDescendant" @keydown="searchKeydown" @update:model-value="emit('query', $event)"><template #prefix><span class="search-icon">⌕</span></template></ElInput>
    <div v-if="error" class="list-empty" role="alert"><strong>{{ t("未能载入脚本") }}</strong><p>{{ ui(error) }}</p><ElButton size="small" @click="emit('retry')">{{ t("重新加载") }}</ElButton></div>
    <div v-else-if="loading && !items.length" class="list-empty" role="status"><span class="spinner"></span><p>{{ t("正在载入脚本…") }}</p></div>
    <div v-else-if="!items.length" class="list-empty"><span class="empty-symbol">⌕</span><strong>{{ query ? t('没有匹配的脚本') : t('这里还没有脚本') }}</strong><p>{{ query ? t('换个主命令、文件名或 ID 试试。') : t('主程序发现的脚本会出现在这里。') }}</p></div>
    <div v-else :id="treeId" ref="scroller" class="script-scroll tree-scroll" role="tree" :aria-label="t('已载入的脚本目录')" @scroll="onScroll">
      <div class="script-spacer" :style="{ height: `${totalHeight}px` }" role="presentation">
        <button v-for="row in visible" :key="row.key" :id="row.script ? scriptRowId(row.script.id) : undefined" class="tree-row" :class="[{ selected: row.script && selectedId === row.script.id, 'script-row': !!row.script, 'tree-folder': !row.script, 'tree-root': row.kind === 'root', 'tree-missing-path': row.missingPath }]" :style="{ top: `${row.top}px`, height: `${row.height}px`, paddingLeft: `${10 + row.depth * 14}px` }" role="treeitem" :aria-level="row.depth + 1" :aria-expanded="row.script ? undefined : row.expanded" :aria-selected="row.script ? selectedId === row.script.id : undefined" :aria-label="row.script ? ui(`${row.labelKey ? t(row.labelKey) : row.label}，${row.script.mainCommand}${row.missingPath ? '，未提供路径' : ''}${row.script.configurationState === 'needs-configuration' ? '，待配置必填项' : ''}`) : ui(`${row.labelKey ? t(row.labelKey) : row.label}，已载入 ${row.loadedCount} 个脚本`)" :data-tree-key="row.key" :data-script-id="row.script?.id" :title="row.script ? ui(`${row.path ?? '未提供路径'}\n${row.script.mainCommand}`) : row.path ?? (row.labelKey ? t(row.labelKey) : row.label)" @click="toggle(row, $event)" @keydown="keydown($event, row)">
          <span v-if="!row.script" class="tree-chevron" :class="{ expanded: row.expanded }" aria-hidden="true">›</span><span v-else class="tree-file-indent" aria-hidden="true"></span>
          <svg v-if="!row.script" class="tree-icon folder-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M2.5 5.2c0-.66.54-1.2 1.2-1.2h4l1.7 1.8h6.9c.66 0 1.2.54 1.2 1.2v8c0 .66-.54 1.2-1.2 1.2H3.7c-.66 0-1.2-.54-1.2-1.2z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.2"/></svg>
            <span class="tree-labels"><span :class="{ 'tree-file-name': !!row.script, 'tree-folder-name': !row.script }"><svg v-if="row.script" class="tree-icon file-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 2.5h6.4L15.5 7v10.5H5z" stroke="currentColor" stroke-width="1.2"/><path d="M11 2.8V7h4.2M7.5 11h5M7.5 13.7h3.5" stroke="currentColor" stroke-width="1.2"/></svg><span class="tree-label">{{ row.labelKey ? t(row.labelKey) : row.label }}</span></span><span v-if="row.script && row.showSubtitle" class="tree-subtitle"><ElTag v-if="row.script.configurationState === 'needs-configuration'" class="tree-state state-needs-configuration" size="small" type="warning" effect="plain" :title="t('必填配置尚未补齐，当前不能运行')">{{ t('待配置') }}</ElTag><ElTag v-if="row.script.configurationState === 'needs-adjustment'" class="tree-state state-needs-adjustment" size="small" type="warning" effect="plain" :title="t('恢复的配置需要在本机调整')">{{ t('待调整') }}</ElTag><ElTag v-if="stateText[row.script.state]" class="tree-state" :class="`state-${row.script.state}`" size="small" :type="row.script.state === 'conflict' ? 'danger' : row.script.state === 'pending' ? 'warning' : 'info'" effect="plain">{{ t(stateText[row.script.state]) }}</ElTag><span v-if="row.showCommand" class="tree-command">{{ row.script.mainCommand }}</span></span></span>
          <span v-if="!row.script" class="tree-count" :title="ui(`当前已载入 ${row.loadedCount} 个脚本`)">{{ row.loadedCount }}</span>
        </button>
      </div>
      <div v-if="hasMore" class="load-more"><ElButton size="small" :loading="loading" @click="emit('more')">{{ t("加载更多文件") }}</ElButton><p>{{ t("已载入 {loaded} / {total}，目录尚未全部载入", {loaded: items.length, total}) }}</p></div>
    </div>
  </aside>
</template>
