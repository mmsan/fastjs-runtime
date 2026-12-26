import { computed, ref, reactive, shallowRef, watch, onBeforeUnmount, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import {
  type Inventory,
  type Item,
  type Draft,
  type Pick,
  type StorageDevice,
  fields,
  differs,
  validQuantity,
  limit,
} from './model'
import { useInventorySession } from './session'

/** Manage transient selection and unsubmitted edits separately from the Host inventory. */
export function useInventory() {
  const snapshot = shallowRef<Inventory>()
  const drafts = reactive(new Map<string, Draft>())
  const base = new Map<string, Draft>()
  const conflicts = reactive(new Set<string>())
  const quantities = reactive(new Map<string, string>())
  const flashing = reactive(new Map<string, number>())
  const tray = ref(false),
    folder = ref('all'),
    selected = ref(''),
    query = ref(''),
    tab = ref('info')
  const filter = ref<'all' | Pick['status']>('all')
  const nameRef = ref<{ focus(): void }>(),
    table = ref<{ $el: HTMLElement; setCurrentRow(x?: Item): void; setScrollTop(t: number): void }>()
  const picker = ref<{ open(id: string, icon: string, color: string): void }>()
  const session = useInventorySession(accept)
  const { change, locked, t } = session
  const items = computed(() => snapshot.value?.items ?? [])
  const batch = computed(() => snapshot.value?.batch ?? [])
  const byId = computed(() => new Map(items.value.map((x) => [x.id, x])))
  const byDevice = computed(() => new Map(snapshot.value?.devices.map((d) => [d.id, d])))
  const byPick = computed(() => new Map(batch.value.map((x) => [x.id, x])))
  const images = computed(
    () =>
      new Map(
        snapshot.value?.icons
          .filter((x) => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(x.src))
          .map((x) => ['custom:' + x.id, x])
      )
  )
  const paired = computed(() => snapshot.value?.devices.filter((d) => d.paired) ?? [])
  const discovered = computed(() => snapshot.value?.devices.filter((d) => !d.paired) ?? [])
  const device = (x: Item) => byDevice.value.get(x.device)
  const local = (d?: StorageDevice) => d?.link === 'local'
  const connected = (x: Item) => !!device(x)?.online && !local(device(x))
  const offline = (x: Item) => !connected(x) && !local(device(x))
  const dirty = (x: Item) => base.has(x.id) && differs(drafts.get(x.id)!, base.get(x.id)!)
  const lineFor = (x: Item) => byPick.value.get(x.id)
  const item = computed(() => byId.value.get(selected.value))
  const draft = computed(() => drafts.get(selected.value))
  const folderTitle = computed(() =>
    folder.value === 'all'
      ? t('全部物品', 'All items')
      : folder.value === 'pending'
        ? t('待命名', 'Unnamed')
        : folder.value === 'offline'
          ? t('离线物品', 'Offline')
          : byDevice.value.get(folder.value.slice(2))?.name
  )
  const detail = ref(false)
  const words = computed(() => query.value.trim().toLowerCase().split(/\s+/).filter(Boolean))
  const searchable = computed(
    () => new Map(items.value.map((x) => [x.id, [x.name, x.alias, x.code, ...(x.pinyin ?? [])].join('\n').toLowerCase()]))
  )
  const rows = computed(() => {
    return items.value.filter(
      (x) =>
        (folder.value === 'all' ||
          (folder.value === 'pending'
            ? !x.name
            : folder.value === 'offline'
              ? offline(x)
              : x.device === folder.value.slice(2))) &&
        words.value.every((word) => searchable.value.get(x.id)?.includes(word))
    )
  })
  const nextPending = computed(() => rows.value.find((x) => !x.name && !offline(x) && x.id !== selected.value))
  const status = computed(() => ({
    all: t('全部', 'All'),
    on: t('亮灯中', 'Lit'),
    ready: t('待亮灯', 'Ready'),
    offline: t('离线', 'Offline'),
    done: t('已取出', 'Picked'),
  }))
  const filters = ['all', 'on', 'offline', 'ready', 'done'] as const
  const count = (key: typeof filter.value) =>
    key === 'all' ? batch.value.length : batch.value.filter((p) => p.status === key).length
  const shown = computed(() =>
    batch.value.filter((p) => (filter.value === 'all' || p.status === filter.value) && byId.value.has(p.id))
  )

  /** Start an editor from a committed baseline. */
  function restore(x: Item) {
    const values = fields(x)
    base.set(x.id, values)
    drafts.set(x.id, { ...values })
    conflicts.delete(x.id)
  }
  /** Only apply newer authoritative data to untouched fields. Never silently rebase a dirty record. */
  function accept(next: Inventory) {
    if (next.picking) {
      tray.value = true
      filter.value = 'all'
    }
    const previous = snapshot.value
    if (
      previous?.revision === next.revision &&
      JSON.stringify(previous.devices) === JSON.stringify(next.devices) &&
      JSON.stringify(previous.batch) === JSON.stringify(next.batch)
    ) {
      if (next.focusItemId) focusItem(next.focusItemId)
      return
    }
    const oldIds = new Set(previous?.items.map((x) => x.id))
    if (!previous || previous.batchNumber !== next.batchNumber) quantities.clear()
    const live = new Set(next.items.map((x) => x.id))
    for (const id of base.keys())
      if (!live.has(id)) {
        drafts.delete(id)
        base.delete(id)
        conflicts.delete(id)
        stopFlash(id)
      }
    for (const x of next.items) {
      const old = base.get(x.id)
      if (!old || !dirty(x) || !differs(fields(x), drafts.get(x.id)!)) restore(x)
      else if (differs(old, fields(x))) conflicts.add(x.id)
    }
    const pending = new Set(next.batch.filter((p) => p.status !== 'done').map((p) => p.id))
    for (const id of quantities.keys()) if (!pending.has(id)) quantities.delete(id)
    // The previously advertised amount is the baseline, including on same-revision updates.
    for (const p of next.batch) {
      if (p.status === 'done') continue
      const before = byPick.value.get(p.id)
      if (!quantities.has(p.id) || !before || quantities.get(p.id) === String(before.amount)) {
        quantities.set(p.id, String(p.amount))
      }
    }
    snapshot.value = next
    for (const id of flashing.keys()) {
      const x = byId.value.get(id)
      if (!x || !connected(x)) stopFlash(id)
    }
    if (folder.value.startsWith('d:') && !byDevice.value.has(folder.value.slice(2))) folder.value = 'all'
    if (next.focusItemId && focusItem(next.focusItemId)) return
    if (previous && !session.saving.value && next.items.some((x) => !x.name && !oldIds.has(x.id))) {
      ElMessage.info(t('收到新物品编号，可在待命名中登记。', 'New receipt available under Unnamed.'))
    }
    syncRow()
  }
  /** Keep the highlighted row valid when a search, deletion or receipt changes the list. */
  function syncRow() {
    if (!rows.value.some((x) => x.id === selected.value)) selected.value = rows.value[0]?.id ?? ''
    nextTick(() => table.value?.setCurrentRow(item.value))
  }
  watch(query, syncRow)
  watch(selected, () => {
    tab.value = 'info'
  })
  /** Changing the filter does not discard drafts or close an active picking list. */
  function chooseFolder(key: string) {
    detail.value = false
    folder.value = key
    query.value = ''
    selected.value = ''
    syncRow()
    table.value?.setScrollTop(0)
  }
  /** Show the editor for this row and focus pending receipts. */
  function pick(x: Item) {
    tray.value = false
    detail.value = true
    selected.value = x.id
    tab.value = 'info'
    if (!x.name) nextTick(() => nameRef.value?.focus())
  }
  /** Open a Host F2 target or a pick-list row without dropping edits on other items. */
  function focusItem(id: string) {
    const target = byId.value.get(id)
    if (!target) {
      ElMessage.info(t('该物品已不存在', 'This item is no longer available.'))
      return false
    }
    chooseFolder('all')
    pick(target)
    syncRow()
    nextTick(() => {
      if (selected.value !== id) return
      const row = table.value?.$el.querySelectorAll('.el-table__body .el-table__row')[rows.value.indexOf(target)]
      row?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
    return true
  }
  /** Jump to a newly registered receipt even if it was outside the previous filter. */
  function showReceipt(x: Item) {
    if (x.name) {
      focusItem(x.id)
      return
    }
    chooseFolder('pending')
    pick(x)
    syncRow()
  }
  /** Keep tab changes and navigation from destroying a user's unsaved edits. */
  function warnDirty(e: BeforeUnloadEvent) {
    if (!session.expired.value && (session.saving.value || items.value.some(dirty))) {
      e.preventDefault()
      e.returnValue = true
    }
  }
  window.addEventListener('beforeunload', warnDirty)
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', warnDirty)
    for (const timer of flashing.values()) window.clearTimeout(timer)
  })

  const readOnly = computed(() => locked.value || !item.value || offline(item.value))
  const stockDraft = (x: Item) => {
    const d = drafts.get(x.id)!
    return conflicts.has(x.id) || d.unit !== x.unit || d.qty !== String(x.qty)
  }
  const problem = computed(() => {
    const d = draft.value,
      x = item.value
    if (!d || !x) return ''
    if (conflicts.has(x.id))
      return t(
        '资料已在其他窗口变更。请核对后撤销草稿并重新编辑。',
        'This item changed. Review it and discard the old draft before editing.'
      )
    if (!validQuantity(d.qty, x.name ? 0 : 1))
      return t('请填写有效整数，初始数量至少为 1', 'Enter a whole quantity, starting at 1 for new items.')
    if (d.unit.trim() !== x.unit && lineFor(x) && lineFor(x)?.status !== 'done')
      return t('更改单位前，请先将物品移出取物清单。', 'Remove this item from the pick list before changing its unit.')
    if (!d.unit.trim() || d.unit.trim().length > 6) return t('单位需为 1 至 6 个字', 'Enter a unit of 1 to 6 characters.')
    return ''
  })
  const preview = computed(() => {
    const d = draft.value,
      x = item.value
    if (!d || !x?.name || problem.value || !stockDraft(x)) return ''
    if (d.unit !== x.unit) return t('修改单位不会自动换算数量。', 'Changing the unit does not convert the quantity.')
    const delta = Number(d.qty) - x.qty
    return t('盘点变动 ', 'Stocktake ') + (delta > 0 ? '+' : '') + delta + ' ' + x.unit
  })
  /** Save only the selected item, retaining all other edits on success or conflict. */
  async function save() {
    const x = item.value,
      d = draft.value
    if (!x || !d || problem.value || readOnly.value || (!dirty(x) && x.name)) return
    if (!d.name.trim()) {
      ElMessage.warning(t('请输入物品名称', 'Enter an item name.'))
      nameRef.value?.focus()
      return
    }
    const next = !x.name ? nextPending.value : undefined
    const result = await change('save', {
      id: x.id,
      ...d,
      name: d.name.trim(),
      unit: d.unit.trim(),
      alias: d.alias.trim(),
      memo: d.memo.trim(),
      qty: Number(d.qty),
    })
    if (!result) return
    const saved = byId.value.get(x.id)
    if (!saved) return
    restore(saved)
    if (next && byId.value.has(next.id) && !byId.value.get(next.id)?.name) pick(byId.value.get(next.id)!)
    else if (!rows.value.some((r) => r.id === x.id)) {
      chooseFolder('all')
      pick(saved)
    }
    syncRow()
    ElMessage.success(t('已保存 ', 'Saved ') + saved.name)
  }
  /** Avoid submitting a form while the IME is still composing. */
  function submitKey(e: Event) {
    if (!(e instanceof KeyboardEvent)) return
    if (!e.isComposing && e.keyCode !== 229) void save()
  }
  /** Apply a confirmed picker result to the originating draft, never a replacement row. */
  function applyIcon(id: string, icon: string, color: string) {
    const x = byId.value.get(id)
    if (x && !offline(x) && !locked.value) Object.assign(drafts.get(id)!, { icon, color })
  }

  /** Remove only the visual identification overlay. Base status stays on the Host. */
  function stopFlash(id: string) {
    window.clearTimeout(flashing.get(id))
    flashing.delete(id)
  }
  const isFlashing = (x: Item) => flashing.has(x.id)
  const flashHint = (x: Item) => (isFlashing(x) ? t('重新计时 3 秒', 'Restart 3 s') : t('闪灯辨认 3 秒', 'Identify for 3 s'))
  /** Only show the three-second blink after an accepted hardware request. */
  async function locate(x: Item) {
    if (!connected(x)) return
    const result = await change('flash', { id: x.id })
    if (!result || result.warning || !connected(x)) return
    stopFlash(x.id)
    flashing.set(
      x.id,
      window.setTimeout(() => flashing.delete(x.id), 3000)
    )
  }
  /** Queue a single pick or explicitly re-light an available device. */
  async function take(x: Item) {
    if (locked.value || !x.name) return
    const current = lineFor(x)
    if (!current && !x.qty) {
      ElMessage.warning(t('没有库存', 'Out of stock.'))
      return false
    }
    tray.value = true
    filter.value = 'all'
    if (current && current.status !== 'ready') return true
    return !!(await change('take', { id: x.id }))
  }
  /** Explain an otherwise compact row action. */
  function takeLabel(x: Item) {
    const current = lineFor(x)
    if (current) return current.status === 'ready' && connected(x) ? t('重新亮灯', 'Light again') : status.value[current.status]
    return !x.qty
      ? t('没有库存', 'Out of stock')
      : connected(x)
        ? t('亮灯取物', 'Light and pick')
        : t('手动取出', 'Manual pick')
  }
  /** Only a unique named match can be executed from the search field. */
  async function runSearch(e: Event) {
    if (!(e instanceof KeyboardEvent)) return
    if (e.isComposing || e.keyCode === 229 || !words.value.length || locked.value) return
    const found = rows.value
    if (found.length !== 1) {
      ElMessage.info(t('请点选具体物品', 'Choose an item first.'))
      return
    }
    if (!found[0].name) {
      pick(found[0])
      return
    }
    const text = query.value
    if ((await take(found[0])) && text === query.value) query.value = ''
  }
  /** Validate the actual counted amount, including offline manual withdrawals. */
  function pickError(p: Pick) {
    const x = byId.value.get(p.id),
      amount = quantities.get(p.id) ?? ''
    if (!x || stockDraft(x)) return t('请先保存或撤销库存修改', 'Resolve the pending stock edit first.')
    if (p.unit !== x.unit) return t('单位已变化，请移除后重新加入', 'The unit changed. Remove and add it again.')
    if (!validQuantity(amount)) return t('请输入正整数', 'Enter a positive whole number.')
    return Number(amount) > x.qty ? t('取出数量超过库存', 'Not enough stock.') : ''
  }
  /** Preserve unsaved descriptive edits when this window posts an unrelated stock movement. */
  function applyStockMovement(id: string) {
    const x = byId.value.get(id)
    const before = base.get(id)
    const d = drafts.get(id)
    if (!x || !d || !before || before.qty !== d.qty || before.unit !== d.unit) return
    const current = fields(x)
    if (differs({ ...before, qty: current.qty }, current)) return
    d.qty = current.qty
    base.set(id, current)
    conflicts.delete(id)
  }
  /** Confirmation is the only picking action that posts a stock movement. */
  async function confirmPick(p: Pick) {
    if (p.status === 'done' || pickError(p)) return
    const result = await change('confirm', { id: p.id, amount: Number(quantities.get(p.id)) })
    if (!result) return
    applyStockMovement(p.id)
    stopFlash(p.id)
    if (!shown.value.length) filter.value = 'all'
  }
  /** Remove without posting inventory changes. */
  async function removePick(p: Pick) {
    if (p.status === 'done' || !(await change('remove', { id: p.id }))) return
    stopFlash(p.id)
    if (!shown.value.length) filter.value = 'all'
  }
  /** Do not silently drop pending offline lines. */
  async function finish() {
    if (batch.value.length && count('done') === batch.value.length && (await change('finish'))) filter.value = 'all'
  }

  const moving = shallowRef<Item>(),
    sign = ref(1),
    amount = ref('1'),
    amountRef = ref<{ select(): void }>()
  const moveTitle = computed(() => (sign.value > 0 ? t('入库', 'Stock in') : t('出库', 'Stock out')))
  const after = computed(() => (moving.value?.qty ?? 0) + sign.value * Number(amount.value))
  const moveError = computed(() => {
    const x = moving.value,
      live = x && byId.value.get(x.id)
    if (
      !x ||
      !live ||
      live.qty !== x.qty ||
      live.unit !== x.unit ||
      stockDraft(live) ||
      (!local(device(live)) && !connected(live) && sign.value > 0)
    )
      return t('状态已变化，请关闭后重新核对', 'Inventory changed. Close and check the latest values.')
    if (!validQuantity(amount.value)) return t('请输入正整数', 'Enter a positive whole number.')
    return after.value < 0 || after.value > limit ? t('库存超出范围', 'Stock would be out of range.') : ''
  })
  /** Redirect a manual withdrawal to the existing batch to avoid duplicate posting. */
  function openMove(direction: number) {
    const x = item.value
    if (!x?.name || stockDraft(x) || locked.value || (offline(x) && direction > 0)) return
    const line = lineFor(x)
    if (direction < 0 && line && line.status !== 'done') {
      tray.value = true
      filter.value = 'all'
      return
    }
    sign.value = direction
    amount.value = '1'
    moving.value = x
  }
  /** Do not close a mutation as successful until the Host has committed it. */
  async function commitMove() {
    if (!moving.value || moveError.value || locked.value) return
    const x = moving.value
    const result = await change('move', { id: x.id, delta: sign.value * Number(amount.value) })
    if (result || session.uncertain.value) moving.value = undefined
    if (result) {
      applyStockMovement(x.id)
      ElMessage.success(t('库存已更新', 'Stock updated.'))
    }
  }

  return {
    ...session,
    snapshot,
    detail,
    items,
    drafts,
    images,
    paired,
    discovered,
    byId,
    byDevice,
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
  }
}
