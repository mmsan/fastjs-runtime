// @id 6ykJwRLqFbpVjvCzh7ZZtQ
import compressing from 'compressing';
const { isDirectory } = f.util


function rename (file, file_) {
  // language=HTML
  f.cmd(`
    rename "${file}" "${file_}"
  `)
}


export const getCmds = ({ files }) => {
  if (files) {
    let result = []
    let cmdsLow = []
    files.forEach(file => {
      !isDirectory(file) && ( file.endsWith('.docx') ||  file.endsWith('.xlsx')) && result.push({
        name: ` ➞ zip`,
        file
      })
      if (!isDirectory(file) && file.endsWith('.zip')) {
        let dir = _.replace(f.path.basename(file), /\.[A-Za-z0-9]+$/g, '')
        result.push({
          name: `unzip ➞ ${dir}`,
          file,
          dir,
        })
        cmdsLow.push({
          name: ` ➞ docx`,
          file
        })
        cmdsLow.push({
          name: ` ➞ xlsx`,
          file
        })

      }
    })

    return {
      cmdsHigh: result,
      cmds: [],
      cmdsLow
    }
  }
};

export const run = ({ file,name, dir }) => {
  if(_.startsWith(name, 'unzip')) {
    let parent = file.replace(f.path.basename(file), '')
    compressing.zip.uncompress(file,  f.path.join(parent, dir))
  }else if (name.endsWith('docx')) {
    let file_=_.replace(file, /\.zip$/g, '.docx')
    file_=f.path.basename(file_)
    rename(file, file_)
  } else if (name.endsWith('xlsx')) {
    let file_=_.replace(file, /\.zip$/g, '.xlsx')
    file_=f.path.basename(file_)
    rename(file, file_)
  } else if (file.endsWith('.docx')) {
    let file_=_.replace(file, /\.docx$/g, '.zip')
    file_=f.path.basename(file_)
    rename(file, file_)
  } else if (file.endsWith('.xlsx')) {
    let file_=_.replace(file, /\.xlsx$/g, '.zip')
    file_=f.path.basename(file_)
    rename(file, file_)
  }
};
