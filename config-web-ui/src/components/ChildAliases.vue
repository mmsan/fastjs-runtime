<script setup lang="ts">
import { useConfigI18n } from '../i18n'
const { t, ui } = useConfigI18n()
import { computed, ref, watch } from 'vue'
import { ElButton, ElInput } from 'element-plus'
import { filterChildAliases, type ChildAliasDraft } from '../state/child-aliases'
const props = defineProps<{ drafts: ChildAliasDraft[]; disabled: boolean }>()
const query = ref(''); const page = ref(1); const pageSize = 20
const matches = computed(() => filterChildAliases(props.drafts, query.value))
const pages = computed(() => Math.max(1, Math.ceil(matches.value.length / pageSize)))
const visible = computed(() => matches.value.slice((page.value - 1) * pageSize, page.value * pageSize))
watch(query, () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count) })
</script>
<template>
  <section v-if="drafts.length" class="child-aliases" :aria-label="t('子命令别名')">
    <div class="section-heading"><h2>{{ t("子命令别名") }}</h2></div>
    <div class="child-alias-content settings-group">
    <div class="child-alias-intro">
    <p class="child-alias-description">{{ t("仅修改显示与搜索名称，原始子命令和调用标识保持不变。留空恢复原名。") }}</p>
    <ElInput v-model="query" class="child-alias-search" size="default" :aria-label="t('搜索当前脚本的子命令原名或别名')" :placeholder="t('搜索当前脚本的子命令原名或别名')" clearable :disabled="disabled"><template #prefix><svg class="child-alias-search-icon" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true" focusable="false"><circle cx="6.75" cy="6.75" r="4.5" stroke="currentColor" stroke-width="1.5"/><path d="m10.1 10.1 3.4 3.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></template></ElInput>
    </div>
    <div class="child-alias-table-wrap">
      <table class="child-alias-table"><thead><tr><th scope="col">{{ t("原始子命令名") }}</th><th scope="col">{{ t("显示别名") }}</th></tr></thead><tbody>
        <tr v-for="item in visible" :key="item.selector" :data-child-selector="item.selector"><td><span :title="item.sourceName">{{ item.sourceName }}</span></td><td><ElInput size="small" v-model="item.value" :aria-label="ui(`${item.sourceName} 的别名`)" :disabled="disabled" :placeholder="t('使用原名')" maxlength="8192" clearable /></td></tr>
      </tbody></table>
      <p v-if="!matches.length" class="child-alias-empty">{{ t("没有匹配的子命令。试试原名或已设置的别名。") }}</p>
    </div>
    <div class="child-alias-pagination"><span>{{ query.trim() ? ui(`匹配 ${matches.length} / ${drafts.length} 项`) : ui(`共 ${drafts.length} 项`) }}<template v-if="pages > 1"> · {{ t("第 {page} / {pages} 页", {page, pages}) }}</template></span><div v-if="pages > 1"><ElButton size="small" :disabled="page === 1" @click="page--">{{ t("上一页") }}</ElButton><ElButton size="small" :disabled="page === pages" @click="page++">{{ t("下一页") }}</ElButton></div></div>
    </div>
  </section>
</template>
