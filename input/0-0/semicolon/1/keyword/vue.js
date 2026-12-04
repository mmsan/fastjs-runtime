// @id 6guLFCstda2xuQ3AYY3WHl
let method = 'method'
let prop = 'prop'
let xml = 'xml'
let keyword = {
  data: method,
  mounted: method,
  activated: method,
  methods: prop,
  props: prop,
  computed: prop,
  components: prop,
  watch: prop,
  template: xml,
  style: xml,
}


export function main({argStr, search}) {
  if (!f.isEditVue()) return

  _.forOwn(keyword, async (v, k) => {
    if (_.startsWith(k, _.trim(search))) {
      await goto(k, v, argStr)
    }
  })
}

async function goto(cmdStr, type, argStr) {
  f.lastInputTime = new Date()
  f.input.inputString(argStr)
  await f.sleep(200)
  switch (type) {
    case 'method':
      if (cmdStr==='data') {
        find('export default')
        break
      }
      find(` ${cmdStr}`)
      break
    case 'prop':
      find(`  ${cmdStr}:`)
      break
    case 'xml':
      find(`<${cmdStr}`)
      break
    default:
      break
  }
}

function find(str) {
  // language=HTML
  f.input.scriptWithoutHotkey(`
    ctrl f
    sleep 200
    "${str}"
    sleep 100
    enter
    sleep 100
    esc
    sleep 100
    right
  `)
}




