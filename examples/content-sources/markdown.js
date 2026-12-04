// Neutral Markdown source example: copy into your application's host-init folder to enable.
// @id 1m8Fjz9K4rPc6Qa2SvN5Xe
import {startMarkdownSource, checkedMarkdownPath} from 'fastjs-runtime/utils/content-source-markdown.js'

// @config markdownRoot dir
// @label Markdown folder
// @desc Empty disables scanning. Only select a folder you want indexed.
const markdownRoot = ''
const sourceId = 'markdown-example'
let records = new Map()
let controller, receipt

export async function main() {
  if(controller) return controller
  if(!markdownRoot.trim()) return {dispose() {}}
  const watcher = await startMarkdownSource({
    root: markdownRoot,
    publish: async items => {
      if(receipt) await receipt.replace(items)
      else receipt = await f.registerItems({sourceId, items})
    },
    onRecords: batch => { records = new Map(batch.map(record => [record.id, record])) },
    onError: () => f.error(f.tLong({"zh-CN": "Markdown 刷新失败；保留上次完整索引。", "en": "Markdown refresh failed; the last complete index is retained.", "zh-TW": "Markdown 重新整理失敗；保留上次完整索引。", "ja": "Markdown の更新に失敗しました。最後の完全なインデックスを保持します。", "es": "No se pudo actualizar Markdown; se conserva el último índice completo.", "de": "Markdown-Aktualisierung fehlgeschlagen; der letzte vollständige Index bleibt erhalten.", "fr": "Échec de l’actualisation Markdown ; le dernier index complet est conservé.", ko: "Markdown 새로 고침에 실패했습니다. 마지막으로 완성된 색인을 유지합니다."})),
  })
  controller = {async dispose() {
    records.clear()
    await watcher.dispose()
    await receipt?.dispose()
    receipt = undefined
    controller = undefined
  }}
  return controller
}

export async function onItemAction({sourceId: source, id, action, target}) {
  const record = records.get(id)
  if(source !== sourceId || !record || record.target !== target || !['open', 'edit'].includes(action)) throw new Error(f.tLong({"zh-CN": "Markdown 项目已不可用", "en": "Markdown item is no longer available", "zh-TW": "Markdown 項目已無法使用", "ja": "Markdown 項目は利用できなくなりました", "es": "El elemento Markdown ya no está disponible", "de": "Markdown-Eintrag ist nicht mehr verfügbar", "fr": "L’élément Markdown n’est plus disponible", ko: "Markdown 항목을 더 이상 사용할 수 없습니다"}))
  // This neutral example opens both actions in the configured existing editor.
  const file = await checkedMarkdownPath(markdownRoot, id)
  if(records.get(id) !== record) throw new Error(f.tLong({"zh-CN": "Markdown 项目在打开期间已改变", "en": "Markdown item changed during opening", "zh-TW": "Markdown 項目在開啟時已變更", "ja": "開いている間に Markdown 項目が変更されました", "es": "El elemento Markdown cambió durante la apertura", "de": "Markdown-Eintrag wurde beim Öffnen geändert", "fr": "L’élément Markdown a changé pendant l’ouverture", ko: "여는 동안 Markdown 항목이 변경되었습니다"}))
  return f.editWithCode(file)
}
