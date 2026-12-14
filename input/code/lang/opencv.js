/// cv
// @id 6LRK9oH2tFWhUykgemzMBI
// >>> py
export function main({argStr, child}) {

  let re

  let {
    argStrTrim,
    beginSpaceStr,
    lastExpression,
    surplusNoLastExpression,
    surplusNoArgs,
    args,
    argsAll
  } = f.parseArgs(argStr)
  let arg1 = _.get(args, `[0]`)
  let arg2 = _.get(args, `[1]`)

  argStrTrim = argStrTrim || f.end

  let varName = argsAll[0]
  let v = argStr.replace(varName, '').trim()

  let funcArg = v

  if (varName && !v) {
    v = varName
  }

  let funName = f.getFunName(child)


  let className = _.upperFirst(lastExpression)


  switch (child) {

    case '引入 import opencv cv':
      // language=Python
      f.inputCode(`
          import cv2 as cv
      `)
      break
    case '窗口 window':
      f.inputCode(`
          cv.namedWindow('img')
          ${f.end}

          cv.waitKey(0)
          cv.destroyWindow('img')
      `)
      // language=HTML
      f.info(`
        cv.namedWindow('img', cv.WINDOW_NORMAL) // ${f.tLong({"zh-CN": "可调整窗口大小 默认: WINDOW_AUTOSIZE", "en": "Resizable window; default: WINDOW_AUTOSIZE", "zh-TW": "可調整視窗大小；預設：WINDOW_AUTOSIZE", "ja": "サイズ変更可能なウィンドウ。既定：WINDOW_AUTOSIZE", "es": "Ventana redimensionable; predeterminado: WINDOW_AUTOSIZE", "de": "Größenveränderbares Fenster; Standard: WINDOW_AUTOSIZE", "fr": "Fenêtre redimensionnable ; valeur par défaut : WINDOW_AUTOSIZE", ko: "크기 조절 가능한 창. 기본값: WINDOW_AUTOSIZE"})}
      `)
      break

    case 'imread read':
      f.inputCode(`
          ${_.includes(surplusNoLastExpression, '=')?'':'[[(img)]] = '}cv.${funName}(${lastExpression || '[[file]]'})
      `)
      // language=HTML
      f.info(`
        cv.imread(file, cv.IMREAD_COLOR)

        cv.IMREAD_COLOR：${f.tLong({"zh-CN": "默认, 加载彩色图像。任何图像的透明度都会被忽视", "en": "Default: load a color image, ignoring any transparency", "zh-TW": "預設，載入彩色影像，忽略任何透明度", "ja": "既定：カラー画像を読み込み、透明度は無視", "es": "Predeterminado: cargar una imagen en color e ignorar su transparencia", "de": "Standard: Farbbild laden und Transparenz ignorieren", "fr": "Par défaut : charger une image en couleur en ignorant la transparence", ko: "기본값: 투명도를 무시하고 컬러 이미지로 불러오기"})}
        cv.IMREAD_GRAYSCALE：${f.tLong({"zh-CN": "以灰度模式加载图像", "en": "Load the image in grayscale", "zh-TW": "以灰階模式載入影像", "ja": "グレースケールで画像を読み込む", "es": "Cargar la imagen en escala de grises", "de": "Bild in Graustufen laden", "fr": "Charger l’image en niveaux de gris", ko: "회색조 이미지로 불러오기"})}
        cv.IMREAD_UNCHANGED：${f.tLong({"zh-CN": "加载图像，包括alpha通道", "en": "Load the image including the alpha channel", "zh-TW": "載入影像，包括 alpha 通道", "ja": "アルファチャンネルを含めて画像を読み込む", "es": "Cargar la imagen incluido el canal alpha", "de": "Bild einschließlich Alphakanal laden", "fr": "Charger l’image avec le canal alpha", ko: "알파 채널을 포함하여 이미지 불러오기"})}
      `)
      break
    case 'imread read 灰度':
      // @i18n readGrayscaleImage
      f.inputCode(`
          ${_.includes(surplusNoLastExpression, '=')?'':'[[(img)]] = '}cv.${funName}(${lastExpression || '[[file]]'}, cv.IMREAD_GRAYSCALE)
      `)
      // language=HTML
      f.info(`
        cv.imread(file, cv.IMREAD_COLOR)

        cv.IMREAD_COLOR：${f.tLong({"zh-CN": "默认, 加载彩色图像。任何图像的透明度都会被忽视", "en": "Default: load a color image, ignoring any transparency", "zh-TW": "預設，載入彩色影像，忽略任何透明度", "ja": "既定：カラー画像を読み込み、透明度は無視", "es": "Predeterminado: cargar una imagen en color e ignorar su transparencia", "de": "Standard: Farbbild laden und Transparenz ignorieren", "fr": "Par défaut : charger une image en couleur en ignorant la transparence", ko: "기본값: 투명도를 무시하고 컬러 이미지로 불러오기"})}
        cv.IMREAD_GRAYSCALE：${f.tLong({"zh-CN": "以灰度模式加载图像", "en": "Load the image in grayscale", "zh-TW": "以灰階模式載入影像", "ja": "グレースケールで画像を読み込む", "es": "Cargar la imagen en escala de grises", "de": "Bild in Graustufen laden", "fr": "Charger l’image en niveaux de gris", ko: "회색조 이미지로 불러오기"})}
        cv.IMREAD_UNCHANGED：${f.tLong({"zh-CN": "加载图像，包括alpha通道", "en": "Load the image including the alpha channel", "zh-TW": "載入影像，包括 alpha 通道", "ja": "アルファチャンネルを含めて画像を読み込む", "es": "Cargar la imagen incluido el canal alpha", "de": "Bild einschließlich Alphakanal laden", "fr": "Charger l’image avec le canal alpha", ko: "알파 채널을 포함하여 이미지 불러오기"})}
      `)
      break

    case 'imwrite write':
      // language=Python
      f.inputCode(`
          cv.${funName}('[[path]]', ${lastExpression || '[[img]]'})
      `)
      break
    case 'imshow show':
      f.inputCode(surplusNoLastExpression+`
          cv.${funName}('[[(img)]]', ${lastExpression})
      `)
      break
    case 'waitKey':
      f.inputCode(surplusNoLastExpression+`
          cv.${funName}(${lastExpression||'0'})
      `)
      break
    case 'cv zeros':
      if (!arg2) {
        arg2 = lastExpression
      }
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.zeros((${arg1 || '[[height(500)]]'}, ${arg2 || '[[width(500)]]'}, 3), np.uint8)
      `)
      break
    case 'cv ones':
      if (!arg2) {
        arg2 = lastExpression
      }
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.ones((${arg1 || '[[height(500)]]'}, ${arg2 || '[[width(500)]]'}, 3), np.uint8)
      `)
      break
    case 'full fill':
      if (!arg2) {
        arg2 = lastExpression
      }
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.full((${arg1 || '[[height(500)]]'}, ${arg2 || '[[width(500)]]'}, 3), (35, 32, 31), np.uint8)
      `)
      break
    case 'line 画线':
      f.inputCode(surplusNoLastExpression + `
          cv..${funName}(${lastExpression || 'img'}, ([[startX]], [[startY]]), ([[endX]], [[endY]]), (0, 150, 0),2)
      `)
      break
    case 'rectangle 画矩形':
      f.inputCode(surplusNoLastExpression + `
          cv.${funName}(${lastExpression || 'img'}, ([[startX]], [[startY]]), ([[endX]], [[endY]]), (0, 150, 0), 2)
      `)
      break
    case 'circle 画圆':
      f.inputCode(surplusNoLastExpression + `
          cv.${funName}(${lastExpression || 'img'}, ([[X]], [[Y]]), [[radius]], (0, 150, 0), 2)
      `)
      break
    case 'putText 文本':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          cv.${funName}(${lastExpression || 'img'}, '[[text]]', ([[X]], [[Y]]), cv.FONT_HERSHEY_SIMPLEX, 1, (0, 150, 0), 1, cv.LINE_AA)
      `)
      break



    default:
      break
  }

  re && f.input.inputString(argStr + re)
}



