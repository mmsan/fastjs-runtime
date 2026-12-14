/// 防抖
// @id 2Y4uuQCX48yaDnmAfPJkyU
export async function main({argStr, child}) {

  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let funName = lastExpression || '[[funName]]'

  switch(child) {
    case 'js':
      let timeId = f.util.getTimeId()
      if(f.isEditFast()) {
        // language=JavaScript
        f.inputCode(`
          f.debounce('${timeId}', () => {
            ${f.end}
          })
        `)
      } else {
        // language=JavaScript
        f.inputCode(`
          f.debounce(this, '${f.util.getTimeId()}', () => {
            ${f.end}
          })
        `)
      }

      break
    case '防抖方法 - 模版 demo':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        /**
         * ${f.t('防抖')}
         * @param context ${f.t('上下文 vue 的 this')}
         * @param key ${f.t('标识 与同一 context 的其他防抖区分')}
         * @param cb ${f.t('执行方法')}
         * @param delay ${f.t('延迟')}
         */
        export function debounce(context, key, cb, options = {}) {
          options.delay = options.delay || 150
          options.args = options.args || []
          context['__cb' + key] = cb
          if(!context[key]) {
            context[key] = _.debounce(function() {
              context['__cb' + key](...arguments)
            }, options.delay, options)
          }
          context[key](...options.args)
        }
      `)
      break
    case '节流方法 - 模版 demo':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        /**
         * ${f.t('节流')}
         */
        export function throttle(context, key, cb, wait = 500, options = {}) {
          options.args = options.args || []
          context['__cb' + key] = cb
          if(!context[key]) {
            context[key] = _.throttle(function() {
              context['__cb' + key](...arguments)
            }, wait, options)
          }
          context[key](...options.args)
        }
      `)
      break
    default:

      break
  }

}



