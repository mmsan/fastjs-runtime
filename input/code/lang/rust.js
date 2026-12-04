// >>> rs
// @id 5Vripff2mRJkW4VJCbCvtq

export async function main({child, argStr}) {
  this.type = _.upperFirst(f.lastExpression) || 'Name'

  switch(child) {
    // region base
    case 'use .yr 引入':
      if(f.currentImport) {
        f.inputHome(f.currentImport)
        break
      }
      await f.inputSync(`
        use ${f.end};
      `)
      break
    case 'eprintln! - 不换行打印':
      // language=HTML
      if(f.argStrTrim) {
        f.argStrTrim = ', ' + f.argStrTrim
      }
      await f.inputSync(`
        ${f.funName}("${f.end}")
      `)
      break

    case `t`:
    // <<< .*\bfn\b.*{
    case `test`:
      this.isTest = true
    case `fn .fun 方法 - 返回1 .return1 ${f.types}`:
      if(this.isTest) {
        f.info(`
          xx a b\`.fn i32 i64 u64\` ➞ **fn** xx(a: **i32**, b: **i64**) -> **u64** {}
             └─┼─────┘   │   └──── ${f.t("剩下的为返回类型")}
               └─────────┘
        `)
      }

      this.name = f.args.shift()
      if(this.isTest && /\bfn\b/g.test(f.argStrTrim)) {
        this.name = _.first(f.argStrTrim.match(/(?<=^\s*fn\s+)[a-zA-Z$_][a-zA-Z$0-9_]*\b/) || [])
        await f.inputSync(f.argStrTrim)
        let {t, n} = await f.ctrlWUntil(t => {
          return t.includes('\n')
        })
        // language=HTML
        await f.scriptSync(`
          right
          enter
        `)
      }
      let ts = f.getTypesForIn()

      f.args = _.map(f.args, (arg, k) => {
        return arg + ': ' + (ts[k] || `[[${arg} Type]]`)
      })
      for(let i = 0; i < _.size(f.args); i++) {
        ts.shift()
      }

      if(f.has1 || ts[0]) {
        this.re = ` -> ${ts[0] || f.n1}`
      }
      this.attribute = f.emptyRemove
      this.body = f.end
      if(this.isTest) {
        this.attribute = '#[test]'
        this.body = `${this.name}(${f.end})`
        this.name = 'test_' + this.name
      }
      await f.inputSync(`
        ${this.attribute}
        fn ${this.name}(${_.join(f.args, ', ')})${this.re} {
          ${this.body}
        }
      `)
      break

    case 'mut 可变 .m':
      if(!f.isEndSpace) {
        // let a = 1;.m ➞ let ++mut++ a = 1;
        if(/^\s*let /g.test(f.argStr)) {
          f.argStr = _.replace(f.argStr, /let /, 'let mut ')
          await f.pasteWithoutPosition(f.argStr)
          break
        }

        // let b = a.m]; ➞ let b = ++&mut++ a;
        let has
        f.argStr = _.replace(f.argStr, new RegExp(`(?<=((?<![!=><])=(?![=>])\\s*|^\\s*))&?${_.escapeRegExp(f.lastExpression)}`, 'g'), v => {
          has = true
          return '&mut ' + _.replace(f.lastExpression, /^&/g, '')
        })
        if(has) {
          await f.pasteWithoutPosition(f.argStr)
          break
        }
      }
      // a.m ] ➞ 定义处 +++mut++
      if(/^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(f.lastExpression)) {
        await f.inputSync(f.argStr + f.end + f.n1)

        let defReg = new RegExp(`((?<=\\blet +)(?=${_.escapeRegExp(f.lastExpression)})|(?<=\\b(,|\\() *)(?=${_.escapeRegExp(f.lastExpression)}\\s*:))`, 'g')
        let has

        let {t, n} = await f.ctrlWUntil(t => {
          has = defReg.test(t)
          if(!has) {
            return /^fn /g.test(t)
          }
          return has
        })


        if(has) {
          t = _.replace(t, defReg, 'mut ')
          await f.pasteWithoutPosition(t)
        } else {
          await f.ctrlShiftW(n)
        }
        // language=HTML
        await f.scriptSync(`
          tab
        `)
      }
      break
    case 'assert! 断言':
      // language=HTML
      await f.inputSync(`
        ${f.funName}(${f.argStrTrim}${f.end});
      `)
      break
    case 'assert_eq! 相等':
      if(f.isEndSpace) f.funName = 'assert_ne!'
    case 'assert_ne! 不等':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}(${f.lastExpression}, ${f.dStr || f.end});
      `)
      break

    case 'Some 有值':
    // 与 None 相对
    case 'Ok':
    case 'Err':
      f.info(`
        enum:
          Option: Some None
          Result: Ok Err
      `)
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}(${f.lastExpression})
      `)
      break
    case 'match 匹配 - if1 Some1 Result2 Ok2 Err2 忽略值3':
      // _ 忽略其他匹配
      // .. 忽略部分值
      // n @ 1..5
      //   └──── n = 匹配到的值
      // 1..=10
      //    └──── [1, 10] 默认[1, 10)

      if(f.has1) {
        await f.inputSync(`
          match ${f.lastExpression} {
            Some(v) if ${f.n1} => {${f.n2}},
            None => {},
          }
        `)
        break
      } else if(f.has2) {
        this.ok = 'Ok(v) => v'
        if(f.has3) this.ok = 'Ok(_) => {}'
        this.setV = f.has3 ? '' : 'let [[(v)]] = '
        await f.inputSync(`
          ${this.setV}match ${f.lastExpression} {
            ${this.ok},
            Err(err) => {
              ${f.end}
            }
          };
        `)
        break
      }

      await f.inputSync(`
        match ${f.lastExpression} {
          [[(v @ )]] => {${f.end}},
          _ => {},
        }
      `)
      break
    case 'exit':
      await f.inputSync(`
        std::process::exit(1)${f.endSemicolon}
      `)
      break
    case 'error':
      if(f.isEndSpace && f.lastExpression) {
        await f.inputSync(f.surplusNoLastExpression + `
           eprintln!("{} ${f.end}:\\n  {:?}", "Error".red().bold(), ${f.lastExpression});
        `)
        break
      }
      await f.inputSync(f.surplusNoLastExpression + `
        eprintln!(${f.argStrTrim || f.end})
      `)
      break
    case 'clone .cl':
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}()${f.endSemicolon}
      `)
      break
    case 'u':
      // <<< \)\s*$
      f.funName = 'unwrap'
    case 'unwrap 不包装':
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}()${f.endSemicolon}
      `)
      break
    case 'u ':
    // <<< ^\s*$
    case 'unsafe':
      await f.inputSync(`
        unsafe {
          ${f.end}
        }
      `)
      break
    // endregion

    // region str
    case '占位符':
      // <<< "

      // format!("{} ... .zwf`", a) ➞ format!("{} ... **{}**", a, **end**)
      // format!("{} ... .zwf `", a) ➞ format!("{} ... {**:?**}", a, end)

      let regex = /.*"\s*,/g
      let matchArr
      let countEnd
      while ((matchArr = regex.exec(f.argStrEnd)) != null) {
        let all = matchArr[0]
        countEnd = _.size(_.split(all, /\{.*?\}/g)) - 1
      }
      f.argStrEndEncode = _.replace(f.argStrEndEncode, /^(?<first>.*\s*,\s*)(?<other>.*)(?<end>\);?$)/g, (v, ...args) => {
        let {other, first, end} = _.last(args)
        first = f.encoderString(first)
        let ss = _.split(other, /\s*,\s*/g)
        if(countEnd) {
          ss.splice(ss.length - countEnd, 0, f.n1)
        } else {
          ss.push(f.n1)
        }

        return first + _.join(ss, ', ') + end
      })
      await f.shiftHomeFromEnd()
      await f.inputSync(f.argStr + `
        {${f.isEndSpace ? ':?' : ''}}${f.decoderString(f.argStrEndEncode)}
      `)
      break
    case 'Unicode .u':
      // <<< ['"`]
      await f.inputSync(f.argStrTrimEnd + `
        \\u{${f.end}}
      `)
      break
    case '字符串格式化 - .str format':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        format!("{${f.n1}}", ${f.lastExpression || f.end})${f.endSemicolon}
      `)
      break
    // endregion
    // region impl
    case 'derive 属性 - debug1|格式化1 Copy3 Clone2 深拷贝2 PartialEq4 Eq5 PartialOrd6 Ord7 .order7 Default8 Hash9':
      // <<< (^\s*$|^\s*#\[derive)

      if(f.argStrEnd) {
        f.argStr += f.argStrEnd
        await f.shiftHomeFromEnd()
      }

      if(f.argStr.includes('#[derive')) {
        let traits = _.first(f.argStr.match(/(?<=#\[derive\().*(?=\))/) || [])
        this.arr.push(..._.split(traits, /\s*,\s*/g))
      }

      if(f.has1) this.arr.push(`Debug`)
      if(f.has2) this.arr.push(`Clone`)
      if(f.has3) this.arr.push(`Copy`)
      if(f.has4) this.arr.push(`PartialEq`)
      if(f.has5) this.arr.push(`PartialEq`, `Eq`)
      if(f.has6) this.arr.push(`PartialOrd`)
      if(f.has7) this.arr.push(`PartialOrd`, `Ord`)
      if(f.has8) this.arr.push(`Default`)
      if(f.has9) this.arr.push(`Hash`)
      this.arr = _.uniqWith(this.arr, _.isEqual)
      await f.inputSync(`
        #[derive(${_.join(this.arr, ', ')})]
      `)


      f.info(`
        \`==\` \`!=\`
          **PartialEq** ${f.t("NaN时 自己!=自己")}
          **Eq** ${f.t("NaN时 自己==自己")} //${f.t("基于 PartialEq 须同时使用PartialEq")}//
        \`>\` \`==\` \`<\`
          **PartialOrd**
          **Ord** ${f.t("确定性(必定存在`>` `==` `<`中的一个关系)")} //${f.t("须同时使用PartialOrd")}//

        'rs
        #[derive(Trait1, Trait2, ...)] // ${f.t("可用于 struct enum union")}
        struct MyStruct {
          field1: Type1,
          field2: Type2,
        }

        // Debug
        let s = MyStruct { x: 10, y: 3.14 };
        println!("{:?}", s);

        // Clone
        let s1 = MyStruct { x: 42, y: "Hello".to_string() };
        let s2 = s1.clone();

        // Copy
        let p1 = Point { x: 0, y: 0 };
        let p2 = p1;

        // Eq
        let p1 = Point { x: 1, y: 2 };
        let p2 = Point { x: 1, y: 2 };
        println!("{}", p1 == p2);

        // Ord
        let p1 = Point { x: 1, y: 2 };
        let p2 = Point { x: 2, y: 3 };
        println!("{}", p1 < p2);

        // Hash
        let mut users = HashSet::new();
        users.insert(User { id: 1, name: "Alice".to_string() });
        users.insert(User { id: 2, name: "Bob".to_string() });
        '
      `)

      break
    case 'impl 自定义格式 .实现格式化 - Debug Display1 .toString1':
      // @i18n implementCustomFormat
      // Display: **{}** //format//
      // Debug: **{:?} {:#?}** //类似 json//
      if(f.has1) {
        await f.inputSync(`
          impl std::fmt::Display for ${this.type} {
            fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
              write!(f, "${this.type}([[x={}]])", self.[[x]])
            }
          }
        `)
        break
      }

      await f.inputSync(`
        impl std::fmt::Debug for ${this.type} {
          fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
            f.debug_struct("${this.type}")
              .field("${f.n1}", &self.${f.n2})
              .finish()
          }
        }
      `)
      break

    case 'impl Ord':
      this.ord = `
        impl Ord for ${this.type} {
          fn cmp(&self, other: &Self) -> Ordering {
            self.name.cmp(&other.name)
          }
        }`
      this.hasCase = true
    case 'impl Eq':
      this.eq = `impl Eq for ${this.type} {}`
      if(!this.hasCase) {
        this.hasCase = true
        this.isEq = true
      }
    case 'impl PartialOrd':
      this.pord = `
        impl PartialOrd for ${this.type} {
          fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
            self.name.partial_cmp(&other.name)
          }
        }`
      if(this.isEq) this.pord = ''
    case 'impl PartialEq':
      await f.inputSync(`
        impl PartialEq for ${this.type} {
          fn eq(&self, other: &Self) -> bool {
            self.[[(name)]] == other.name
          }
        }
        ${this.eq}__emptyRemove__
        ${this.ord}__emptyRemove__
        ${this.pord}__emptyRemove__
      `)
      break
    // endregion
    // region collection
    case 'list':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        let ${f.lastExpression} = vec![[[1, 2, 3]]];
      `)
      break
    case 'push .ad':
      if(f.isEndSpace) {
        await f.inputSync(f.surplusNoLastExpression + `
          ${f.lastExpression}.extend([${f.end}])${f.endSemicolon}
        `)
        break
      }
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}(${f.end})${f.endSemicolon}
      `)
      break
    case 'insert':
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}([[index]], ${f.end})${f.endSemicolon}
      `)
      break

    case 'remove 移除 - 返回1':
      if(!f.isEndSpace && !f.d2Str) {
        await f.inputSync(f.surplusNoLastExpression + `
          ${f.lastExpression}.${f.funName}(${f.dStr || '[[index]]'})${f.endSemicolon}
        `)
        break
      }
    case 'drain 删除指定范围 - 返回1':
      this.range = '[[1..3]]'
      if(f.d2Str) {
        this.range = `${f.dStr}..${f.d2Str}`
      } else if(f.dStr && f.isEndDoubleSpace) {
        this.range = `..${f.dStr}`
      } else if(f.dStr && f.isEndSpace) {
        this.range = `${f.dStr}..`
      }
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.has1 && 'let m: Vec<_> = '}${f.lastExpression}.drain(${this.range})${f.has1 && '.collect()'}${f.endSemicolon}
      `)
      break
    case 'split_off 拆分向量 一分为二':
      // language=HTML
      f.info(`
        ${f.t("从指定索引(包含)开始 ➞ 第二个 vec")}
      `)
      await f.inputSync(f.surplusNoLastExpression + `
        let v2 = ${f.lastExpression}.${f.funName}(${f.dStr || '[[index]]'})${f.endSemicolon}
      `)
      break

    case 'get - 返回 Option':
      await f.inputSync(f.surplusNoLastExpression + `
        let v = match ${f.lastExpression}.get(${f.dStr || '[[index]]'}){
          Some(v) => v,
          None => &${f.end},
        }${f.endSemicolon}
      `)
      break
    case 'with_capacity 指定大小':
      await f.inputSync(f.surplusNoLastExpression + `
        let mut ${f.lastExpression || '[[(ls)]]'} = Vec::with_capacity(${f.dStr || '[[size]]'});
      `)
      break
    case 'reserve 调整大小':
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression || '[[(ls)]]'}.${f.funName}(${f.dStr || '[[size]]'});
      `)
      break

    case 'sort':
    case 'sort_unstable - 相等元素位置不保持':
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}();
      `)

      break
    case 'sort_by':
    case 'sort_unstable_by - 相等元素位置不保持':
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}(|a, b| a${f.end}.partial_cmp(b).unwrap());
      `)
      break
    case 'for':
      await f.inputSync(`
        for v in ${f.lastExpression} {
          ${f.end}
        }
      `)
      break

    // endregion

    // region datetime
    case 'datetime! parse 解析':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        time::macros::datetime!(${f.lastExpression})${f.endSemicolon}
      `)
      break
    // endregion
    // region IO
    case 'read 读':
      await f.inputSync(f.surplusNoLastExpression + `
        let [[(text)]] = match fs::read_to_string(${f.lastExpression}) {
          Ok(v) => v,
          Err(err) => {
            eprintln!("{} failed to read from file '{}':\\n  {:?}", "Error".red().bold(), ${f.lastExpression}.green(), err);
            std::process::exit(1);
          }
        };
      `)
      break
    case 'write 写':
      await f.inputSync(f.surplusNoLastExpression + `
        match fs::write([[file]], &${_.replace(f.lastExpression, /^&/g, '')}) {
          Ok(_) => {},
          Err(err) => {
            eprintln!("{} failed to write to file:\\n  {:?}", "Error".red().bold(), err);
          }
        };
      `)
      break
    // endregion
    // region math

    case 'checked_add 检查-加':
    case 'checked_sub 检查-减':
    case 'checked_mul 检查-乘':
    case 'checked_div 检查-除':
    case 'checked_rem 检查-余':
    case 'checked_neg 检查-负':
    case 'checked_abs 检查-绝对值':
    case 'checked_pow 检查-幂次':
    case 'checked_shl 检查-按位左移':
    case 'checked_shr 检查-按位右移':
    case 'wrapping_add 回绕-加':
    case 'wrapping_sub 回绕-减':
    case 'wrapping_mul 回绕-乘':
    case 'wrapping_div 回绕-除':
    case 'wrapping_rem 回绕-余':
    case 'wrapping_neg 回绕-负':
    case 'wrapping_abs 回绕-绝对值':
    case 'wrapping_pow 回绕-幂次':
    case 'wrapping_shl 回绕-按位左移':
    case 'wrapping_shr 回绕-按位右移':
    case 'saturating_add 饱和-加':
    case 'saturating_sub 饱和-减':
    case 'saturating_mul 饱和-乘':
    case 'saturating_neg 饱和-负':
    case 'saturating_abs 饱和-绝对值':
    case 'saturating_pow 饱和-幂次':
    case 'overflowing_add 溢出-加':
    case 'overflowing_sub 溢出-减':
    case 'overflowing_mul 溢出-乘':
    case 'overflowing_div 溢出-除':
    case 'overflowing_rem 溢出-余':
    case 'overflowing_neg 溢出-负':
    case 'overflowing_abs 溢出-绝对值':
    case 'overflowing_pow 溢出-幂次':
    case 'overflowing_shl 溢出-按位左移':
    case 'overflowing_shr 溢出-按位右移':
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}(${f.dStr || f.end})
      `)
      break
    // endregion

    // region tools
    case 'red':
    case 'bold':
    case 'green':
    case 'bright_black .grey':
      f.currentImport = 'use text_colorizer::*;'
      // language=HTML
      f.info(`
        [dependencies]
        text-colorizer = '1'
      `)
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}()
      `)
      break
    // endregion

    default:
      break
  }
}


