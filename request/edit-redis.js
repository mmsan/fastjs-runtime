// @id 3JydFAdtivc5TjguuWQxD1
export async function main({id, data, context}) {
  if(!data) return

  let ks = _.split(data, /---/g)
  let [k1, k2] = _.takeRight(ks, 2)

  let text = (await f.redis.hget(k1, k2)) || ''
  let file = f.path.join(f.tempDir(), 'edit', data + '.md')
  try {
    f.fs.writeFileSync(file, text)
  } catch (e) {
    let md5 = f.md5(k2)
    f.setNameByMd5(md5, k2)
    data = f.replaceLast(data, k2, md5)
    file = f.path.join(f.tempDir(), 'edit', data + '.md')
    f.fs.writeFileSync(file, text)
  }
  f.editWithCode(file)
}


