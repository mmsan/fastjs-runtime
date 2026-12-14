// >>> .*\.(spec|test)\.js.*
// @id 6e6gcZUzjaB27VBnruhhGn
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let not=(_.includes(child, '不') || _.includes(child, 'not'))?'.not.':'.'

  let funName=_.split(child, /\s+/g, 1)
  function input (hasArg=true) {
    // language=JavaScript
    f.inputCode(surplusNoLastExpression + `
      expect(${lastExpression || f.n1})${not}${funName}(${hasArg?f.end:''})
    `)
  }

  switch (child) {
    case 'describe 描述':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        ${funName}('${f.util.unQuotes(lastExpression)||f.n1}', () => {
          test('${f.n2}', () => {
            ${f.end}
          })
        })
      `)
      break
    case 'it 测试':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        ${funName}('${f.util.unQuotes(lastExpression)||f.n1}', () => {
          ${f.end}
        })
      `)
      break
    case 'toBe 相等':
      // @i18n expectToBe
    case 'toBe 不等':
      // @i18n expectNotToBe
    case 'toEqual 相等':
      // @i18n expectToEqual
    case 'toEqual 不等':
      // @i18n expectNotToEqual
    case 'toStrictEqual 绝对相等':
      // @i18n expectToStrictEqual
    case 'toStrictEqual 不 绝对相等':
      // @i18n expectNotToStrictEqual
    case 'toBeCloseTo 小数相等':
      // @i18n expectToBeCloseTo
    case 'toBeCloseTo 不等 小数':
      // @i18n expectNotToBeCloseTo
    case 'toBeGreaterThan 大于':
      // @i18n expectToBeGreaterThan
    case 'toBeGreaterThan 不大于':
      // @i18n expectNotToBeGreaterThan
    case 'toBeGreaterThanOrEqual 大于等于':
      // @i18n expectToBeGreaterThanOrEqual
    case 'toBeGreaterThanOrEqual 不大于等于':
      // @i18n expectNotToBeGreaterThanOrEqual
    case 'toBeLessThan 小于':
      // @i18n expectToBeLessThan
    case 'toBeLessThan 不小于':
      // @i18n expectNotToBeLessThan
    case 'toBeLessThanOrEqual 小于等于':
      // @i18n expectToBeLessThanOrEqual
    case 'toBeLessThanOrEqual 不小于等于':
      // @i18n expectNotToBeLessThanOrEqual
    case 'toContain 包含':
      // @i18n expectToContain
    case 'toContain 不包含':
      // @i18n expectNotToContain

    case 'toMatch 匹配':
    case 'toMatchObject 不匹配':
      // @i18n expectNotToMatchObject
    case 'toMatchObject 匹配对象':
      // @i18n expectToMatchObject
    case 'toMatchObject 不匹配对象':
      // @i18n expectNotToMatchObjectShape
    case 'toHaveProperty 有属性':
      // @i18n expectToHaveProperty
    case 'toHaveProperty 不有属性':
      // @i18n expectNotToHaveProperty
    case 'toHaveLength 长度为':
      // @i18n expectToHaveLength
    case 'toHaveLength 长度不为':
      // @i18n expectNotToHaveLength
      input()
      break
    case 'toBeNull 为空':
      // @i18n expectToBeNull
    case 'toBeNull 不为空':
      // @i18n expectNotToBeNull
    case 'toBeFalsy 假':
      // @i18n expectToBeFalsy
    case 'toBeFalsy 不假':
      // @i18n expectNotToBeFalsy
    case 'toBeTruthy 真':
      // @i18n expectToBeTruthy
    case 'toBeTruthy 不真':
      // @i18n expectNotToBeTruthy
    case 'toBeDefined 定义':
    case 'toBeUndefined 未定义':
    case 'toHaveReturned 有返回值':
      // @i18n expectToHaveReturned
    case 'toHaveReturned 不有返回值':
      // @i18n expectNotToHaveReturned
      input(false)
      break

    case 'toThrow 异常':
      // @i18n expectToThrow
    case 'toThrow 不异常':
      // @i18n expectNotToThrow
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        expect(() => {
          ${lastExpression || f.n1}
        })${not}${funName}()
      `)
      break
    default:
      break

  }

}


