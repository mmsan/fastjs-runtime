// @id 6ZSxP63nxN3qeETByv2ZLk
import * as getMathjax from "../text/get-mathjax.js";



export const getCmds = ({html}) => {
    let start = html.indexOf('<!--StartFragment-->')
    let end = html.indexOf('<!--EndFragment-->')
    html = html.substring(start, end)
  
    return getMathjax.getCmds({text: html})
  };




