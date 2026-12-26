import { writeFile } from 'node:fs/promises'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as icons from '@element-plus/icons-vue'

/** Produce the exact path-only glyphs supported by the native inventory renderer. */
async function paths(icon) {
  const svg = await renderToString(h(icon))
  const data = Array.from(svg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g), (match) => match[1])
  if (
    !data.length ||
    !svg.includes('viewBox="0 0 1024 1024"') ||
    /transform=|stroke=|fill-rule=|<(?!\/?(?:svg|path)\b)/.test(svg)
  )
    throw Error('Unexpected SVG structure. Review the icon package before updating native assets.')
  return data
}

if (!process.argv[2]) throw Error('Usage: node scripts/export-item-icons.mjs <output.json>')
const result = {}
for (const [name, icon] of Object.entries(icons)) result[name] = await paths(icon)
await writeFile(process.argv[2], JSON.stringify(result))
