// @id 2U7hYL98ILFkHGVAONzfCC
export async function main({id, data, context}) {
  let t = 'xx'
  let last
  while (t) {
    if (f.fast.currentWindow.process !== 'WINWORD') break
    t = await csrUntil(t => (/,\r?\n$/g.test(t) || _.size(t) > 40) && _.endsWith(t, ','))


    let isNotNew = _.includes(t, ')')

    if (f.fast.currentWindow.process !== 'WINWORD') break

    if (!isNotNew) {
      // language=HTML
      await f.scriptSync(`
        alt
        h
        sleep 30
        f
        r
        sleep 30
        enter
      `)
    }


    if (f.fast.currentWindow.process !== 'WINWORD') break

    // language=HTML
    await f.scriptSync(`
      ctrl shift right
      right
    `)
    await f.responseCommon({
      id,
    })

    while (await f.ctrlC()) {
      await f.sleep(8)
    }
    last = t
  }
}

async function csrUntil(cb) {
  let last = ''
  let t
  let now = new Date()
  let iSpace = 0
  let isNear = false

  while (true) {
    if (f.fast.currentWindow.process !== 'WINWORD') break
    // language=HTML
    await f.scriptSync(`
      ctrl shift right (${isNear ? 1 : 5})
    `)

    t = await f.ctrlCUntilNotEmpty()

    if (_.includes(t, ')')) {
      // language=HTML
      await f.scriptSync(`
        left
        ctrl right
      `)
      return await csrUntil(cb)
    }
    if (!isNear) {
      let sub = _.size(t) - 40
      if (sub > 0) {
        isNear = true
        // language=HTML
        await f.scriptSync(`
          ctrl shift left(${sub})
        `)
      }
      continue
    }
    if (cb(t)) break
    if (iSpace > 3 && new Date() - now > 2000) {
      break
    }
    last = t

    if (_.isEmpty(_.trim(last))) {
      iSpace++
    }
  }


  return t
}


