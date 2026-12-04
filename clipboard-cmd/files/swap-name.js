
// @id 2iSg8ouUsuUA5WuPLW4org
export const getCmds = ({files}) => {
  if (files) {
    if (_.size(files)!==2) return



    return {
      cmdsHigh: [{
        name: f.tLong({"zh-CN":"交换文件名","en":"Swap filenames","zh-TW":"交換檔名","ja":"ファイル名を交換","es":"Intercambiar nombres de archivo","de":"Dateinamen tauschen","fr":"Échanger les noms de fichiers", ko: "파일 이름 맞바꾸기"}),
        files,
      }],
      cmds: [],
      cmdsLow: []
    }

  }
};

export const run = ({files}) => {
  let p=f.path.dirname(files[0])
  let basenames = _.map(files, (file, k) => f.path.basename(file))
  let tempname = f.path.join(p, _.uniqueId()+basenames[1])
  f.fs.renameSync(files[0], tempname)
  f.fs.renameSync(files[1], f.path.join(p, basenames[0]))
  f.fs.renameSync(tempname, f.path.join(p, basenames[1]))
};
