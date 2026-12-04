// Hexo Markdown content source
// @id 72QYns51iEbrWRzKpw3XNS
import {startContentSourceJob} from 'fastjs-runtime/utils/content-source-job.js'
import {startMarkdownSource, checkedMarkdownPath, contentBaseUrl, hexoItemUrl, probeContentUrl, openContentUrl} from 'fastjs-runtime/utils/content-source-markdown.js'

// @config hexoNote dir
// @label Hexo Markdown folder
// @desc Empty disables scanning. Choose the posts folder, not the entire Hexo project.
const hexoNote = ''
// @config localBaseUrl string
// @label Local Hexo base URL
const localBaseUrl = 'http://127.0.0.1:4000/'
// @config remoteBaseUrl string
// @label Remote Hexo base URL
// @desc Optional fallback when the local server does not respond within 1.5 seconds.
const remoteBaseUrl = ''

export const sourceId = 'hexo'
let controller, receipt
let records = new Map()

export async function main() {
  if(controller) return controller
  if(!hexoNote.trim()) return {dispose() {}}
  contentBaseUrl(localBaseUrl)
  if(remoteBaseUrl.trim()) contentBaseUrl(remoteBaseUrl)
  const job = startContentSourceJob(async scope => {
    const watcher = await startMarkdownSource({
      root: hexoNote,
      signal: scope.signal,
      publish: async items => {
        scope.assertCurrent()
        // Keep legacy filename searches even when frontmatter supplies a title.
        const searchable = items.map(item => {
          const basename = item.id.split('/').at(-1).replace(/\.md$/i, '')
          return {...item, keywords: [...new Set([basename, ...(item.keywords || [])])].slice(0, 32)}
        })
        if(receipt) await scope.invoke(() => receipt.replace(searchable))
        else receipt = await scope.acquire(() => f.registerItems({sourceId, items: searchable}))
      },
      onRecords: batch => { scope.assertCurrent(); records = new Map(batch.map(record => [record.id, record])) },
      onError: error => f.error(error?.code === 'CONTENT_WATCH_DEGRADED'
        ? f.t("部分目录未监听，更新可能延迟至15分钟对账")
        : f.t("Hexo 内容刷新失败；保留上次完整索引。")),
    })
    scope.own(watcher)
  }, {onError: () => f.error(f.t("Hexo 首次加载失败；未启用替代来源。请检查内容源配置。"))})
  controller = {
    ready: job.ready,
    get status() { return job.status },
    get error() { return job.error },
    async dispose() {
      records.clear()
      try { await job.dispose() }
      finally { receipt = undefined; controller = undefined }
    },
  }
  return controller
}

export async function onItemAction({sourceId: source, id, action, target}) {
  const record = records.get(id)
  if(source !== sourceId || !record || target !== record.target) throw new Error(f.t("Hexo 项目已不可用"))
  const file = await checkedMarkdownPath(hexoNote, id)
  if(records.get(id) !== record) throw new Error(f.t("Hexo 项目在打开期间已改变"))
  if(action === 'edit') return f.editWithCode(file)
  if(action !== 'open') throw new Error(f.t("不支持此 Hexo 项目操作"))
  const local = hexoItemUrl(localBaseUrl, record)
  const remote = remoteBaseUrl.trim() ? hexoItemUrl(remoteBaseUrl, record) : undefined
  const url = remote && !await probeContentUrl(local) ? remote : local
  // A reload may have disposed this source during the network probe.
  if(records.get(id) !== record) throw new Error(f.t("Hexo 项目在打开期间已改变"))
  return openContentUrl(url)
}
