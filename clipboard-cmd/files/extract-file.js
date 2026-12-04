// @id 7c7ijQ79J0TcS6wWAOSRni
const { isDirectory } = f.util




export const getCmds = ({ files }) => {
  if (_.size(files)<=3 || !_.every(files, file => isDirectory(file))) return

  return {
    cmdsHigh: [{
      name: f.tLong({"zh-CN":"提取文件 ➞ 当前目录","en":"Extract files ➞ current directory","zh-TW":"提取檔案 ➞ 目前目錄","ja":"ファイルを抽出 ➞ 現在のディレクトリ","es":"Extraer archivos ➞ directorio actual","de":"Dateien extrahieren ➞ aktuelles Verzeichnis","fr":"Extraire les fichiers ➞ dossier actuel", ko: "파일 압축 풀기 ➞ 현재 폴더"}),
      files,
    }],
    cmds: [],
    cmdsLow: []
  }
};

export async function run({files}) {
  let dir = f.path.dirname(files[0])

  let list = []
  let names = []

  _.forEach(files, (d, i) => {
    f.util.readDir(d, {
      deepness: 13,
      fileCallback: ({filePath}) => {
        if (!isDirectory(filePath)) {
          const name = f.path.basename(filePath)
          if (_.includes(names, name)) {
            throw new Error(f.tLong({"zh-CN": "有同名文件", "en": "A file with the same name already exists", "zh-TW": "有同名檔案", "es": "Ya existe un archivo con el mismo nombre", "ja": "同名のファイルが既に存在します", "de": "Eine Datei mit demselben Namen ist bereits vorhanden", "fr": "Un fichier portant le même nom existe déjà", ko: "같은 이름의 파일이 이미 있습니다"}))
          }
          names.push(name)
          list.push(filePath)
        }
      },
    })
  })


  for(const file of list) {
    const target = f.path.join(dir, f.path.basename(file))
    if(f.fs.existsSync(target)) throw new Error(`${f.tLong({"zh-CN": "目标文件已存在", "en": "Target file already exists", "zh-TW": "目標檔案已存在", "es": "El archivo de destino ya existe", "ja": "対象ファイルは既に存在します", "de": "Die Zieldatei ist bereits vorhanden", "fr": "Le fichier cible existe déjà", ko: "대상 파일이 이미 있습니다"})}: ${target}`)
    await f.fs.rename(file, target)
  }
}
