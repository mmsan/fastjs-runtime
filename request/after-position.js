// @id 57UZ2CkrknJApVwd6hgk8B
export async function main({id, data, context}) {
  let cb = f.afterPosition
  f.afterPosition = undefined
  await cb?.()
  return true
}


