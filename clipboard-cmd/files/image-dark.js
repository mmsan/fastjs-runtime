
// @id 6tMDctDDactlTNO64V9JCQ
import sharp from 'sharp'
import fs from 'node:fs/promises'
import path from 'node:path'

const brightMax = 150

/** Decodes bounded image pixels and measures the original Pillow RGB brightness. */
async function readImage(source) {
  if(Buffer.isBuffer(source) && source.length > 16 * 1024 * 1024)
    throw new Error('Clipboard PNG exceeds 16 MiB')
  const {data, info} = await sharp(source, {limitInputPixels: 50_000_000})
    .toColourspace('srgb').raw().toBuffer({resolveWithObject: true})
  const image = sharp(data, {raw: info})
  const {channels} = await image.stats()
  const [r, g, b] = channels.map(channel => channel.mean)
  return {image, brightness: Math.sqrt(0.241 * r ** 2 + 0.691 * g ** 2 + 0.068 * b ** 2)}
}

/** Writes only bright images to a temporary directory, keeping the source files intact. */
async function darkenImages(images) {
  const resultDir = await fs.mkdtemp(path.join(f.tempDir(), 'image-dark-'))
  try {
    for(const source of images) {
      const {image, brightness} = await readImage(source)
      if(brightness <= brightMax) continue
      const name = Buffer.isBuffer(source) ? 'clipboard.png' : path.basename(source)
      await image.linear(brightMax / brightness).toFile(path.join(resultDir, name))
    }
    await f.openExplorer(resultDir).catch(error => f.error(error))
    setTimeout(() => fs.rm(resultDir, {recursive: true, force: true}).catch(error => f.error(error)),
      3 * 60_000).unref()
  } catch(error) {
    await fs.rm(resultDir, {recursive: true, force: true})
    throw error
  }
}

/** Offers image darkening for copied PNG/JPEG files or an in-memory clipboard image. */
export async function getCmds({files, imagePngBuffer}) {
  const images = imagePngBuffer ? [imagePngBuffer] : (files || []).filter(file => f.isImgFile(file))
  for(const source of images) {
    const {brightness} = await readImage(source)
    if(brightness <= brightMax) continue
    f.addRun({
      isDefault: true,
      name: f.tLong({"zh-CN":"图片变暗","en":"Darken image","zh-TW":"調暗圖片","ja":"画像を暗くする","es":"Oscurecer imagen","de":"Bild abdunkeln","fr":"Assombrir l’image", ko: "이미지 어둡게"}),
      run: () => darkenImages(images).catch(error => f.error(error)),
    })
    return
  }
}
