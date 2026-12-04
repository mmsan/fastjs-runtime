// 字符长度
// @id 6eSb7BMWKEfY7d8TIiocVW

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (text.length < 4) return

  return {
    cmdsHigh: [],
    cmds: [],
    cmdsLow: [
      {
        name: `[len .${f.tLong({"zh-CN": "长", "en": "Length", "zh-TW": "長", "ja": "長さ", "es": "Longitud", "de": "Länge", "fr": "Longueur", ko: "길이"})}] ${text.length}`,
        tip: `${f.tLong({"zh-CN": "选中字符串长度为", "en": "Selected string length is", "zh-TW": "選取字串長度為", "es": "La longitud del texto seleccionado es", "ja": "選択した文字列の長さ:", "de": "Länge der ausgewählten Zeichenfolge:", "fr": "Longueur de la chaîne sélectionnée :", ko: "선택한 문자열의 길이"})} ${text.length}`
      }],
  }
};

export const run = ({name}) => {
  f.info(name, true)
};
