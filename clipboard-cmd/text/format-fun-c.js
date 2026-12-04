// C 方法 ➞ 原型
/*

void swap(int* a, int* b) {
└──────────────────────────┴── ➞ 方法原型: void swap(int* a, int* b);
  int temp = *a;
  *a = *b;
  *b = temp;
}

 */
// @id 16fI3Tl3sK7orXRLxzJ9LR


export const getCmds = ({isForCode, text, lines}) => {
  if (isForCode) return

  if (!f.isC()) return
  if (_.size(lines) > 2) return
  if (!/\)\s*{\s*$/g.test(text)) return
  text = _.replace(text, /(?<=\))\s*\{\s*$/g, '')+';'
  f.addRun({
    name: f.tLong({"zh-CN":"原型 ➞ 剪切板","en":"Prototype ➞ Clipboard","zh-TW":"原型 ➞ 剪貼簿","ja":"プロトタイプ ➞ クリップボード","es":"Prototipo ➞ Portapapeles","de":"Prototyp ➞ Zwischenablage","fr":"Prototype ➞ Presse-papiers", ko: "프로토타입 ➞ 클립보드"}),
    isDefault: true,
    run: () => {
      f.copyText(text)
    }
  })
};



