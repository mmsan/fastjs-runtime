// >>> go
// @id 0kqYTwOe3AavWpUt6IrJTd

const types = ['string', 'int8', 'int16', 'int32', 'int64', 'int', 'float32', 'float64', 'float', 'double']

export async function main({argStr, child}) {


  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  let isVarLastExpression = /[a-zA-Z$_][a-zA-Z$\d_]*/g.test(lastExpression)

  let isTypeLastExpression = types.includes(lastExpression)

  let letStr = surplusNoLastExpression.trim() ? '' : `${isTypeLastExpression ? '[[varName]]' : (lastExpression || '[[varName]]')} := `

  let abbr = _.toLower(_.first(lastExpression))

  let funName = _.first(_.split(child, /\s+/))

  function typeLastExpression() {
    if(isTypeLastExpression) {
      switch(lastExpression) {
        case 'float':
          lastExpression = 'float32'
          break
        case 'double':
          lastExpression = 'float64'
          break
        default:
          break
      }
    }
  }

  switch(child) {
    // region 基础 -----------------------------------------------------
    case 'g':
      if(lastExpression) {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          go ${lastExpression || ''}
        `)
      } else {
        f.inputCode(surplusNoLastExpression + `
          go func(){
            ${f.end}
          }()
        `)
      }

      break
    case 'func':
      // @i18n functionDeclaration
      f.inputCode(surplusNoLastExpression + `
        func ${lastExpression || '[[name]]'}(${f.n1}) ${f.n2}{
          ${f.end}
        }
      `)
      break
    case 'func err':
      // @i18n functionWithError
      f.inputCode(surplusNoLastExpression + `
        func ${lastExpression || '[[name]]'}(${f.n1}) (${f.n2}, err error){
          ${f.end}
        }
      `)
      break
    case 'struct 结构体':
      if(lastExpression) {
        lastExpression = _.upperFirst(lastExpression)
      }
      f.inputCode(surplusNoLastExpression + `
        type ${lastExpression || f.end} struct {
          ${f.end}
        }
      `)
      break
    case 'func struct 结构体方法 类方法':
      // @i18n structMethod
      if(lastExpression) {
        lastExpression = _.upperFirst(lastExpression)
      }
      f.inputCode(surplusNoLastExpression + `
        func (${abbr || '[[5 abbr]]'} [[1 structName]]) ${lastExpression || '[[3 name]]'}([[3 args]]) [[4 return]]{
          ${f.end}
        }
      `)
      break
    case 'interface 接口':
      if(lastExpression) {
        if(!_.endsWith(lastExpression, 'er')) {
          lastExpression += 'er'
        }

        lastExpression = _.upperFirst(lastExpression)
      }
      f.inputCode(surplusNoLastExpression + `
        type ${lastExpression || '[[name]]er'} interface{
          [[funName() int]]
        }
      `)
      break
    case '空接口':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        interface{}
      `)
      break
    case '反射':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        t := reflect.TypeOf(${lastExpression || f.end})
      `)
      break

    case 'print':
      // language=HTML
      f.inputCode(`
        fmt.Println(${argStr.trim() || f.end})
      `)
      break
    case 'len - list1':
      if(f.has1) {
        // language=HTML
        await f.inputSync(f.beforeLastExpression + `
          ${f.lastExpression}.Len()
        `)
        break
      }
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        len(${lastExpression || f.end})
      `)
      break
    case 'new':
      // @i18n allocateValue
      // language=HTML
      f.inputCode(`
        new(${lastExpression || f.end})
      `)
      break

    case '打印类型':
      // language=HTML
      f.inputCode(`
        fmt.Printf("%T\\n", ${lastExpression || f.end});
      `)
      break

    case 'defer 延时调用':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        defer ${lastExpression || ''}
      `)
      break


    case 'new error':
      // @i18n newError
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        errors.New(${lastExpression || f.end})
      `)
      break
    case 'recover 捕获异常 异常捕获':
      f.inputCode(`
        defer func() {
          err := recover()
          if err != nil {
            fmt.Println(err) // runtime error: integer divide by zero
          }
        }()
      `)
      break
    case 'panic 抛出异常 throw':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        panic(${lastExpression || '"' + f.end + '"'})
      `)
      break
    case '内存大小':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        unsafe.Sizeof(${lastExpression || f.end})
      `)
      break
    case 'import':
      // @i18n importPackage
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        import ${lastExpression || f.end}
      `)
      break
    case 'toInt':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || f.end}.(int)
      `)
      break
    case '类型推断':
      f.inputCode(surplusNoLastExpression + `
        switch v := ${lastExpression || f.end}.(type) {
        case [[(int)]]:
          ${f.end}
        }
      `)
      break
    case 'wg':
      // @i18n waitGroupDeclaration
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        var wg sync.WaitGroup
      `)
      break
    case 'wg add':
      // @i18n waitGroupAdd
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        wg.Add(${lastExpression || f.end})
      `)
      break
    case 'wg done':
      // @i18n waitGroupDone
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        defer wg.Done()
      `)
      break
    case 'wg wait':
      // @i18n waitGroupWait
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        wg.Wait()
      `)
      break
    case 'lock 互斥锁':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        var ${lastExpression || 'lock'} sync.Mutex
      `)
      break
    case 'rwlock 读写锁':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        var ${lastExpression || 'rwlock'} sync.RWMutex
      `)
      break
    case '读锁':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        rwlock.RLock()
        ${f.end}
        rwlock.RUnlock()
      `)
      break
    case '写锁':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        rwlock.Lock()
        ${f.end}
        rwlock.Unlock()
      `)
      break
    case 'chan 通信':
      f.inputCode(surplusNoLastExpression + `
        make(chan ${lastExpression || '[[(int)]]'}, 1)
      `)
      break
    case '发送 消息':
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression} <- ${f.end}
      `)
      break
    case '获取 接受 消息':
      f.inputCode(surplusNoLastExpression + `
        ${f.n1}, ok := <- ${lastExpression || f.n1}
        if !ok {
          ${f.end}
        }
      `)
      break
    case 'while':
      f.inputCode(surplusNoLastExpression + `
        for {
          ${f.end}
        }
      `)
      break
    case 'select':
      f.inputCode(surplusNoLastExpression + `
        select {
        case <- [[chan]]:
          ${f.n1}
          break
        default:
          ${f.end}
        }
      `)
      break
    case 'context':
      if(_.includes(argStr, '(')) {
        f.inputCode(surplusNoLastExpression + `
          ctx context.Context
        `)
      } else {
        f.inputCode(surplusNoLastExpression + `
          ctx, [[cancel]] := context.WithCancel([[(context.Background())]])
        `)
      }
      break
    case 'timeout':
      f.inputCode(surplusNoLastExpression + `
        ctx, _ := context.WithTimeout(context.Background(), ${lastExpression || '[[time]]'} * time.Second)
      `)
      break
    case 'iferr':
      f.inputCode(surplusNoLastExpression + `
        if ${lastExpression || 'err'} != nil {
          fmt.Println(${lastExpression || 'err'}.Error())
        }
      `)
      break
    case 'get':
      // @i18n mapLookupCondition
      f.inputCode(surplusNoLastExpression + `
        if v, ok := ${lastExpression || '[[map]]'}["${f.n1}"]; ok {
          ${f.end}
        }
      `)
      break
    case '参数 解析':
      // @i18n stringFlag
    case '参数 解析 int':
      // @i18n integerFlag
      let argName = lastExpression || '[[name]]'
      if(_.includes(child, 'int')) {
        f.inputCode(surplusNoLastExpression + `
          flag.IntVar(&${argName}, "${argName}", [[defaultValue (0)]], "-${argName}=${f.end}")
        `)
        break
      }
      f.inputCode(surplusNoLastExpression + `
        flag.StringVar(&${argName}, "${argName}", "[[defaultValue]]", "-${argName}=${f.end}")
    ~  `)
      break
    case '参数 解析 调用':
      // @i18n parseFlags
      f.inputCode(surplusNoLastExpression + `
        flag.Parse()
      `)
      break

    case '海象 局部':
      // <<< ^\s*var\s+.*(?<!:)=
      f.argText = _.replace(f.argText, /(?<=^\s*)var\s*/g, '')
      f.argText = _.replace(f.argText, /=/, ':=')
      // language=HTML
      await f.inputSync(`
        ${f.argText}
      `)
      break
    // endregion

    // region 容器 -----------------------------------------------------
    case `arr 数组 - ${f.types}`:
      typeLastExpression()
      // .sz ] ➞ var arr = []
      this.type = _.first(f.getTypesForIn()) || '[[(int)]]'
      if(f.endsWithSpace) {
        this.len = f.dStr

        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          ${letStr}[${this.len}]${isTypeLastExpression ? lastExpression : `${this.type || '[[(int)]]'}`}{${f.end}}
        `)
        break
      }
    case `定义数组 - ${f.types}}}`:
      this.type = _.first(f.getTypesForIn()) || '[[(int)]]'
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        var ${f.lastExpression || '[[name]]'} [${f.dStr}]${this.type}
      `)
      break
    case '切片':
      typeLastExpression()

      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${letStr}[]${isTypeLastExpression ? lastExpression : '[[(int)]]'}{[[items...]]}
      `)
      break
    case 'map':
      typeLastExpression()

      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${letStr}map[string]${isTypeLastExpression ? lastExpression : '[[(string)]]'}{[[kvs...]]}
      `)
      break
    case 'get map':
      // @i18n mapLookup
      typeLastExpression()

      f.inputCode(surplusNoLastExpression + `
        [[(v)]], ok := ${lastExpression}[${f.n1}]
        if !ok {
          ${f.end}
        }
      `)
      break
    case 'for':
      // @i18n rangeLoop
      f.inputCode(`
        for i, v := range ${lastExpression || '[[arr]]'} {
          ${f.end}
        }
      `)
      break
    case 'for ':
    case 'fori ':
    // <<< ^\s*\d+$
    case 'fori':
      // @i18n indexedLoop
      f.inputCode(`
        for i := 0; i < ${lastExpression || '[[arr]]'}; i++ {
          ${f.end}
        }
      `)
      break
    case 'list 链表':
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        var ${f.lastExpression} = list.New()
      `)
      break
    case 'forList':
      f.inputCode(`
        for e := ${f.lastExpression}.Front(); e != nil; e = e.Next() {
          e.Value${f.end}
        }
      `)
      break
    case 'PushBack append add - 数组1':
    case 'PushFront add first':
    case 'PushBackList ads first':
    case 'PushFrontList ads first':
      if(f.has1) {
        // language=HTML
        f.inputCode(`
          ${lastExpression || f.n1} = append(${lastExpression || f.end}, [[elems...]])
        `)
        break
      }
      // ls.ad ] ➞ ls.Push**Front**()
      if(f.endsWithSpace) {
        f.funName = _.replace(f.funName, /PushBack/g, 'PushFront')
      }
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        ${f.lastExpression}.${f.funName}(${f.end})
      `)
      break
    case 'fori size count len':
      // @i18n lengthLoop
      f.inputCode(`
        for i := 0; i < len(${lastExpression || '[[arr]]'}); i++ {
          ${f.end}
        }
      `)
      break
    case 'for kv':
      // @i18n mapEntryLoop
      f.inputCode(surplusNoLastExpression + `
        for k, v := range ${lastExpression || '[[map]]'}{
          ${f.end}
        }
      `)
      break
    case 'sort':
      // @i18n sortPostfix
      f.inputPostfix(argStr, '.sort')
      break
    case 'sort 排序协议':
      // @i18n sortInterface
      if(!abbr) {
        abbr = 'm'
      }
      // language=HTML
      f.inputCode(`
        type ${lastExpression || f.end}s []${lastExpression || f.end}

        func (${abbr} ${lastExpression || f.end}s) Len() int {
        return len(${abbr})
        }

        func (${abbr} ${lastExpression || f.end}s) Less(i, j int) bool {
        return ${abbr}[i].Price < ${abbr}[j].Price
        }

        func (${abbr} ${lastExpression || f.end}s) Swap(i, j int) {
        ${abbr}[i], ${abbr}[j] = ${abbr}[j], ${abbr}[i]
        }
      `)
      break
    // endregion


    // region 字符串 ---------------------------------------------------
    case 'itoa 数值 ➞ 字符串':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        strconv.Itoa(${lastExpression || f.end})
      `)
      break
    case 'Atoi 字符串 ➞ 数值':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${isVarLastExpression ? (lastExpression + 'Int') : 'ii'}, _ := strconv.Atoi(${lastExpression || f.end})
      `)
      break
    case 'toString':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        fmt.Sprintf("%v", ${lastExpression || f.end})
      `)
      break
    case 'json str':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        marshal, _ := json.Marshal(course)
        [[(jsonStr)]] := string(marshal)
        ${f.end}
      `)
      break
    case '不序列号该字段':
      // language=HTML
      f.inputCode(argStr + `
        \`json:"-"\`
      `)
      break
    // endregion

    // region 时间 -----------------------------------------------------

    case '时间戳':
      f.inputCode(surplusNoLastExpression + `
        time.Now().Unix()
      `)
      break
    case 'now':
      f.inputCode(surplusNoLastExpression + `
        time.Now()
      `)
      break
    case 'age':
      f.inputCode(surplusNoLastExpression + `
        time.Since(${lastExpression || '[[old]]'})
      `)
      break
    // endregion


    // region gin ------------------------------------------------------
    case 'get gin':
      // @i18n ginGetRoute
    case 'post gin':
      // @i18n ginPostRoute
      funName = _.toUpper(funName)
      f.inputCode(surplusNoLastExpression + `
        r := gin.Default()
        r.${funName}("/${lastExpression || '[[url]]'}", func(c *gin.Context) {
          c.JSON(200, gin.H{
            ${f.end}
          })
        })
        [[(r.Run(":8808"))]]
      `)
      break
    case 'import gin':
      // @i18n importGin
      funName = _.toUpper(funName)
      f.inputCode(surplusNoLastExpression + `
        "github.com/gin-gonic/gin"
      `)
      break
    case '分组 gin':
      f.inputCode(surplusNoLastExpression + `
        r := gin.Default()
        g := r.Group("/${lastExpression || '[[url]]'}")
        {
          g.${f.end}
        }
        [[(r.Run(":8808"))]]
      `)
      break

    case 'get 分组':
      // @i18n groupGetRoute
    case 'post 分组':
      // @i18n groupPostRoute
      funName = _.toUpper(funName)
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || '[[group]]'}.${funName}("/[[url]]", func(c *gin.Context) {
          c.JSON(200, gin.H{
            ${f.end}
          })
        })
      `)
      break
    case 'get 参数':
      // @i18n queryParameter
      if(surplusNoLastExpression.trim() !== '') {
        f.inputCode(surplusNoLastExpression + `
          c.DefaultQuery("${lastExpression || f.n1}", "${f.n2}")
        `)
        break
      }
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || f.n3} := c.DefaultQuery("${lastExpression || f.n1}", "${f.n2}")
      `)
      break
    case 'post 参数':
      // @i18n formParameter
      if(surplusNoLastExpression.trim() !== '') {
        f.inputCode(surplusNoLastExpression + `
          c.DefaultPostForm("${lastExpression || f.n1}", "${f.n2}")
        `)
        break
      }
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || f.n3} := c.DefaultPostForm("${lastExpression || f.n1}", "${f.n2}")
      `)
      break
    case '返回 protobuf':
      // @i18n protobufResponse
      if(surplusNoLastExpression.trim() !== '') {
        f.inputCode(surplusNoLastExpression + `
          c.ProtoBuf(200, &${lastExpression || '[[proto]]'})
        `)
        break
      }
    case '返回 json':
      // @i18n jsonResponse
      f.inputCode(surplusNoLastExpression + `
        c.JSON(http.[[(StatusOK)]], &${lastExpression || 'gin.H{[[end]]}'})
      `)
    case '表单验证':
      f.inputCode(surplusNoLastExpression + `
        if err := c.ShouldBind(&${lastExpression || 'struct'}); err != nil {
          fmt.Println(err.Error())
          c.JSON(http.StatusBadRequest, &gin.H{"error": err.Error()})
          return
        }
      `)
    case '中文 翻译':
      f.inputCode(surplusNoLastExpression + `
        v := binding.Validator.Engine().(*validator.Validate)
        uni := ut.New(en.New(), zh.New())
        trans, found := uni.GetTranslator("zh")
        if found {
          zh_translations.RegisterDefaultTranslations(v, trans)
        }
      `)
      break
    case '翻译':
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || 'err'}.(validator.ValidationErrors).Translate(trans)
      `)
      break
    case '中间件':
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || 'r'}.Use(func(c *gin.Context) {
          ${f.end}
          c.Next()
        })
      `)
      // language=HTML
      f.info(`
        ${f.tLong({"zh-CN": "中止原来的逻辑", "en": "Abort the original logic", "zh-TW": "中止原本的邏輯", "ja": "元の処理を中止", "es": "Interrumpir la lógica original", "de": "Ursprüngliche Logik abbrechen", "fr": "Interrompre la logique d’origine", ko: "기존 로직 중단"})}: c.Abort()
      `)
      break
    // endregion


    default:
      break
  }

}



