
// @id 1MhqpuS3haO1TVjavDWCBK

export const getCmds = async ({files}) => {
  if (files) {
    if (_.size(files) !== 1) return
    let file = files[0]
    if (!_.endsWith(file, '.bat')) return
    f.addRun({
      name: f.tLong({"zh-CN":"编辑","en":"Edit","zh-TW":"編輯","ja":"編集","es":"Editar","de":"Bearbeiten","fr":"Modifier", ko: "편집"}),
      isDefault: true,
      run: () => {
        f.editWithVscode({data:file})
      }
    })
  }
};
