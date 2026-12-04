// yml array ➞ json
// @id 5GUNYsoq3Bxm43mrslCJ9R

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (text.includes('=')) return;

  let o
  try {
    o = f.yml.parse(text)
  } catch (e) {
    return
  }



  if (o instanceof Array) {
    let results=[]
    results.push({name:` ➞ json ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`, out:JSON.stringify(o)})
    results.push({name:` ➞ toString ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`, out:o.toString()})
    return results

  }





};

export const run = ({out}) => {
  f.input.copy(out)
};
