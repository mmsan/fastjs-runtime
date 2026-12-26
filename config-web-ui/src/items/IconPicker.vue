<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ElButton,
  ElColorPicker,
  ElDialog,
  ElEmpty,
  ElIcon,
  ElImage,
  ElInput,
  ElMessage,
  ElRadioButton,
  ElRadioGroup,
  ElScrollbar,
  ElTabPane,
  ElTabs,
  ElText,
  ElUpload,
  type UploadFile,
} from 'element-plus'
import { Check, Search, Upload } from '@element-plus/icons-vue'
import ItemIcon from './ItemIcon.vue'
import { categories, colors, builtIns, labels, searchIndex } from './icons'
import type { Change, CustomIcon } from './model'
import { useConfigI18n } from '../i18n'

const props = defineProps<{ images: Map<string, CustomIcon>; change: Change; locked: boolean }>()
const emit = defineEmits<{ select: [id: string, icon: string, color: string] }>()
const { locale } = useConfigI18n()
const t = (zh: string, en: string) => (locale.value.startsWith('zh') ? zh : en)
const defaultColor = colors[0]
const groups = [...Object.keys(categories), '全部']
const english: Record<string, string> = {
  常用: 'Common',
  工具: 'Tools',
  数码: 'Digital',
  办公: 'Office',
  生活: 'Home',
  食品: 'Food',
  全部: 'All',
}
const page = ref('built'),
  group = ref('常用'),
  opened = ref(false),
  query = ref('')
const chosen = ref('Box'),
  color = ref(colors[0]),
  busy = ref(0)
const scroll = ref<InstanceType<typeof ElScrollbar>>(),
  uploader = ref<InstanceType<typeof ElUpload>>()
let generation = 0,
  queue = Promise.resolve(),
  itemId = ''
interface Entry {
  key: string
  name: string
  src?: string
  keywords: string
}
const library = computed<Entry[]>(() =>
  searchIndex.map(({ key, keywords }) => ({ key, keywords, name: t(labels[key] ?? key, key) }))
)
const custom = computed<Entry[]>(() =>
  Array.from(props.images, ([key, { src, name }]) => ({ key, name, src, keywords: name.toLowerCase() }))
)
const lookup = computed<Record<string, Entry>>(() =>
  Object.fromEntries([...library.value, ...custom.value].map((e) => [e.key, e]))
)
const results = computed(() => {
  const q = query.value.trim().toLowerCase()
  const entries = page.value === 'mine' ? custom.value : library.value
  if (q) return entries.filter((x) => x.keywords.includes(q))
  if (page.value === 'mine' || group.value === '全部') return entries
  return categories[group.value]
    .split(' ')
    .map((k) => lookup.value[k])
    .filter(Boolean)
})
/** Move to the first result after changing filters. */
function top() {
  nextTick(() => scroll.value?.setScrollTop(0))
}
/** Clear a library-specific search before showing another source. */
function cleanFilter() {
  query.value = ''
  top()
}
/** Bind a preview to its originating draft even if the main list refreshes. */
function open(id: string, icon: string, shade: string) {
  generation++
  itemId = id
  chosen.value = icon
  color.value = shade
  page.value = props.images.has(icon) ? 'mine' : 'built'
  group.value = categories['常用'].split(' ').includes(icon) ? '常用' : '全部'
  cleanFilter()
  opened.value = true
}
defineExpose({ open })
/** Commit the selection to the draft only after explicit confirmation. */
function apply() {
  if (props.locked || !Object.hasOwn(lookup.value, chosen.value) || busy.value) return
  emit('select', itemId, chosen.value, color.value || colors[0])
  opened.value = false
}
/** Stop processing queued local files when the picker closes. */
function release() {
  generation++
  busy.value = 0
}
/** Decode as an image only. The Host receives a bounded PNG, never SVG markup or file paths. */
async function importOne(file: File, token: number) {
  if (!opened.value || generation !== token || props.locked) return
  if (!/\.(png|jpe?g|webp|ico|svg)$/i.test(file.name) || !file.size || file.size > 5242880) throw Error()
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (!opened.value || generation !== token || props.locked) return
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 25000000) throw Error()
    const canvas = document.createElement('canvas')
    const scale = 144 / Math.max(image.naturalWidth, image.naturalHeight)
    canvas.width = canvas.height = 144
    const width = image.naturalWidth * scale,
      height = image.naturalHeight * scale
    canvas.getContext('2d')!.drawImage(image, (144 - width) / 2, (144 - height) / 2, width, height)
    const src = canvas.toDataURL('image/png')
    let entry = custom.value.find((x) => x.src === src)
    if (!entry) {
      const name =
        file.name
          .replace(/\.[^.]+$/, '')
          .slice(0, 64)
          .trim() || t('自定义图标', 'Custom icon')
      const next = await props.change('importIcon', { name, src })
      if (!next || !opened.value || generation !== token) return
      await nextTick()
      entry = custom.value.find((x) => x.key === 'custom:' + next.importedIconId)
    }
    if (!entry) throw Error()
    chosen.value = entry.key
    page.value = 'mine'
    cleanFilter()
  } finally {
    URL.revokeObjectURL(url)
  }
}
/** Import local images in order, without replaying unconfirmed requests. */
function enqueue(file: File) {
  const token = generation
  busy.value++
  queue = queue
    .then(() => importOne(file, token))
    .catch(() => {
      if (token === generation && opened.value)
        ElMessage.error(t('无法导入，请检查图片格式和大小（最大 5 MB）。', 'Check the image format and size (5 MB max).'))
    })
    .finally(() => {
      if (token === generation) busy.value--
    })
}
/** Use Element Plus as the file picker without its network uploader. */
function upload(file: UploadFile) {
  if (file.raw) enqueue(file.raw)
  nextTick(() => uploader.value?.clearFiles())
}
/** Accept user-selected local files only. */
function drop(event: DragEvent) {
  for (const file of event.dataTransfer?.files ?? []) enqueue(file)
}
/** Receive explicitly pasted image files while the picker is active. */
function paste(event: ClipboardEvent) {
  if (!opened.value) return
  const files = Array.from(event.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'))
  if (files.length) {
    event.preventDefault()
    files.forEach(enqueue)
  }
}
onMounted(() => document.addEventListener('paste', paste))
onBeforeUnmount(() => {
  release()
  document.removeEventListener('paste', paste)
})
</script>
<template>
  <el-dialog
    v-model="opened"
    class="icon-window"
    :title="t('选择物品图标', 'Choose item icon')"
    width="min(712px, 96vw)"
    align-center
    :close-on-click-modal="false"
    destroy-on-close
    @closed="release"
  >
    <el-tabs v-model="page" class="lib-tabs" @tab-change="cleanFilter">
      <el-tab-pane :label="t('内置图标', 'Built-in') + ' ' + library.length" name="built" />
      <el-tab-pane :label="t('我的图标', 'My icons') + ' ' + custom.length" name="mine" />
    </el-tabs>
    <div class="between picker-tools">
      <el-input
        id="icon-filter"
        v-model="query"
        :prefix-icon="Search"
        :placeholder="
          page === 'built'
            ? t('搜索全部图标，例如 钥匙、耳机、Camera', 'Search icons by name')
            : t('按文件名搜索我的图标', 'Search by filename')
        "
        clearable
        @input="top"
      />
      <el-upload
        ref="uploader"
        :auto-upload="false"
        :show-file-list="false"
        :on-change="upload"
        accept=".svg,.png,.jpg,.jpeg,.webp,.ico"
        multiple
      >
        <el-button id="import-icon" :icon="Upload" :disabled="locked" :loading="busy > 0">{{
          t('导入图标', 'Import')
        }}</el-button>
      </el-upload>
    </div>
    <div v-if="page === 'built'" class="picks">
      <el-radio-group v-if="!query.trim()" v-model="group" size="small" @change="top">
        <el-radio-button v-for="g in groups" :key="g" :value="g">{{ t(g, english[g]) }}</el-radio-button>
      </el-radio-group>
      <el-text v-else type="info" size="small">{{ t('匹配', 'Matches') }} {{ results.length }}</el-text>
    </div>
    <div v-else class="picks">
      <el-text size="small" type="info">{{
        t(
          '支持 PNG、JPG、SVG、WebP、ICO，单张不超过 5 MB。可直接粘贴图片。',
          'Drop or paste PNG, JPG, SVG, WebP or ICO files up to 5 MB.'
        )
      }}</el-text>
    </div>
    <div class="library" @dragover.prevent @drop.prevent="drop">
      <el-scrollbar ref="scroll" height="100%" v-if="results.length">
        <div class="icon-grid" :class="{ personal: page === 'mine' }">
          <el-button
            v-for="entry in results"
            :key="entry.key"
            :data-key="entry.key"
            :title="entry.name + (entry.src ? '' : ' · ' + entry.key)"
            :aria-pressed="chosen === entry.key"
            :type="chosen === entry.key ? 'primary' : 'default'"
            :plain="chosen === entry.key"
            :text="chosen !== entry.key"
            @click="chosen = entry.key"
          >
            <el-image v-if="entry.src" :src="entry.src" fit="contain" :alt="entry.name" />
            <el-icon v-else :size="25" :color="chosen === entry.key ? color : undefined"
              ><component :is="builtIns.get(entry.key)"
            /></el-icon>
            <span class="icon-caption">{{ entry.name }}</span>
          </el-button>
        </div>
      </el-scrollbar>
      <el-empty
        v-else-if="page === 'mine' && !custom.length"
        :image-size="75"
        :description="t('拖入图片、粘贴或点击「导入图标」', 'Drop, paste or import an image')"
      >
        <el-text size="small" type="info">{{ t('导入后可在多件物品上使用。', 'Reuse your icons across items.') }}</el-text>
      </el-empty>
      <el-empty v-else :image-size="76" :description="t('没有匹配的图标', 'No icons found')" />
    </div>
    <div class="line palette">
      <template v-if="!lookup[chosen]?.src">
        <small>{{ t('图标颜色', 'Color') }}</small>
        <el-button
          v-for="c in colors"
          :key="c"
          :aria-label="t('选择颜色', 'Choose color') + ' ' + c"
          :aria-pressed="color === c"
          circle
          size="small"
          :color="c"
          :icon="color === c ? Check : undefined"
          @click="color = c"
        ></el-button>
        <el-color-picker
          v-model="color"
          size="small"
          color-format="hex"
          @change="
            (v) => {
              if (!v) color = defaultColor
            }
          "
          :aria-label="t('自定义颜色', 'Custom color')"
        />
      </template>
      <el-text v-else size="small" type="info">{{
        t('自定义图片保留原色', 'Custom images use their original colors')
      }}</el-text>
    </div>
    <template #footer>
      <div class="between chosen-footer">
        <div class="line picked">
          <item-icon :images="images" :code="chosen" :color="color" :size="41" />
          <div>
            <strong>{{ lookup[chosen]?.name }}</strong
            ><small>{{ lookup[chosen]?.src ? t('我的图标', 'My icons') : chosen }}</small>
          </div>
        </div>
        <div class="line">
          <el-button id="cancel-icon" @click="opened = false">{{ t('取消', 'Cancel') }}</el-button>
          <el-button id="apply-icon" type="primary" :disabled="locked || !lookup[chosen] || busy > 0" @click="apply">{{
            t('使用图标', 'Apply')
          }}</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>
