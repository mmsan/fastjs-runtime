// 全角 ➞ 半角
// @id 71ePWOr1r1DEVbq1UfED03

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return

  if (!f.hasCnPunctuation(text)) return

  let text_ = f.toEnPunctuation(text)

  return {
    cmdsHigh:[{name: f.tLong({"zh-CN":"标点: 中 ➞ 英","en":"Punctuation: Chinese ➞ English","zh-TW":"標點：中文 ➞ 英文","ja":"句読点：中国語 ➞ 英語","es":"Puntuación: chino ➞ inglés","de":"Satzzeichen: Chinesisch ➞ Englisch","fr":"Ponctuation : chinois ➞ anglais", ko: "문장 부호: 중국어 ➞ 영어"}), text_}],
    cmds:[],
    cmdsLow:[]
  }

};

export const run = ({text_}) => {
  const input = f.input
  input.inputString(text_)
};



