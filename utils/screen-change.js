/** Send a window-change request over the existing authenticated Host connection. */
function requestWindowChange(body) {
  const options = body.isShow === true ? {} : {deadline: Date.now() + 6000}
  return new Promise((resolve, reject) => {
    globalThis.exe.emit({topic: 'windowChange', data: JSON.stringify(body)}, options, (error, response) => {
      if(error) return reject(error)
      try {
        if(response?.ok !== true) throw new Error('FastGoTo could not complete the window change request')
        resolve(JSON.parse(response.data))
      } catch (parseError) {
        reject(parseError)
      }
    })
  })
}

/**
 * Capture the foreground window as a baseline for getChangedRegion.
 * @returns {Promise<object|null>} An opaque snapshot, or null when the window is unavailable
 */
export async function captureWindowSnapshot() {
  const {snapshot} = await requestWindowChange({operation: 'capture'})
  return snapshot ? {snapshot} : null
}

/**
 * Compare a baseline with the current foreground window and return a screen coordinate range.
 * @param {object|null} before - Baseline from captureWindowSnapshot
 * @param {object} [options]
 * @param {number} [options.jitter=3] - Allowed movement in physical pixels
 * @param {number} [options.colorTolerance=18] - Allowed difference per RGB channel
 * @param {number} [options.padding=12] - Physical pixels to keep around the changed region
 * @param {{x: number, y: number}} [options.near] - Prefer results near this screen point
 * @param {boolean} [options.isShow=false] - Show a Host overlay until the next mouse click
 * @returns {Promise<string|null>} Coordinate range usable by findText and clickText
 */
export async function getChangedRegion(before, {jitter = 3, colorTolerance = 18, padding = 12, near, isShow = false} = {}) {
  if(!before) return null
  if(!Number.isFinite(jitter) || jitter < 0 || jitter > 12 ||
    !Number.isFinite(colorTolerance) || colorTolerance < 0 || colorTolerance > 255 ||
    !Number.isFinite(padding) || padding < 0 ||
    (near && (!Number.isFinite(near.x) || !Number.isFinite(near.y)))) {
    throw new RangeError('Invalid changed region options')
  }
  const {range} = await requestWindowChange({
    operation: 'compare', snapshot: before.snapshot, jitter, colorTolerance, padding, near, isShow: isShow === true,
  })
  return range
}

