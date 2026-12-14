// @id 52JIK7y0VTlEzZUedwjJZx
export function main({argStr, child, search}) {
  d`,aa ➞ α`
  d`,aa ] ➞ Α`
  d`  abr6ezg0ikhoptvxwynlsfu3`
  d`  αβγδεζηθικμορτνχωψπλξφυσ`
  d`  ΑΒΓΔΕΖΗΘΙΚΜΟΡΤΝΧΩΨΠΛΞΦΥΣ`
  let searchTrim = _.trim(search)
  let ks = 'abr6ezg0ikhoptvxwynlsfu3'
  let vs = 'αβγδεζηθικμορτνχωψπλξφυσ'
  let us = 'ΑΒΓΔΕΖΗΘΙΚΜΟΡΤΝΧΩΨΠΛΞΦΥΣ'
  if (new RegExp(`(^[${ks}])\\1$`, 'g').test(searchTrim)) {
    if (f.isDouble) {
      argStr += ','
    }

    for (let [k, v, u] of _.zip(_.toArray(ks), _.toArray(vs), _.toArray(us))) {
      if (k === searchTrim[0]) {
        if (f.isEditMd()) {
          switch (v) {
            case 'φ':
              v='varphi'
              if (_.endsWith(f.search, '  ')) {
                v='varPhi'
              }
              break;
            case 'ε':
              v='varepsilon'
              if (_.endsWith(f.search, '  ')) {
                v='varEpsilon'
              }
              break
            case 'γ':
            case 'δ':
            case 'θ':
            case 'λ':
            case 'ξ':
            case 'π':
            case 'σ':
            case 'υ':
            case 'ψ':
            case 'ω':
              if (_.endsWith(f.search, '  ')) {
                u='var'+_.upperFirst(f.greeks[v])
              }
              break
            default:
              break;
          }
          if (_.size(v)===1) {
            v=f.greeks[v]||v
          }

          if (_.size(v)>1) {
            v='\\'+v
          }
          if (_.size(u)>1) {
            u='\\'+u
          }
        }

        // language=HTML
        f.inputCode(argStr + `
          ${f.endsWithSpace ? u : v}
        `)
        break
      }
    }
    return true
  }
}




