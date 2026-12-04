// @id 1VR4nIPuyd7Mp61dbEnJMG
export async function main({id, data, context}) {
  _.forOwn(data, (datum, k) => {
    f.saveBase64Temp(datum,k)
  })

  await f.responseCommon({
    id,
  })
}


