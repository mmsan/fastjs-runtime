import _ from 'lodash'
import path from 'node:path'
import fs from 'node:fs/promises'
import os from 'node:os'
import {randomUUID} from 'node:crypto'

export {captureWindowSnapshot, getChangedRegion} from './screen-change.js'

const sharp = (await import('sharp')).default
const imageminJpegtran = (await import('imagemin-jpegtran')).default

const isJpeg = file => /\.(?:jpe?g)$/i.test(file ?? '')

const getOutputFormat = function(source, dest) {
  let suffix = path.extname(dest || (Buffer.isBuffer(source) ? '' : source)).toLowerCase()
  if(suffix === '.jpg' || suffix === '.jpeg') return 'jpeg'
  if(suffix === '.png' || !dest || !suffix) return 'png'
  throw new Error(`Unsupported output image format: ${suffix}`)
}

const compressJpeg = async function(source) {
  let buffer = await fs.readFile(source)
  return imageminJpegtran()(buffer)
}

/**
 * Compress an image and return a Buffer without writing a file
 * @param {string|Buffer} source - Source image path or image Buffer
 * @param {string} [dest] - Destination path used to select JPG or PNG output format
 * @param {object|number} [resize] - Sharp resize options or a proportional scale
 * @returns {Promise<Buffer>} Compressed image
 */
export const compressBuffer = async function(source, dest, resize) {
  if(resize) {
    const image = sharp(source)
    if(typeof resize === 'number') {
      if(!Number.isFinite(resize) || resize <= 0 || resize > 1) throw new Error('Invalid image reduction scale')
      const {width} = await image.metadata()
      resize = {width: Math.max(1, Math.round(width * resize)), withoutEnlargement: true, fastShrinkOnLoad: false}
    }
    // Restore text edge contrast after reducing high-DPI screenshots.
    image.resize(resize).sharpen({sigma: 0.5})
    return getOutputFormat(source, dest) === 'jpeg'
      ? image.jpeg({quality: 100, chromaSubsampling: '4:4:4'}).toBuffer()
      : image.png({compressionLevel: 9}).toBuffer()
  }
  if(getOutputFormat(source, dest) === 'jpeg') {
    if(isJpeg(source)) return compressJpeg(source)
    return sharp(source).jpeg({quality: 100}).toBuffer()
  }

  return sharp(source)
    .png({compressionLevel: 9})
    .toBuffer()
}

/**
 * Compress an image; use jpegtran for JPG-to-JPG output and Sharp otherwise
 * @param {string} source - Source image path
 * @param {string} [dest] - JPG or PNG destination path; overwrite the source file if omitted
 * @param {object|number} [resize] - Sharp resize options or a proportional scale
 * @returns {Promise<void>} Resolves when writing finishes
 */
export const compress = async function(source, dest, resize) {
  dest = dest || source
  let buffer = await compressBuffer(source, dest, resize)

  if(path.resolve(source).toLowerCase() === path.resolve(dest).toLowerCase()) {
    let temp = dest + ".tmp-" + process.pid + "-" + Date.now()
    try {
      await fs.writeFile(temp, buffer)
      await fs.rename(temp, dest)
    } catch(e) {
      await fs.rm(temp, {force: true})
      throw e
    }
    return
  }

  await fs.writeFile(dest, buffer)
}

const communityBoxLimit = /free community edition\s+only support box sizes\s*<\s*100/i

/**
 * Make a single PaddleOCR request
 * @param {string|Buffer} img - Image path or in-memory PNG
 * @param {boolean} isShow - Whether to display the results
 * @returns {Promise<Array>} OCR results
 */
const ocrOnce = function(img, isShow) {
  if(Buffer.isBuffer(img) && img.length > 16 * 1024 * 1024) throw new Error('OCR PNG input exceeds limit')
  return new Promise((resolve, reject) => {
    globalThis.exe.ocr(Buffer.isBuffer(img) ? {image_bytes: img, is_show: !!isShow} :
      {img, is_show: !!isShow}, (error, response) => {
      if(error) reject(error)
      else if(!response.ok) reject(new Error(response.error))
      else resolve(response.items.map(v => [
        [v.center_x, v.center_y, v.width, v.height], v.text, v.score,
      ]))
    })
  })
}

/** Capture the selected screen region and recognize it without a file round trip. */
export function ocrScreen(range, isShow) {
  return new Promise((resolve, reject) => {
    globalThis.exe.ocr({capture: true, range: range == null ? '' : String(range), is_show: !!isShow},
      (error, response) => {
        if(error) reject(error)
        else if(!response.ok) {
          const error = new Error(response.error)
          if(response.error === 'OCR capture window is unavailable') error.code = 'FAST_SCREEN_CAPTURE_UNAVAILABLE'
          reject(error)
        }
        else resolve({x: response.x, y: response.y, items: response.items.map(v => [
          [v.center_x, v.center_y, v.width, v.height], v.text, v.score,
        ])})
      })
  })
}

/**
 * Find matching text on the screen
 * Text matching is case-insensitive and accepts a string or array; range rules match the screenshot API
 * @param {string|string[]} textOrTexts - Text to find, or multiple texts to match
 * @param {*} range - Search region
 * @param {Object} [options={}] - Search options
 * @param {boolean} [options.isShow=false] - Whether to display the result
 * @param {boolean} [options.isCompleteMatch=false] - Whether to require an exact text match
 * @param {boolean} [options.isFromBottom=false] - Search bottom to top, then left to right
 * @returns {Promise<Object>} Text position and confidence; an empty object when no match is found
 */
export async function findText(textOrTexts, range, {isShow, isCompleteMatch = false, isFromBottom = false} = {}) {
  const texts = _.map(_.castArray(textOrTexts), _.toLower)
  const {items, x, y} = await ocrScreen(range, isShow)
  const candidates = items.map(([p, t, rate]) => ({
    x: parseInt(x + p[0]), y: parseInt(y + p[1]), rate, t
  }))
  candidates.sort((a, b) => (isFromBottom ? b.y - a.y : a.y - b.y) || a.x - b.x)

  for(const text of texts) {
    const match = candidates.find(v => _.toLower(v.t) === text)
    if(match) return {...match, search: text, text: match.t}
  }
  if(!isCompleteMatch) {
    for(const text of texts) {
      const match = candidates.find(v => _.includes(_.toLower(v.t), text))
      if(match) return {...match, search: text}
    }
  }

  return {}
}

/**
 * Recognize all text items within a region
 * @param {*} range - Search region
 * @param {boolean} isShow - Whether to display the result
 * @returns {Promise<Object>} Map of recognized text and its positions
 */
export async function getTexts(range, isShow) {
  let {items: data_, x, y} = await ocrScreen(range, isShow)
  let ts = Object.create(null)
  _.forEach(data_, ([p, t, rate], i) => {
    let [left, top] = p

    let nKey = {} // key: n
    for(let k of Object.keys(ts)) {
      let n = _.first(k.match(/(?<=__)\d+(?=__$)/) || [''])
      if(n) {
        k = _.replace(k, /__\d+__/g, '')
        nKey[k] = 0
        n = parseInt(n)
        if(n > nKey[k]) {
          nKey[k] = n
        }
      } else {
        nKey[k] = 0
      }
    }

    let key = t
    for(let [k, v] of Object.entries(nKey || {})) {
      if(_.has(nKey, key)) {
        key += `__${nKey[key] + 1}__`
      }
    }
    ts[key] = {
      x: parseInt(x + left), y: parseInt(y + top), rate, t
    }
  })


  return ts
}

/**
 * Recognize text in the specified region
 * The range accepts 10-by-10 screen-grid indices, a coordinate region, or an empty value for the current window
 * @param {*} range - Search region
 * @param {boolean} isShow - Whether to display the result
 * @returns {Promise<string>} Recognized text
 */
export async function getText(range, isShow) {
  let {items: data_, x, y} = await ocrScreen(range, isShow)

  let lastTop
  let text = ''
  let rows = []
  _.forEach(data_, ([p, t, rate], i) => {
    let [left, top] = p
    if(lastTop) {
      if(Math.abs(top - lastTop) < 20) {
        rows.push({left, t})
      } else {
        if(_.size(rows)) {
          rows = _.sortBy(rows, 'left')
          _.forEach(rows, ({t}, i) => {
            text += '  ' + t
          })

          rows = []
        }
        text += '\n' + t
      }
    } else {
      rows.push({left, t})
    }
    lastTop = top
  })
  if(_.size(rows)) {
    rows = _.sortBy(rows, 'left')
    _.forEach(rows, ({t}, i) => {
      text += '  ' + t
    })
  }

  return _.trim(text) || ''
}

/**
 * Recognize text in the specified region and group it by line
 * The range accepts 10-by-10 screen-grid indices, a coordinate region, or an empty value for the current window
 * @param {*} range - Search region
 * @param {boolean} isShow - Whether to display the result
 * @returns {Promise<Object>} Recognition results grouped by line
 */
export async function getLines(range, isShow) {

  let {items: data_, x, y} = await ocrScreen(range, isShow)

  let lastTop
  let text = ''
  let rows = []

  let lines = {} // line: {x,y}
  let xx
  let yy
  _.forEach(data_, ([p, t, rate], i) => {
    let [left, top] = p
    if(lastTop) {
      if(Math.abs(top - lastTop) < 20) {
        xx = xx || (left + x)
        yy = yy || (left + y)
        rows.push({left, t})
      } else {
        if(_.size(rows)) {
          rows = _.sortBy(rows, 'left')
          _.forEach(rows, ({t}, i) => {
            text += '  ' + t
          })

          lines[text] = {x: xx, y: yy}
          xx = undefined
          yy = undefined

          rows = []
        }
        text = t

        xx = xx || (left + x)
        yy = yy || (left + y)
      }
    } else {
      xx = xx || (left + x)
      yy = yy || (left + y)
      rows.push({left, t})
    }
    lastTop = top
  })


  return lines
}


/**
 * Check for a PaddleOCR community-edition detection-box count limit error
 * @param {*} error - OCR error
 * @returns {boolean} Whether to retry with slices
 */
const needsSlicing = function(error) {
  return communityBoxLimit.test(error?.message ?? String(error))
}

/**
 * Merge duplicate OCR items produced by overlapping slices
 * @param {Array} items - OCR items mapped back to the original image coordinates
 * @returns {Array} Deduplicated OCR items
 */
const deduplicate = function(items) {
  let result = []
  for(let item of items) {
    let [box, text, score] = item
    let duplicate = result.findIndex(([other, otherText]) => {
      if(String(text).trim() !== String(otherText).trim()) return false
      let [x, y, width, height] = box
      let [ox, oy, oWidth, oHeight] = other
      let intersectionWidth = Math.max(0, Math.min(x + width / 2, ox + oWidth / 2) - Math.max(x - width / 2, ox - oWidth / 2))
      let intersectionHeight = Math.max(0, Math.min(y + height / 2, oy + oHeight / 2) - Math.max(y - height / 2, oy - oHeight / 2))
      let intersection = intersectionWidth * intersectionHeight
      let overlap = intersection / Math.min(width * height, oWidth * oHeight)
      let close = Math.abs(x - ox) <= Math.max(width, oWidth) / 2 && Math.abs(y - oy) <= Math.max(height, oHeight) / 2
      return overlap >= .5 || close
    })
    if(duplicate < 0) result.push(item)
    else if(score > result[duplicate][2]) result[duplicate] = item
  }
  return result
}

/**
 * Run OCR on overlapping vertical slices with a bounded recursive splitting depth
 * @param {string|Buffer} img - Image path or in-memory PNG
 * @param {number} offsetY - Vertical offset of the current image within the original image
 * @param {number} depth - Current splitting depth
 * @param {Error} limitError - Most recent community-edition limit error
 * @returns {Promise<Array>} OCR results mapped back to the original image coordinates
 */
const ocrSlices = async function(img, offsetY = 0, depth = 0, limitError) {
  const maxDepth = 4
  const minHeight = 200
  let {width, height} = await sharp(img).metadata()
  if(depth >= maxDepth || height <= minHeight) throw limitError

  let sliceHeight = Math.min(1000, height)
  if(sliceHeight >= height) sliceHeight = Math.max(minHeight, Math.ceil(height / 2))
  let step = Math.max(1, Math.round(sliceHeight * .8))
  let items = []

  for(let top = 0; top < height; top += step) {
    let currentHeight = Math.min(sliceHeight, height - top)
    let file = path.join(os.tmpdir(), `fast-ocr-slice-${randomUUID()}.png`)
    await sharp(img).extract({left: 0, top, width, height: currentHeight}).png().toFile(file)
    try {
      let sliceItems
      try {
        sliceItems = await ocrOnce(file, false)
        sliceItems = sliceItems.map(([box, text, score]) => [
          [box[0], box[1] + offsetY + top, box[2], box[3]], text, score,
        ])
      } catch(error) {
        if(!needsSlicing(error)) throw error
        sliceItems = await ocrSlices(file, offsetY + top, depth + 1, error)
      }
      items.push(...sliceItems)
    } finally {
      await fs.rm(file, {force: true})
    }
    if(top + currentHeight >= height) break
  }
  return items
}

/**
 * Recognize text in an image
 * @param {string|Buffer} img - Image path or in-memory PNG
 * @param {boolean} isShow - Whether to display the results
 * @returns {Promise<Array>} OCR results
 */
export async function ocr(img, isShow) {
  try {
    return await ocrOnce(img, isShow)
  } catch(error) {
    if(Buffer.isBuffer(img) || !needsSlicing(error)) throw error
    let items = deduplicate(await ocrSlices(img, 0, 0, error))
    return items
  }
}
