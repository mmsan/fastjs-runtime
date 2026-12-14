// >>> .*Test\.java\b.*
// @id 7KkDcRGjVZ2xMOkfWjfV4r
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  switch (child) {
    case 'test 测试方法':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        @Test
        void [[(demo)]]() {
          ${f.end}
        }
      `)
      break
    case 'equals 相等':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        assertEquals(${lastExpression||f.n1}, ${f.end});
      `)
      break
    case 'fail 失败 不通过':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        fail();
      `)
      break
    case 'true 真':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        Assert.assertTrue(${lastExpression||f.n1});
      `)
      break
    case 'false 假':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        assertFalse(${lastExpression||f.n1});
      `)
    case 'null 空':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        assertNull(${lastExpression||f.n1});
      `)
    case 'notNull 非空':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        assertNotNull(${lastExpression||f.n1});
      `)
      break
    default:
      break

  }

}


