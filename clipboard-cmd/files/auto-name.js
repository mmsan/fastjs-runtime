// @id 7VvQMqYZz2DMIx5PA7qunt
export const getCmds = ({files}) => {
  if (files) {
    if (_.size(files)!==1) return
    if (!/\s*-\s*副本/g.test(_.first(files))) return

    return {
      cmdsHigh: [{
        name: f.tLong({"zh-CN":"去除 副本","en":"Remove copy","zh-TW":"移除副本字樣","ja":"コピーの表記を削除","es":"Quitar «copia»","de":"„Kopie“ entfernen","fr":"Supprimer « copie »", ko: "사본 제거"}),
        files,
      }],
      cmds: [],
      cmdsLow: []
    }

  }
};

export const run = ({files}) => {
  f.fs.renameSync(files[0], _.replace(files[0], /\s*-\s*副本/g, ''))
};
