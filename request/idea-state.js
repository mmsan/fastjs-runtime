
// @id 4LC7VQMsUuMyWPndVf4jbL
export async function main({id, data, context}) {
  let res = await f.getIdeaStateOcr(data)
  await f.responseCommon({
    id,
    ...res,
  })
}


