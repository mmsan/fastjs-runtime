/** Loads the current OCR module on each clipboard query. */
// @id 4YBQ57Uca5a1fF3Q5oC3rP
export async function getCmds(content) {
  const module = await import('../files/image-ocr.js')
  return module.getCmds(content)
}
