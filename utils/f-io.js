import * as readline from 'node:readline'

/**
 * Save a Base64 image as a temporary file
 * @param {string} base64 - Base64 image content
 * @param {string} [name] - Custom save path
 * @returns {string|undefined} Saved path; undefined if the content has no image format
 */
export function saveBase64Temp(base64, name) {
  let regex = /data:image\/(?<suffix>.*?);/g
  let suffix
  let matchArr
  while ((matchArr = regex.exec(base64)) != null) {
    suffix = matchArr.groups.suffix
  }
  if(suffix) {
    let p = name || (f.path.join(f.tempDir(), f.hash(base64) + '.t.' + suffix))
    if(!f.fs.existsSync(p)) {
      f.base64ToFile(base64, p)
    }
    return p
  }
}

/**
 * Read a file line by line and invoke a callback
 * @param {string} file - File path
 * @param {function(string, number, import('node:readline').Interface): (boolean|Promise<boolean>|void)} cb - Line handler; return false to stop
 * @returns {Promise<void>} Promise that resolves when reading finishes
 */
export async function readLine(file, cb) {
  const input = f.fs.createReadStream(file)
  const rl = readline.createInterface({
    input
  })
  let lineNum = 0
  for await (const line of rl) {
    lineNum++
    if((await cb(line, lineNum, rl)) === false) {
      rl.close()
      break
    }
  }
}

/**
 * Check whether a file name uses a supported image format
 * @param {string} fileName - File name or path
 * @returns {boolean} Whether it is PNG, JPG, or JPEG
 */
export function isImgFile(fileName) {
  return /\.(png|jpg|jpeg)$/g.test(fileName);
}
