// @id 3UEMkVJI0zPAAViLvxZJFw
import {setTimeout as delay} from 'node:timers/promises'

/** Retry this replaceable checkpoint once when another connection is writing. */
async function saveManualInput(inputTime, value) {
  try {
    await f.db.hset('fast', 'timeInputManual', value)
  } catch(error) {
    if(error?.code !== 'ERR_SQLITE_ERROR' || (error.errcode & 0xff) !== 5) throw error
    await delay(250)
    if(f.timeInputManual === inputTime) await f.db.hset('fast', 'timeInputManual', value)
  }
}

export async function main({id, data, context}) {
  if(typeof f.shouldRecordManualInput === 'function' && !f.shouldRecordManualInput()) return
  const inputTime = f.timeInputManual = new Date()
  const value = f.moment().format('YYYY-MM-DD HH:mm:ss')
  f.debounce('_ado2s', () => saveManualInput(inputTime, value), {delay: 5000, leading: true})
}


