// >>> cs
// @id 66ozWNknN9nTZCbgyv7ECz


export async function main({argStr, child}) {


  let {lastExpression, surplusNoLastExpression} = f.getArg(argStr)

  let re

  let type = f.getInType('cs')

  if(_.includes(lastExpression, '.')) {
    this.var = lastExpression
  }

  if(_.isEmpty(_.trim(f.surplusNoLastExpression)) && _.isEmpty(_.trim(f.argStrEnd))) {
    this.varStr = `${f.lastExpression} = `
  }

  switch(child) {
    // region snippets
    case 'let 变量':
      {
        let {argStrTrim} = f.getArg(argStr)
        f.inputCode(`
        var [[name]] = ${argStrTrim || '[[value]]'}
      `)
      }
      break
    case 'nn 不为空':
      {
        let {argStrTrim} = f.getArg(argStr)
        // language=JavaScript
        f.inputCode(`
        if (${argStrTrim} != null) {
          ${f.end}
        }
      `)
      }
      break
    // endregion
    // region common
    case 'isExsits':
      // @i18n fileExists
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if(File.Exists(${lastExpression || f.end})) {
          ${f.end}
        }
      `)
      break
    case 'isExsits 目录':
      // @i18n directoryExists
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if(Directory.Exists(${lastExpression || f.end})) {
          ${f.end}
        }
      `)
      break
    case 'in':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        new List < object > {${f.end}}.Contains(${lastExpression})
      `)
      break
    case 'throw 抛出-异常':
      this.ex = f.end
      if(!_.isEmpty(_.trim(f.argStr))) {
        this.ex = f.util.unQuotes(_.trim(f.argStr))
      }

      if(f.isEditFast()) {
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          throw new FastException("${this.ex}");
        `)
        break
      }
      // language=JavaScript
      f.inputCode(`
        throw new Exception("${this.ex}");
      `)
      break
    case '调度 Dispatcher':
      // language=JavaScript
      f.inputCode(`
        Dispatcher.Invoke(() => {
          ${f.end}
        });
      `)
      break
    case 'thread':
      if(f.isEndSpace) {
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          new Thread(() => {
            ${f.end}
          }) {
            IsBackground = true
          }.Start();
        `)
        break
      }
      // language=JavaScript
      f.inputCode(`
        Runner.aThread = () => {
          ${f.argStrTrim || f.end}
        };
      `)
      break
    case 'ui threadUi':
      if(!_.includes(f.argStrTrim, '\n')) {
        if(f.argStrTrim && !_.endsWith(f.argStrTrim, ';')) {
          if(/[a-zA-Z$_][a-zA-Z$0-9_.]*/g.test(f.argStrTrim)) {
            // language=JavaScript
            f.inputCode(`
              F.RunUI(${f.argStrTrim});
            `)
            return
          }
          f.argStrTrim = f.argStrTrim + f.endSemicolon
          // language=JavaScript
          f.inputCode(`
            F.RunUI(() => {
              ${f.argStrTrim || f.end}
            });
          `)
          break
        }
        // language=JavaScript
        f.inputCode(`
          F.RunUI(() => {
            ${f.argStrTrim || f.end}
          });
        `)
        break
      }
      // language=JavaScript
      f.inputCode(`
        F.RunUI(() => {
          ${f.argStrTrim || f.end}
        });
      `)
      break
    case '实现接口 继承':
      f.inputCode(f.argStrTrim + ' ' + `
        : [[interface|class_2]]
      `)
      break
    case 'threadpool pool':
      // language=JavaScript
      f.inputCode(`
        u.Run.aThreadInPool = () => {
          ${f.end}
        };
      `)
      break
    case 'input':
      // language=JavaScript
      f.inputCode(`
        Keyboard.Press(Key.Space${f.end});
        Keyboard.Release(Key.Space);
      `)
      break
    case `int`:
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        Convert.ToInt32(${f.lastExpression || f.end})
      `)
      break
    case '十六进制字符串':
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.ToString("X[[(4) ${f.tLong({ en: 'number of digits', 'zh-CN': '位数', 'zh-TW': '位數', ja: '桁数', es: 'número de dígitos', de: 'Anzahl der Stellen', fr: 'nombre de chiffres' , ko: "자릿수"})}]]")
      `)
      break
    case `long`:
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        Convert.ToInt64(${f.lastExpression})
      `)
      break
    case `IntPtr`:
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        new IntPtr(${f.lastExpression})
      `)
      break
    case `set ${f.types}`:
      this.var = this.var || `HashSet<${type}> ${lastExpression || 'set'}`
      f.inputCode(f.surplusNoLastExpression + `
        ${this.var} = new HashSet<${type}>();
      `)
      break
    case `list ${f.types}`:
      this.var = this.var || `List<${type}> ${lastExpression || 'list'}`
      // language=Java
      f.inputCode(surplusNoLastExpression + `
        ${this.var} =new();
      `)
      break
    case `dict ${f.types}`:
    case `map ${f.types}`:
      f.funName = 'Dictionary'
    case `ConditionalWeakTable weak ${f.types}`:
      let [k, v] = f.getTypesFromSearch()
      this.kk = k
      this.vv = v
      if(!k) {
        k = '[[(string)]]'
        v = '[[(int)]]'
        this.kk = 'string'
        this.vv = 'int'
      }
      if(!v) {
        v = k
      }
      this.var = this.var || `${f.funName}<${k}, ${v}> ${f.lastExpression || 'dict'}`
      f.inputCode(f.surplusNoLastExpression + `
        ${this.var} = new ();
      `)
      break
    case 'date now':
      this.value = 'DateTime.MinValue'
      if(f.matchChildWord('now')) {
        this.value = 'DateTime.Now'
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        DateTime ${lastExpression || '_1680746172137_11_'} = ${this.value};
      `)
      break
    case 'publish PublishRequest':
      /// >>> fast
      if(f.isEndSpace) {
        f.inputCode(f.argStr + `
          PublishRequest.of("[[name]]", [[data]], (dict) => {
            ${f.end}
          });
        `)
        return
      }
      f.inputCode(f.argStr + `
        PublishRequest.of("[[name]]", [[data]]);
      `)
      break
    case 'read readLine':
      f.inputCode(f.surplusNoLastExpression + `
        var file = "${f.util.unQuotes(f.lastExpression) || f.n1}";
        var encode = EncodingType.GetType(file);
        using (StreamReader streamReader = new StreamReader(file, encode)) {
          string input;
          while ((input = streamReader.ReadLine()) != null) {
            ${f.end}
          }
        }
      `)
      break
    case 'using use 自动释放':
      f.inputCode(`
        using (${_.replace(f.argStrTrim, /;$/g, '')}) {
          ${f.end}
        }
      `)
      break
    case 'write':
      f.inputCode(f.surplusNoLastExpression + `
        using (StreamWriter writer = new StreamWriter("${f.end}")) {
          writer.Write(${f.lastExpression || '[[text]]'});
        }
      `)
      break
    case '序列化 write 二进制':
      f.inputCode(f.surplusNoLastExpression + `
        using (FileStream fs = File.Create("${f.end}")) {
          BinaryFormatter bf = new BinaryFormatter();
          bf.Serialize(fs, ${f.lastExpression || '[[obj]]'});
        }
      `)
      break
    case '反序列化 read 二进制':
      // << \.(bin|data?)
      f.inputCode(f.surplusNoLastExpression + `
        using (FileStream fs = File.Open(${f.lastExpression || '[[file]]'}, FileMode.Open)) {
          BinaryFormatter bf = new BinaryFormatter();
          ([[List<CmdBean>]])bf.Deserialize(fs)${f.end}
        }
      `)
      break
    case 'static':
    // <<< ^\s*$
    case '静态初始化':
      f.inputCode(f.surplusNoLastExpression + `
        static [[class]]() {
          ${f.end}
        }
      `)
      break
    case 'is typeof':
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression} is ${f.keepSpace}
      `)
      break
    case 'get-set getter setter':
      // static? int a.gett ➞ get {...} set {...}
      let regex = /^\s*(public\s+|private\s+)?(?<static>static\s+)?(?<type>[a-zA-Z$_][a-zA-Z$0-9_]*)\s+(?<name>[a-zA-Z$_][a-zA-Z$0-9_]*)(?<other>.*)/g
      let matchArr
      while ((matchArr = regex.exec(f.argStrTrim)) != null) {
        this.static = matchArr.groups.static
        this.type = matchArr.groups.type
        this.name = matchArr.groups.name
        this.other = matchArr.groups.other
        break
      }
      // language=cs
      let namePrivate = '_' + _.lowerFirst(this.name)
      f.inputCode(f.beginSpaceStr + `
        ${this.static}${this.type} ${namePrivate}${this.other};
        public ${this.static}${this.type} ${this.name} {
          get { return ${namePrivate}; }
          set {
            ${namePrivate} = value;
            ${f.end}
          }
        }
      `)
      break
    case `强转 - ${f.types}`:
      this.types = f.getTypesForIn()
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.isEndSpace && '('}(${f.getTypesForIn()[0]})${f.lastExpression}${f.isEndSpace && ')'}
      `)
      break
    case 'size len':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        F.size(${f.lastExpression})
      `)
      break

    case 'lock - 同步':
      await f.inputSync(f.surplusNoLastExpression + `
        lock (${f.lastExpression}) {
          ${f.end}
        }
      `)
      break
    case 'hasCtrl':
      if(f.isEndSpace) {
        // language=text
        await f.inputSync(f.argStrTrimEnd + `
          f.hasCtrl()
        `)
        break
      }
      // language=text
      await f.inputSync(f.argStrTrimEnd + `
        Control.ModifierKeys == Keys.Control
      `)
      break
    // endregion
    // region string
    case `isBlank`:
      f.inputCode(surplusNoLastExpression + `
        ${f.isEndSpace && '!'}string.IsNullOrWhiteSpace(${lastExpression})
      `)
      break
    case `isEmpty`:
      f.inputCode(surplusNoLastExpression + `
        ${f.isEndSpace && '!'}string.IsNullOrEmpty(${lastExpression})
      `)
      break
    case `lines`:
      f.inputCode(surplusNoLastExpression + `
        var lines = Regex.Split(${f.lastExpression}, @"\\r?\\n");
      `)
      break
    case 'EndsWith .en':
    case 'StartsWith .st':
      this.hasCase = true
    case 'Join - 空格1 换行2 逗号3':
      this.sep = f.n1
      if(f.has1) {
        this.sep = ' '
      } else if(f.has2) {
        this.sep = '\\n'
      } else if(f.has3) {
        this.sep = ',' + f.end
      }
      if(!this.hasCase) {
        this.hasCase = true
        // language=HTML
        f.inputCode(f.surplusNoLastExpression + `
          string.Join("${this.sep}", ${f.lastExpression})
        `)
        break
      }

      // language=HTML
      f.inputCode(f.argStrTrimEnd + `
        .${_.upperFirst(f.funName)}("${this.sep}")
      `)
      break

      break

    case 'Replace 替换 *str|字符串':
    case 'ReplaceFirst 替换 *str|字符串 首个 .第一个':

      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${this.varStr}${f.lastExpression}.${f.funName}("${f.n1}", "${f.end}")${this.varStr && f.endSemicolon}
      `)
      break
    case 'trim':
    case 'trimEnd':
    case 'trimStart':
    case 'toUpper 大写':
    case 'toLower 小写':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${this.varStr}${f.lastExpression}.${_.upperFirst(f.funName)}()${this.varStr && f.endSemicolon}
      `)
      break
    case 'sb StringBuilder':
      if(!/sb$/gi.test(f.lastExpression)) {
        f.lastExpression += 'Sb'
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        StringBuilder ${f.lastExpression} = new StringBuilder();
      `)
      break

    case 'escape 正则转义':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        Regex.Escape(${f.lastExpression})
      `)
      break
    case 'assert equal':
      // >>> Tests\.cs\b
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        Assert.AreEqual(${f.lastExpression}, ${f.end})
      `)
      break
    case 'uuid':
      // language=HTML
      await f.inputSync(f.argStr + `
        Guid.NewGuid().ToString("N")${f.endSemicolon}
      `)
      break
    case 'md5':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.ToMD5()
      `)
      break
    case 'isExiste 存在':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        File.Exists(${f.lastExpression})
      `)
      break
    case '遍历目录':
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        foreach (FileInfo file in new DirectoryInfo(${f.lastExpression}).GetFiles()){
          ${f.end}
        }
      `)
      break
    case '分组':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        var ${f.lastExpression} = [[(match)]].Groups["${f.lastExpression}"].Value;
      `)
      break
    case 'join path':
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        Path.Combine(${f.lastExpression}, ${f.end})
      `)
      break
    // endregion
    // region number
    case 'Ceiling 向上取整':
    case 'Floor 向下取整':
    case 'Round 四舍五入':
    case 'Abs 绝对值':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        Math.${f.funName}(${f.lastExpression || f.n1}, [[${f.tLong({ en: 'number of decimal places', 'zh-CN': '保留小数位数', 'zh-TW': '保留小數位數', ja: '小数点以下の桁数', es: 'número de decimales', de: 'Anzahl der Dezimalstellen', fr: 'nombre de décimales' , ko: "소수 자릿수"})}]])
      `)
      break
    case '十六进制 八进制1 二进制2':
      this.base = 16
      if(f.has1) {
        this.base = 8
      } else if(f.has2) {
        this.base = 2
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        Convert.ToString(${f.lastExpression}, ${this.base})${f.endSemicolon}
      `)
      break
    // endregion
    // region collection
    case 'fork':
      f.inputCode(f.surplusNoLastExpression + `
        foreach (var k in ${f.lastExpression}.Keys) {
          ${f.end}
        }
      `)
      break
    case 'forv':
      f.inputCode(f.surplusNoLastExpression + `
        foreach (var v in ${f.lastExpression}.Values) {
          ${f.end}
        }
      `)
      break
    case 'forkv':
      f.inputCode(f.surplusNoLastExpression + `
        foreach (var pair in ${f.lastExpression}) {
          var k = pair.Key;
          var v = pair.Value;
          ${f.end}
        }
      `)
      break
    case 'fore':
      f.inputCode(f.surplusNoLastExpression + `
        foreach (var v in ${f.lastExpression}) {
          ${f.end}
        }
      `)
      break
    case 'Find':
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}(v => ${f.end})
      `)
      break
    case 'FindAll filter':
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}(v => ${f.end}).ToList()
      `)
      break
    case 'Last':
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}()
      `)
      break
    case 'some any':
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.Any(v => ${f.end})
      `)
      break
    case 'all every':
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.All(v => ${f.end})
      `)
      break
    case 'm map':
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.Select(v => v.${f.searchArgStr || f.end}).ToList()
      `)
      break
    case 'sort':
      if(!f.isEndSpace) {
        f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.Sort();
        `)
        break
      }
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.Sort((a, b) => {
          // return: -1:${f.tLong({ en: 'do not swap', 'zh-CN': '不交换', 'zh-TW': '不交換', ja: '交換しない', es: 'no intercambiar', de: 'nicht tauschen', fr: 'ne pas échanger' , ko: "맞바꾸지 않음"})}   1:${f.tLong({ en: 'swap', 'zh-CN': '交换', 'zh-TW': '交換', ja: '交換する', es: 'intercambiar', de: 'tauschen', fr: 'échanger' , ko: "맞바꾸기"})}
          ${f.end}
        });
      `)
      break
    case 'Intersect 交集':
    case 'Union 并集':
    case 'Except 差集':
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}([[other]]);
      `)
      break
    case 'ad':
      // @canArgOld
      f.funName = 'Add'
      if(_.endsWith(f.lastExpression, 'Sb')) {
        f.funName = 'Append'
      }
      this.el = f.end
      // ls.ad ] ➞ ls.AddRange()
      if(f.isEndSpace) {
        f.funName = 'AddRange'
      }

      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}(${this.el})${f.endSemicolon}
      `)
      break
    // endregion
    // region other
    case 'Debounce 防抖':
    case 'Throttle 节流':
      this.delay = f.isEndSpace ? '[[(150)]], ' : ''
      if(/^\d+$/g.test(f.argStrTrim)) {
        this.delay = f.argStrTrim + ', '
        f.argStrTrim = ''
      }
      f.inputCode(f.beginSpaceStr + `
        F.${f.funName}(${this.delay}() => {
          ${f.argStrTrim || f.end}
        }${f.dStr ? `, ${f.dStr}` : ''});
      `)
      break

    case '加载日志配置文件':
      // language=HTML
      await f.inputSync(f.argStr + `
        [assembly: log4net.Config.XmlConfigurator(ConfigFile = "Log4Net.config", Watch = true)]
      `)
      break
    case 'log对象':
      // language=HTML
      await f.inputSync(`
        ILog log = LogManager.GetLogger("[[(mLog)]]")${f.endSemicolon}
      `)
    // endregion
    default:
      break
  }

  re && f.input.inputString(argStr + re)
}




