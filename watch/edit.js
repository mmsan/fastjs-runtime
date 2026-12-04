
// @id 0sa4rLJ0DtezBjIUSOcq1c
import {dbManager, databaseEdit} from '../utils/script-db-manager.js'

export const watchPath = f.path.join(f.tempDir(), 'edit');
// The edit directory is created on demand; keep its existing parent watched.
export const watchParent = true;

export const run = async ({fileName, eventType, watchPath}) => {
  let filePath = f.path.join(watchPath, fileName)
  if(!(eventType === 'change' && f.fs.existsSync(filePath))) return

  let name = _.replace(fileName, /\.[^.]+$/g, '')

  let suffix = _.last(fileName.match(/\.[a-z]+$/g))
  let names = _.split(name, /---/g)
  let event = names.shift()
  let text = f.fs.readFileSync(filePath).toString()
  if(suffix === '.yml') {
    text = JSON.stringify(f.yml.parse(text))
  }
  let simpleText = text.substring(0, 30)
  if(_.size(simpleText) === 30) {
    simpleText = simpleText.substring(0, _.size(simpleText)-1)+' //...//'
  }
  simpleText = _.replace(simpleText, /\r?\n/g, '\\n')
  switch(event) {
    case 'db-manager':
    case 'db':
    case 'redis':
    {
      const store = event === 'db-manager' ? dbManager : event === 'db' ? f.db : f.redis
      let [type, k1, k2] = names
      if(event === 'db-manager') {
        const edit = databaseEdit(names[0])
        ;({type, key: k1, member: k2} = edit)
      } else {
        k2 = k2&&((await f.getNameByMd5(k2))||k2)
      }
      let typeOld = await store.type(k1)
      if(event === 'db-manager' && typeOld !== type) {
        throw new Error('Database value was deleted or its type changed. Reopen it from the database command.')
      }
      if(typeOld !== type) {
        let len=0
        switch (typeOld) {
          case 'hash':
            len = await store.hlen(k1)
            break
          case 'list':
            len = await store.llen(k1)
            break
          case 'zset':
            len = await store.zcard(k1)
            break
          case 'set':
            len = await store.scard(k1)
            break
          default:
            break
        }
        if(len>3) {
          f.error(f.t('Manual cleanup required for key:') + ` [${k1}] (${len} records, ${typeOld} ➞ ${type})`, true)
          return
        }
      }

      switch(type) {
        case 'hash':
          if(!k2) f.error(f.t('Missing subkey in file:') + ` ${fileName}`, true)

          await store.hset(k1, k2, text)
          break
        case 'list':
          if(!k2) f.error(f.t('Missing index in file:') + ` ${fileName}`, true)
          await store.lset(k1, k2, text)
          break
        case 'string':
          if(!k1) f.error(f.t('Missing key in file:') + ` ${fileName}`, true)
          await store.set(k1, text)
          break
        default:
          f.error(f.t('Unsupported data type:') + ` ${name}`, true)
          return
      }
      // language=HTML
      f.info(`
        ${`++[${f.t('Edit')} ${event}]++ ${simpleText} ➞ ${name}`}
      `)
      break
    }
    case 'clipboard':
      f.copyText(text)
      // language=HTML
      f.info(`
        ${`**[${f.t('Edit clipboard')}]** ${simpleText} ➞ ${name}`}
      `)
      break
    default:
      break
  }
};
