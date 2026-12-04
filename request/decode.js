// @id 3R7D4W8KAE0jPUqASpKAag
export async function main({id, data, context}) {
  if(!data) return

  let text = data
  if(typeof text === 'string' && text.startsWith('***')) {
    text = f.encoder.decode(text)
    return {text}
  }
}


