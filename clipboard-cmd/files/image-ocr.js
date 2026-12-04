
// @id 1gYdQXcCzn1iVGhwDW2IOp


export const getCmds = async ({files, imagePngBuffer}) => {
  if (files || imagePngBuffer) {
    let imgs = []
    let miniSize = 15_000
    
    if (imagePngBuffer) {
      imgs.push(imagePngBuffer)
      f.addRun({
        name: `base64 ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`,
        run: async () => f.copyText(f.fileToBase64(imagePngBuffer, 'image/png')),
        isDefault: imagePngBuffer.length < miniSize,
      })
    }
    
    for (let file of files || []) {
      if (!f.isImgFile(file)) continue
      
      imgs.push(file)
      
      if (_.size(files) === 1) {
        let base64 = f.fileToBase64(file)
        f.addRun({
          name: `base64 ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`,
          isDefault: f.fileSize(file) < miniSize,
          run: async () => f.copyText(base64),
        })
      }
    }

    if (imgs.length > 0) {
      let data=await f.ocr(imgs[0])
      if (!data) return

      let text = ''
      let nextLineHeight = 0 // 下一行的高度
      for (let i = 0; i < data.length; i++) {
        // 合并同一行的数据
        if (i < data.length - 1) {
          nextLineHeight = data[i + 1][0][1]
          // 判断判断同一行的依据是 两段的行高差 小于 行高的一半
          if (
            Math.abs(data[i][0][1] - nextLineHeight) <
            data[i][0][3] / 2
          ) {
            text += data[i][1] + ' '
          } else {
            text += data[i][1] + '\n'
          }
        } else {
          text += data[i][1]
        }
      }

      if (!text.trim()) return
      
      f.info(`
        'xx
        ${text}
        '
       `, false, {tag: 'ocrJs'})
    }
  }
};
