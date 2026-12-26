<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  ElAlert,
  ElButton,
  ElCollapse,
  ElCollapseItem,
  ElConfigProvider,
  ElDialog,
  ElDivider,
  ElEmpty,
  ElForm,
  ElFormItem,
  ElIcon,
  ElInput,
  ElMenu,
  ElMenuItem,
  ElMenuItemGroup,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElProgress,
  ElRadioGroup,
  ElRadioButton,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTabs,
  ElTabPane,
  ElText,
  ElTooltip,
} from 'element-plus'
import {
  ArrowLeft,
  Iphone,
  ArrowDown,
  Box,
  Clock,
  Close,
  Delete,
  OfficeBuilding,
  Opportunity,
  Plus,
  Minus,
  Search,
  Sunny,
  Tickets,
} from '@element-plus/icons-vue'
import logo from '../assets/fastgoto.svg?inline'
import MobileAccess from './MobileAccess.vue'
import StartupLoading from '../components/StartupLoading.vue'
import ItemIcon from './ItemIcon.vue'
import ItemSignal from './ItemSignal.vue'
import IconPicker from './IconPicker.vue'
import StorageDialog from './StorageDialog.vue'
import { useInventory } from './useInventory'
import type { Item, Pick } from './model'

const {
  t,
  phone,
  insecure,
  signedIn,
  phoneError,
  login,
  mobileAccess,
  detail,
  elementPlusLocale,
  change,
  locked,
  saving,
  expired,
  disconnected,
  sessionReadOnly,
  uncertain,
  refresh,
  snapshot,
  items,
  drafts,
  images,
  paired,
  discovered,
  byId,
  device,
  local,
  offline,
  connected,
  item,
  draft,
  folder,
  selected,
  query,
  tab,
  folderTitle,
  rows,
  nextPending,
  dirty,
  stockDraft,
  problem,
  preview,
  readOnly,
  limit,
  chooseFolder,
  pick,
  showReceipt,
  focusItem,
  restore,
  save,
  submitKey,
  picker,
  nameRef,
  table,
  applyIcon,
  tray,
  batch,
  filter,
  filters,
  status,
  shown,
  quantities,
  count,
  lineFor,
  locate,
  isFlashing,
  flashHint,
  runSearch,
  take,
  takeLabel,
  pickError,
  confirmPick,
  removePick,
  finish,
  moving,
  amount,
  amountRef,
  moveTitle,
  moveError,
  after,
  openMove,
  commitMove,
} = useInventory()
const sharing = ref<InstanceType<typeof MobileAccess>>()
const pin = ref('')
const reload = () => location.reload()
const storage = ref<InstanceType<typeof StorageDialog>>()
const units = ['件', '个', '颗', '盒', '包', '套', '支', '卷', '把', '条', '片', '根', '瓶', '只', 'pcs', 'box', 'set']
const notice = computed(() =>
  expired.value && phone
    ? t('连接已结束，请重新连接。', 'Disconnected. Reconnect to continue.')
    : expired.value
      ? t('会话已结束，请从 FastGoTo 重新打开。', 'Session ended. Reopen this page from FastGoTo.')
      : disconnected.value || sessionReadOnly.value
        ? t('正在重新连接主程序…', 'Reconnecting to FastGoTo…')
        : uncertain.value
          ? t(
              '操作结果未确认。已刷新清单，请先核对库存记录，避免重复扣减。',
              'Result unknown. Check the refreshed stock history before making another change.'
            )
          : ''
)
const counts = computed(() => {
  const result = new Map<string, number>()
  for (const x of items.value) result.set(x.device, (result.get(x.device) ?? 0) + 1)
  return result
})
const pendingCount = computed(() => items.value.filter((x) => !x.name).length)
const selectedBox = computed(() => (folder.value.startsWith('d:') ? folder.value.slice(2) : item.value?.device))
const logReason = (reason: string) =>
  t(
    reason,
    (
      { 首次入库: 'Initial', 盘点: 'Stocktake', 入库: 'Stock in', 出库: 'Stock out', 确认取出: 'Picked' } as Record<
        string,
        string
      >
    )[reason] ?? reason
  )
const lineItem = (p: Pick) => byId.value.get(p.id)!
const deleteHint = computed(() => {
  const x = item.value
  if (x && offline(x)) return t('设备离线，无法删除', 'Cannot delete while offline')
  if (x && lineFor(x))
    return lineFor(x)?.status === 'done'
      ? t('结束本批后可删除', 'Finish this batch before deleting')
      : t('移出取物清单后可删除', 'Remove from the pick list before deleting')
  return t('删除物品', 'Delete item')
})
const displayName = (x: Item) => x.name || t('待命名', 'Unnamed') + ' · ' + x.code
/** Explicitly identify the local-only deletion and guard against changes while confirming. */
async function removeItem() {
  const x = item.value,
    revision = snapshot.value?.revision
  if (!x || readOnly.value || lineFor(x)) return
  try {
    await ElMessageBox.confirm(
      [device(x)?.name, x.name, x.code, x.name ? x.qty + ' ' + x.unit : ''].filter(Boolean).join(' · ') +
        '。' +
        t(
          '本地物品和库存记录将被永久删除，不操作设备。',
          'The local item and stock history will be permanently deleted. The device is unchanged.'
        ),
      t('删除物品？', 'Delete item?'),
      { confirmButtonText: t('删除', 'Delete'), cancelButtonText: t('取消', 'Cancel'), type: 'warning', autofocus: false }
    )
  } catch {
    return
  }
  if (readOnly.value || item.value?.id !== x.id || snapshot.value?.revision !== revision) {
    ElMessage.warning(t('物品有更新，未删除，请重新核对。', 'Inventory changed. Review before deleting.'))
    return
  }
  if (await change('delete', { id: x.id })) {
    detail.value = false
    ElMessage.success(t('已删除 ', 'Deleted ') + displayName(x))
  }
}
/** A Host-requested picking view never discards completed confirmations. */
function toggleTray() {
  tray.value = !tray.value
  filter.value = 'all'
}
/** Keep local creation and device-issued receipts on the same management page. */
function selectBox(key: string) {
  tray.value = false
  chooseFolder(key)
}
/** Return to the filtered list without discarding an in-progress draft. */
function backToList() {
  tray.value = false
  detail.value = false
}
/** Clear the one-time code immediately after the phone submits it. */
function submitLogin() {
  void login(pin.value)
  pin.value = ''
}
</script>
<template>
  <ElConfigProvider :locale="elementPlusLocale">
    <div v-if="phone && !signedIn" class="connection-state">
      <el-form class="phone-login" label-position="top" @submit.prevent="submitLogin">
        <div class="brand">
          <img :src="logo" alt="" /><b>FastGoTo</b><el-divider direction="vertical" />
          <h1>{{ t('物品管理', 'Inventory') }}</h1>
        </div>
        <el-alert
          v-if="insecure"
          :title="t('HTTP 未加密，仅在可信局域网内使用。', 'HTTP is unencrypted. Only use a trusted LAN.')"
          :closable="false"
          type="warning"
        />
        <p>
          {{
            t(
              '请在电脑上的物品管理窗口打开「手机访问」，输入显示的 8 位连接码。',
              'Open Phone access in the inventory window on your PC and enter its eight-digit code.'
            )
          }}
        </p>
        <el-form-item :label="t('一次性连接码', 'One-time code')">
          <el-input
            id="phone-code"
            size="large"
            v-model="pin"
            :disabled="saving"
            inputmode="numeric"
            autocomplete="off"
            maxlength="8"
            :placeholder="t('输入 8 位数字', 'Enter 8 digits')"
          />
        </el-form-item>
        <el-alert v-if="phoneError" :title="phoneError" type="error" :closable="false" />
        <el-button
          id="phone-connect"
          native-type="submit"
          type="primary"
          size="large"
          :loading="saving"
          :disabled="!/^\d{8}$/.test(pin)"
          >{{ t('连接电脑', 'Connect') }}</el-button
        >
      </el-form>
    </div>
    <div v-else-if="!snapshot || expired || (phone && disconnected)" class="connection-state">
      <StartupLoading v-if="!notice" :label="t('加载物品', 'Loading items')" />
      <div v-else role="alert">
        <p>{{ notice }}</p>
        <el-button v-if="expired && phone" text @click="reload">{{ t('重新连接', 'Reconnect') }}</el-button>
        <el-button v-if="!expired" text @click="refresh">{{ t('重试', 'Retry') }}</el-button>
      </div>
    </div>
    <div v-else class="inventory-shell" :class="{ busy: saving, phone, 'show-panel': tray || (detail && !!item) }">
      <header>
        <div class="brand">
          <el-button
            v-if="tray || (detail && item)"
            class="phone-back"
            :icon="ArrowLeft"
            text
            :aria-label="t('返回列表', 'Back to list')"
            @click="backToList"
            >{{ t('返回', 'Back') }}</el-button
          >
          <img alt="" :src="logo" /><b>FastGoTo</b><el-divider direction="vertical" />
          <h1>{{ t('物品管理', 'Inventory') }}</h1>
          <el-text v-if="insecure" type="warning" size="small">{{ t('HTTP 未加密', 'HTTP · insecure') }}</el-text>
        </div>
        <div class="line batch-toggle">
          <el-button
            v-if="!phone"
            id="phone-access"
            :disabled="disconnected || saving || sessionReadOnly"
            :icon="Iphone"
            text
            :aria-label="t('手机访问', 'Phone access')"
            @click="sharing?.open()"
            ><span>{{ t('手机访问', 'Phone access') }}</span></el-button
          >
          <el-button id="open-batch" :type="tray ? 'primary' : 'default'" plain :icon="Tickets" @click="toggleTray"
            >{{ t('取物清单', 'Pick list') }} · {{ batch.length }}</el-button
          >
          <el-button
            id="add-item"
            type="primary"
            :disabled="locked || (!paired.length && phone)"
            :icon="Plus"
            @click="storage?.openReceipt(selectedBox)"
            >{{ t('存入物品', 'Add item') }}</el-button
          >
        </div>
      </header>
      <div v-if="notice" class="inventory-notice line">
        <el-alert :title="notice" :closable="false" type="warning" show-icon />
        <el-button v-if="uncertain && !disconnected && !sessionReadOnly" size="small" @click="uncertain = false">{{
          t('已核对', 'Reviewed')
        }}</el-button>
      </div>
      <main>
        <aside>
          <el-menu :default-active="folder" @select="chooseFolder">
            <el-menu-item index="all"
              ><el-icon><Box /></el-icon>{{ t('全部物品', 'All items')
              }}<span class="side-count">{{ items.length }}</span></el-menu-item
            >
            <el-menu-item index="pending"
              ><el-icon><Clock /></el-icon>{{ t('待命名', 'Unnamed')
              }}<span class="side-count">{{ pendingCount }}</span></el-menu-item
            >
            <el-menu-item index="offline" id="offline-list"
              ><item-signal state="offline" :label="status.offline" />{{ t('离线物品', 'Offline')
              }}<span class="side-count">{{ items.filter(offline).length }}</span></el-menu-item
            >
            <el-menu-item-group :title="t('我的储物盒', 'My boxes')">
              <el-menu-item v-for="d in paired" :key="d.id" :index="'d:' + d.id" class="device">
                <el-icon><component :is="local(d) ? Box : OfficeBuilding" /></el-icon>
                <span class="device-name" :title="d.name + ' · ' + d.id + ' · ' + d.link">{{ d.name }}</span>
                <item-signal v-if="!local(d) && !d.online" state="offline" :label="status.offline" />
                <span class="side-count">{{ counts.get(d.id) ?? 0 }}</span>
              </el-menu-item>
            </el-menu-item-group>
          </el-menu>
          <div v-if="!phone" class="item-admin">
            <el-button id="add-device" :disabled="locked" :icon="Plus" @click="storage?.openBox()">
              {{ t('添加储物盒', 'Add box') }}{{ discovered.length ? ' · ' + discovered.length : '' }}
            </el-button>
          </div>
        </aside>
        <section>
          <div class="between">
            <h2 class="single-line">{{ folderTitle }}</h2>
            <el-select
              class="compact-box"
              :model-value="folder"
              @change="chooseFolder"
              :aria-label="t('筛选储物盒', 'Filter boxes')"
            >
              <el-option value="all" :label="t('全部物品', 'All items')" />
              <el-option value="pending" :label="t('待命名', 'Unnamed') + ' · ' + pendingCount" />
              <el-option value="offline" :label="t('离线物品', 'Offline') + ' · ' + items.filter(offline).length" />
              <el-option
                v-for="d in paired"
                :key="d.id"
                :value="'d:' + d.id"
                :label="d.name + ' · ' + (counts.get(d.id) ?? 0)"
              />
            </el-select>
            <el-button v-if="!phone" class="compact-add" :disabled="locked" :icon="Plus" text @click="storage?.openBox()">{{
              t('储物盒', 'Box')
            }}</el-button
            ><small>{{ rows.length }} {{ t('条记录', 'items') }}</small>
          </div>
          <el-input
            class="search"
            size="large"
            v-model="query"
            :prefix-icon="Search"
            :placeholder="t('名称、别名、编号、拼音或首字母', 'Name, alias, code, pinyin or initials')"
            clearable
            :aria-label="t('搜索物品', 'Search items')"
            @keydown.enter.prevent="runSearch"
          />
          <div class="items">
            <el-table
              ref="table"
              :data="rows"
              row-key="id"
              highlight-current-row
              :current-row-key="selected"
              @row-click="pick"
              height="100%"
              :empty-text="
                query.trim()
                  ? t('没有匹配的物品', 'No matches')
                  : folder === 'pending'
                    ? t('暂无待命名物品', 'No unnamed items')
                    : folder === 'offline'
                      ? t('没有离线物品', 'No offline items')
                      : !paired.length
                        ? t('请先添加储物盒', 'Add a box first')
                        : t('暂无物品', 'No items yet')
              "
            >
              <!-- @vue-generic {Item} -->
              <el-table-column :label="t('物品 / 储物盒', 'Item / Box')" min-width="120">
                <template #default="{ row }">
                  <div class="identity">
                    <item-icon
                      :images="images"
                      :code="drafts.get(row.id)?.icon ?? row.icon"
                      :color="drafts.get(row.id)?.color ?? row.color"
                    />
                    <div>
                      <strong>{{ displayName(row) }}</strong
                      ><small>{{ device(row)?.name }} · {{ row.code }}</small>
                    </div>
                  </div>
                </template>
              </el-table-column>
              <!-- @vue-generic {Item} -->
              <el-table-column :label="t('库存', 'Stock')" align="right" width="74">
                <template #default="{ row }">
                  <span v-if="!row.name" class="sub">—</span>
                  <template v-else
                    ><span class="number" :class="{ out: !row.qty }">{{ row.qty }}</span> {{ row.unit }}</template
                  >
                  <div v-if="dirty(row)">
                    <el-text size="small" type="primary">{{ t('未保存', 'Draft') }}</el-text>
                  </div>
                </template>
              </el-table-column>
              <!-- @vue-generic {Item} -->
              <el-table-column :label="t('闪灯', 'Blink')" width="48" align="center" class-name="flash-action">
                <template #default="{ row }">
                  <el-tooltip v-if="connected(row)" :content="flashHint(row)" placement="top" :show-after="150">
                    <el-button
                      text
                      circle
                      :icon="Sunny"
                      :disabled="locked"
                      class="blink-action"
                      :class="{
                        'take-idle': !isFlashing(row) && lineFor(row)?.status !== 'on',
                        'is-flashing': isFlashing(row),
                      }"
                      :aria-label="flashHint(row)"
                      @click.stop="locate(row)"
                    />
                  </el-tooltip>
                </template>
              </el-table-column>
              <!-- @vue-generic {Item} -->
              <el-table-column :label="t('取物', 'Pick')" width="48" align="center" class-name="take-action">
                <template #default="{ row }">
                  <el-tooltip v-if="row.name" :content="takeLabel(row)" placement="top" :show-after="150">
                    <el-button
                      text
                      circle
                      :class="{ 'take-idle': !offline(row) && !lineFor(row) }"
                      :aria-label="takeLabel(row)"
                      :disabled="locked || (!row.qty && !lineFor(row))"
                      @click.stop="take(row)"
                    >
                      <item-signal v-if="lineFor(row)" :state="lineFor(row)!.status" :label="takeLabel(row)" />
                      <item-signal v-else-if="offline(row)" state="offline" :label="status.offline" />
                      <el-icon v-else :size="18"><component :is="connected(row) ? Opportunity : Plus" /></el-icon>
                    </el-button>
                  </el-tooltip>
                  <item-signal v-else-if="offline(row)" state="offline" :label="status.offline" />
                </template>
              </el-table-column>
            </el-table>
          </div>
        </section>
        <article v-if="tray" class="tray">
          <div class="between">
            <h2>{{ t('取物清单', 'Pick list') }}</h2>
            <el-button text circle :icon="Close" :aria-label="t('返回物品详情', 'Item details')" @click="tray = false" />
          </div>
          <div class="batch-bar between">
            <small>{{ t('批次', 'Batch') }} {{ snapshot.batchNumber }}</small>
            <small>{{ t('已取', 'Picked') }} {{ count('done') }} / {{ batch.length }}</small>
          </div>
          <el-progress
            :percentage="batch.length ? (100 * count('done')) / batch.length : 0"
            :show-text="false"
            :stroke-width="4"
            color="#288269"
          />
          <div class="line status-tabs">
            <el-radio-group v-model="filter" size="small" :aria-label="t('按状态筛选', 'Filter by status')">
              <el-tooltip v-for="key in filters" :key="key" :content="status[key] + ' · ' + count(key)" placement="top">
                <el-radio-button :value="key" :aria-label="status[key] + ' ' + count(key)">
                  <span v-if="key === 'all'">{{ status.all }}</span
                  ><item-signal v-else :state="key" :label="status[key]" />{{ count(key) }}
                </el-radio-button>
              </el-tooltip>
            </el-radio-group>
          </div>
          <el-empty
            v-if="!batch.length"
            :image-size="78"
            :description="t('在物品列表点击取物，或从主窗口搜索物品。', 'Pick from this list or search from the main window.')"
          />
          <el-empty v-else-if="!shown.length" :image-size="65" :description="t('暂无物品', 'No items')"
            ><el-button @click="filter = 'all'">{{ t('查看本批', 'Show batch') }}</el-button></el-empty
          >
          <div v-for="p in shown" :key="p.id" class="take-row">
            <el-tooltip v-if="p.status === 'on' && connected(lineItem(p))" :content="flashHint(lineItem(p))" placement="top">
              <el-button
                text
                circle
                class="blink-control"
                :disabled="locked"
                :class="{ blinking: isFlashing(lineItem(p)) }"
                :aria-label="flashHint(lineItem(p))"
                @click="locate(lineItem(p))"
                ><item-signal state="on" :label="status.on"
              /></el-button>
            </el-tooltip>
            <el-tooltip v-else :content="status[p.status]" placement="top"
              ><item-signal :state="p.status" :label="status[p.status]" tabindex="0"
            /></el-tooltip>
            <div
              class="identity pick-link"
              role="button"
              tabindex="0"
              :title="t('查看物品详情', 'Item details')"
              @click="focusItem(p.id)"
              @keydown.enter.prevent="focusItem(p.id)"
              @keydown.space.prevent="focusItem(p.id)"
            >
              <item-icon :images="images" :code="lineItem(p).icon" :color="lineItem(p).color" :size="36" />
              <div>
                <strong>{{ p.status === 'done' ? p.name : lineItem(p).name }}</strong
                ><small>{{ device(lineItem(p))?.name }} · {{ lineItem(p).code }}</small>
              </div>
            </div>
            <div v-if="p.status === 'done'" class="line take-foot">
              <small>{{ p.time }}</small
              ><strong>{{ p.amount }} {{ p.unit }}</strong>
            </div>
            <template v-else>
              <div class="line take-foot">
                <el-tooltip :content="t('可取 ', 'Stock ') + lineItem(p).qty + ' ' + p.unit" placement="top">
                  <el-input
                    size="small"
                    :model-value="quantities.get(p.id)"
                    @update:model-value="(value) => quantities.set(p.id, value)"
                    :disabled="locked"
                    class="take-qty"
                    :aria-label="p.name + t('取出数量', ' quantity')"
                    inputmode="numeric"
                    maxlength="9"
                    @focus="($event.target as HTMLInputElement).select()"
                  />
                </el-tooltip>
                <small>{{ p.unit }}</small>
                <div class="line">
                  <el-tooltip
                    v-if="p.status === 'ready' && connected(lineItem(p))"
                    :content="t('重新亮灯', 'Light again')"
                    placement="top"
                    ><el-button
                      size="small"
                      circle
                      plain
                      type="warning"
                      :icon="Opportunity"
                      :disabled="locked"
                      :aria-label="t('重新亮灯', 'Light again')"
                      @click="take(lineItem(p))"
                  /></el-tooltip>
                  <el-button
                    size="small"
                    type="primary"
                    plain
                    class="confirm-pick"
                    :disabled="locked || !!pickError(p)"
                    @click="confirmPick(p)"
                    >{{ t('确认取出', 'Confirm') }}</el-button
                  >
                  <el-tooltip :content="t('移出清单，不扣库存', 'Remove without changing stock')" placement="top"
                    ><el-button
                      text
                      circle
                      size="small"
                      :icon="Close"
                      :disabled="locked"
                      class="remove-pick"
                      :aria-label="t('移出清单', 'Remove')"
                      @click="removePick(p)"
                  /></el-tooltip>
                </div>
              </div>
              <el-text v-if="pickError(p)" type="danger" size="small">{{ pickError(p) }}</el-text>
            </template>
          </div>
          <div v-if="batch.length" class="line batch-end">
            <el-button id="finish" :disabled="locked || count('done') !== batch.length" @click="finish">{{
              t('结束本批', 'Finish batch')
            }}</el-button>
          </div>
          <el-collapse v-if="snapshot.archives.length" class="prior">
            <el-collapse-item
              v-for="a in snapshot.archives"
              :key="a.id"
              :name="a.id"
              :title="t('批次 ', 'Batch ') + a.id + ' · ' + a.entries.length + ' · ' + a.time"
            >
              <div class="between" v-for="e in a.entries" :key="e.id">
                <span>{{ e.name }}</span
                ><b>{{ e.amount }} {{ e.unit }}</b>
              </div>
            </el-collapse-item>
          </el-collapse>
        </article>
        <article v-else>
          <el-empty
            v-if="!item || !draft"
            :image-size="94"
            :description="
              phone && !paired.length
                ? t('请先在电脑上添加储物盒。', 'Add a box on the PC first.')
                : items.length
                  ? t('选择物品查看详情', 'Select an item')
                  : paired.length
                    ? t('存入物品后，在这里填写名称和数量。', 'Add an item to record its name and quantity.')
                    : t('绑定设备，或添加一个本地储物盒。', 'Pair a device or create a local box.')
            "
          >
            <el-button
              v-if="!items.length && (!phone || paired.length)"
              :disabled="locked"
              :icon="Plus"
              plain
              type="primary"
              @click="storage?.openReceipt(selectedBox)"
            >
              {{ paired.length ? t('存入物品', 'Add item') : t('添加储物盒', 'Add box') }}
            </el-button>
          </el-empty>
          <template v-else>
            <div class="between">
              <h2>{{ item.name ? t('物品详情', 'Item details') : t('给物品命名', 'Name item') }}</h2>
              <div class="line">
                <el-button
                  v-if="item.name"
                  class="detail-pick"
                  type="primary"
                  plain
                  :disabled="locked || (!item.qty && !lineFor(item))"
                  @click="take(item)"
                  >{{ lineFor(item) ? t('查看清单', 'Pick list') : t('取物', 'Pick') }}</el-button
                >
                <el-button
                  v-if="!local(device(item))"
                  class="flash-detail"
                  :class="{ 'is-flashing': isFlashing(item) }"
                  :icon="Sunny"
                  :disabled="locked || !connected(item)"
                  plain
                  @click="locate(item)"
                  >{{ isFlashing(item) ? t('闪灯中', 'Blinking') : t('闪灯辨认', 'Identify') }}</el-button
                >
              </div>
            </div>
            <div class="line binding">
              <el-tooltip v-if="offline(item)" :content="status.offline"
                ><item-signal state="offline" :label="status.offline"
              /></el-tooltip>
              <span class="sub">{{ device(item)?.name }} · {{ item.code }}</span>
            </div>
            <el-tabs v-model="tab">
              <el-tab-pane :label="t('基本资料', 'Details')" name="info">
                <el-form label-position="top" @submit.prevent="save" :model="draft" hide-required-asterisk>
                  <div class="name-icon">
                    <el-form-item :label="t('物品图标', 'Icon')">
                      <el-button
                        id="choose-icon"
                        size="large"
                        :disabled="readOnly"
                        :aria-label="t('选择图标', 'Select icon')"
                        @click="picker?.open(item.id, draft.icon, draft.color)"
                      >
                        <item-icon :images="images" :code="draft.icon" :color="draft.color" :size="29" />
                        <span>{{ t('选择', 'Set') }}</span
                        ><el-icon :size="12"><ArrowDown /></el-icon>
                      </el-button>
                    </el-form-item>
                    <el-form-item :label="t('物品名称', 'Item name')">
                      <el-input
                        id="item-name"
                        ref="nameRef"
                        v-model="draft.name"
                        :disabled="readOnly"
                        maxlength="80"
                        size="large"
                        :placeholder="t('输入名称，按回车保存', 'Name, then Enter to save')"
                        @keydown.enter.prevent="submitKey"
                      />
                    </el-form-item>
                  </div>
                  <div class="quantity">
                    <el-form-item :label="item.name ? t('当前库存', 'Stock') : t('初始数量', 'Initial quantity')">
                      <el-input
                        id="stock-value"
                        v-model="draft.qty"
                        :disabled="readOnly"
                        size="large"
                        inputmode="numeric"
                        maxlength="9"
                        :placeholder="t('直接输入数量', 'Enter quantity')"
                        @keydown.enter.prevent="submitKey"
                        @focus="($event.target as HTMLInputElement).select()"
                      />
                    </el-form-item>
                    <el-form-item :label="t('单位', 'Unit')">
                      <el-select
                        v-model="draft.unit"
                        :disabled="readOnly"
                        size="large"
                        filterable
                        allow-create
                        default-first-option
                        :placeholder="t('单位', 'Unit')"
                      >
                        <el-option v-for="u in units" :key="u" :label="u" :value="u" />
                      </el-select>
                    </el-form-item>
                  </div>
                  <div class="between adjustments" v-if="item.name">
                    <el-text :type="stockDraft(item) ? 'primary' : 'info'" size="small"
                      >{{ t('已存', 'Saved') }} {{ item.qty }} {{ item.unit }}</el-text
                    >
                    <div class="line">
                      <el-button
                        size="small"
                        :icon="Plus"
                        :disabled="readOnly || stockDraft(item) || item.qty === limit"
                        @click="openMove(1)"
                        >{{ t('入库', 'In') }}</el-button
                      >
                      <el-button
                        size="small"
                        :icon="Minus"
                        :disabled="locked || stockDraft(item) || !item.qty"
                        @click="openMove(-1)"
                        >{{ t('出库', 'Out') }}</el-button
                      >
                    </div>
                  </div>
                  <p v-else class="meta">
                    <small>{{
                      t('默认 1 件，整批存放时可直接填写数量。', 'Enter a quantity when storing multiple items.')
                    }}</small>
                  </p>
                  <el-alert
                    v-if="problem || preview"
                    :title="problem || preview"
                    :type="problem ? 'error' : 'info'"
                    show-icon
                    :closable="false"
                  />
                  <el-form-item :label="t('搜索别名', 'Aliases')">
                    <el-input
                      v-model="draft.alias"
                      :disabled="readOnly"
                      maxlength="160"
                      :placeholder="t('选填，例如螺钉、内六角', 'Optional search terms')"
                      @keydown.enter.prevent="submitKey"
                    />
                  </el-form-item>
                  <el-form-item :label="t('备注', 'Notes')">
                    <el-input
                      type="textarea"
                      v-model="draft.memo"
                      :disabled="readOnly"
                      maxlength="500"
                      :rows="2"
                      resize="vertical"
                      :placeholder="t('规格、颜色或其他辨认线索', 'Size, color or other details')"
                    />
                  </el-form-item>
                  <div class="actions">
                    <el-button
                      type="primary"
                      size="large"
                      id="save"
                      native-type="submit"
                      :disabled="readOnly || !draft.name.trim() || !!problem || (!dirty(item) && !!item.name)"
                      >{{
                        item.name ? t('保存修改', 'Save') : nextPending ? t('保存并继续', 'Save & next') : t('保存物品', 'Save')
                      }}</el-button
                    >
                    <el-button
                      size="large"
                      text
                      :disabled="locked || (!dirty(item) && (!!item.name || !nextPending))"
                      @click="!item.name && nextPending && !dirty(item) ? pick(nextPending) : restore(item)"
                      >{{
                        !item.name && nextPending && !dirty(item) ? t('稍后命名', 'Skip') : t('撤销修改', 'Discard')
                      }}</el-button
                    >
                    <el-tooltip v-if="!phone" :content="deleteHint" placement="top">
                      <span class="item-danger" :title="deleteHint">
                        <el-button
                          text
                          :icon="Delete"
                          :disabled="readOnly || !!lineFor(item)"
                          :aria-label="deleteHint"
                          @click="removeItem"
                          >{{ t('删除', 'Delete') }}</el-button
                        >
                      </span>
                    </el-tooltip>
                  </div>
                </el-form>
              </el-tab-pane>
              <el-tab-pane name="log" :label="t('库存记录', 'Stock history')" v-if="item.name">
                <div class="between meta">
                  <h3>{{ item.name }}</h3>
                  <span class="logqty">{{ item.qty }} {{ item.unit }}</span>
                </div>
                <el-table :data="item.log" class="history">
                  <el-table-column :label="t('操作', 'Action')" min-width="100"
                    ><template #default="{ row }"
                      >{{ logReason(row.reason) }}
                      <div>
                        <small>{{ row.time }}</small>
                      </div></template
                    ></el-table-column
                  >
                  <el-table-column :label="t('变动', 'Change')" min-width="75" align="right"
                    ><template #default="{ row }"
                      ><el-text :type="row.type === 'in' ? 'success' : row.type === 'out' ? 'warning' : 'info'">{{
                        row.change
                      }}</el-text></template
                    ></el-table-column
                  >
                  <el-table-column :label="t('结余', 'Balance')" min-width="75" align="right" prop="balance" />
                </el-table>
              </el-tab-pane>
            </el-tabs>
          </template>
        </article>
      </main>
      <MobileAccess v-if="!phone" ref="sharing" :access="mobileAccess" :locked="locked" />
      <IconPicker ref="picker" :images="images" :change="change" :locked="locked" @select="applyIcon" />
      <StorageDialog
        v-if="!phone || paired.length"
        ref="storage"
        :items="items"
        :paired="paired"
        :discovered="discovered"
        :change="change"
        :locked="locked"
        @receipt="showReceipt"
        @select="selectBox"
      />
      <el-dialog
        :model-value="!!moving"
        @close="moving = undefined"
        :title="moveTitle"
        width="min(390px,92vw)"
        align-center
        @opened="amountRef?.select()"
        :close-on-click-modal="false"
      >
        <template v-if="moving">
          <p>{{ moving.name }} · {{ moving.code }}</p>
          <el-form label-position="top" @submit.prevent="commitMove">
            <el-form-item :label="t('数量', 'Quantity')"
              ><el-input
                ref="amountRef"
                id="amount"
                v-model="amount"
                :disabled="locked"
                inputmode="numeric"
                maxlength="9"
                size="large"
                ><template #append>{{ moving.unit }}</template></el-input
              ></el-form-item
            >
            <el-alert
              :title="moveError || t('库存变化　', 'Stock ') + moving.qty + ' → ' + after + ' ' + moving.unit"
              :type="moveError ? 'error' : 'info'"
              :closable="false"
            />
          </el-form>
        </template>
        <template #footer
          ><el-button @click="moving = undefined">{{ t('取消', 'Cancel') }}</el-button
          ><el-button id="commit" type="primary" :disabled="locked || !!moveError" @click="commitMove"
            >{{ t('确认', 'Confirm ') }}{{ moveTitle }}</el-button
          ></template
        >
      </el-dialog>
    </div>
  </ElConfigProvider>
</template>
