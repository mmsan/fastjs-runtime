/// 文件
// @id 3XQLcw8PQlnxFlapqgTdUF
import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'

const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedCommandOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

export async function main({argStr, child}) {


  let {lastExpression, surplusNoLastExpression, argStrTrim, beginSpaceStr} = f.parseArgs(
    argStr)

  let filePath = f.util.unQuotes(argStrTrim)
  switch (child) {
    // region c# -------------------------------------------------------
    case '逐行 读取 读文件':
      // >>> cs
      f.inputCode(`
        var encode = Encoding.UTF8;
        using (var fs = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        {
          encode = EncodingType.GetType(fs);
        }
        using (var fs = new FileStream(filePath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) {
          using (var sr = new StreamReader(fs,encode)) {
            ${f.end}
          }
        }
      `)
      break
    // endregion

    // region java -----------------------------------------------------
    case '后缀':
      // >>> java

      f.inputCode(surplusNoLastExpression + `
        int dotIndex = ${lastExpression || '[[fileName]]'}.lastIndexOf(".");
        String suffix = dotIndex > -1 ? ${lastExpression || '[[fileName]]'}.substring(dotIndex) : "";
      `)

      break
    // endregion
    // region python ---------------------------------------------------
    case 'read 读取 读文件 - 字符串|二进制':
      // @i18n readPythonFile
      // >>> py
      this.arr.push(`'${filePath || f.n1}'`)
      this.demo=`file.write(${f.end})`
      if ((await f.matchPinyinInSearch('二进制') || hasLocalizedCommandOption('binary'))) {
        this.arr.push(`'rb'`)
        this.demo=f.end
      }
      f.inputCode(`
          with open(${_.join(this.arr, ', ')}) as file:
              ${this.demo}
      `)
      break
    case 'readline 按行 逐行 读取 ':
      // >>> py
      f.inputCode(`
          try:
              file = open('${filePath || f.n1}')
              line = file.readline()
              while True:
                  line = file.readline()
                  if not line:
                      break
                  ${f.end}
              file.close()
          except Exception as e:
              print(f'${f.tLong({"zh-CN": "文件不存在", "en": "File does not exist", "zh-TW": "檔案不存在", "ja": "ファイルが存在しません", "es": "El archivo no existe", "de": "Datei existiert nicht", "fr": "Fichier introuvable", ko: "파일이 없습니다"})}${filePath ? ': ' + filePath : ''}')
      `)

      break
    case 'write 写入 写文件 - 字符串|二进制 追加':
      // @i18n writePythonFile
      // >>> py
      this.arr.push(`'${filePath || f.n1}'`)
      if ((await f.matchPinyinInSearch('追加') || hasLocalizedCommandOption('append'))) {
        this.isAppend = true
      }

      this.demo=`file.write(${f.end})`
      if ((await f.matchPinyinInSearch('二进制') || hasLocalizedCommandOption('binary'))) {
        if (this.isAppend) {
          this.arr.push(`'ab'`)
        } else {
          this.arr.push(`'wb'`)
        }
        this.demo=f.end
      } else {
        if (this.isAppend) {
          this.arr.push(`'a'`)
        } else {
          this.arr.push(`'w'`)
        }
      }

      // language=Python
      f.inputCode(`
          with open(${_.join(this.arr, ', ')}) as file:
              ${this.demo}
      `)
      break
    case '遍历目录':
      // >>> py
      f.currentImport = 'import os'
      // language=Python
      f.inputCode(`
          for e in ${f.fDot}os.listdir('${filePath || '[[path]]'}'):
              if ${f.fDot}os.path.isdir(e):
                  ${f.end}
      `)

      break
    case 'download 下载':
      // >>> py
      // language=Python
      f.inputCode(`
          def download(url, fileName):
              req = urllib.request.urlopen(url)
              data = req.read()
              with open(fileName, 'wb') as file:
                  file.write(data)
      `)
      break
    case 'open':
      // >>> py
      // language=Python
      f.inputCode(f.beforeLastExpression + `
          with open(${lastExpression || f.n1}) as ${f.n2}:
              ${f.end}
      `)
      break
    // endregion

    // region js -------------------------------------------------------
    case 'read 读取 读文件  ':
      // @i18n readJsFile
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        f.fs.readFileSync(${lastExpression || '[[filePath]]'}).toString()
      `)
      break
    case 'write 写入 写文件 ':
      // @i18n writeJsFile
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        f.fs.writeFileSync('[[filePath]]', ${lastExpression || '[[text]]'})
      `)
      break
    case '遍历-目录 简单1 同步1':
      // >>> js
      if(f.has1){
        // language=HTML
        await f.inputSync(f.beforeLastExpression + `
          ${f.fDot}fs.readdirSync(${f.lastExpression||`${f.end}`})
        `)
        // language=HTML
        f.info(`
          ➞ ${f.tLong({"zh-CN": "子文件名(非路径)", "en": "Child file names, not paths", "zh-TW": "子檔案名稱（非路徑）", "ja": "子ファイル名（パスではない）", "es": "Nombres de archivos secundarios, no rutas", "de": "Untergeordnete Dateinamen, keine Pfade", "fr": "Noms des fichiers enfants, pas les chemins", ko: "경로가 아닌 하위 파일 이름"})} //<arr>//
        `)
        return
      }

      if(!/^[a-zA-Z$_][a-zA-Z$0-9_.()\[\]]*$/g.test(f.trimmedArgText)) {
        f.trimmedArgText = _.replace(f.trimmedArgText, /\\/g, '\\\\')
        if(f.trimmedArgText) {
          f.trimmedArgText=`'${f.trimmedArgText}'`
        }
      }

      f.inputCode(f.leadingWhitespace + `
        f.util.readDir(${f.trimmedArgText || "'[[path]]'"}, {
          deepness: 0,
          dirCallback: (dirPath) => {},
          fileCallback: ({filePath, parentPath}) => {
            ${f.end}
          },
        })
      `)
      break
    // endregion

    default:
      break
  }

}




