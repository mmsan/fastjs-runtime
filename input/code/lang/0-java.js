// >>> java
// @id 5M03COJOdMdhAn9o3t44Fq

import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'

const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedCommandOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

const streamSymbol = [
  'Files.lines',
  'Stream',
  '})',
  'stream',
  'forEach',
  'filter',
  'map',
  'flatMap',
  'peek',
  'distinct',
  'skip',
  'limit',
  'sorted',
  'allMatch',
  'anyMatch',
  'noneMatch',
  'findFirst',
  'findAny',
  'reduce',
  'max',
  'min',
  'count',
  'collect',
]


export async function main({child, argStr}) {


  let {argStrTrim} = f.getArg(argStr)
  function isStream() {
    if (argStr.trim() === '' || _.includes(argStr, 'Streamable.of')) return true
    return _.some(streamSymbol, (v, k) => _.includes(argStr, v))
  }

  let {lastExpression, surplusNoLastExpression, args, surplusNoArgs} = f.getArg(argStr)
  let isStream_ = isStream()
  let stream = isStream_ ? argStr.trimEnd() : lastExpression + '.stream()'
  let surplusNoStream = ''
  if(!isStream_) {
    surplusNoStream=f.surplusNoLastExpression
  }
  stream += '\n'
  let type = f.getInType()


  let varName = lastExpression

  function getSingular() {
    if (f.isPlural(lastExpression)) {
      return f.singular(lastExpression)
    }

    return 'v'
  }

  let funName = _.first(_.split(child, /\s+/))
  switch (child) {
    // region snippets
    case 'random 随机数':
      // @tip [min, max] 包含 min 和 max
      // language=JavaScript
      f.inputCode(surplusNoArgs+`
          (int)(Math.random()*(${args[1] || '[[max]]'}-${args[0] || '[[min]]'}+1) + ${args[0] || '[[min]]'})
      `)
      break
    case 'let 变量':
      f.inputPostfix(argStr, '.var')
      break
    case 'nn 不为空':
      // language=JavaScript
      f.inputCode(`
        if (${argStrTrim} != null) {
          ${f.end}
        }
      `)
      break
    case 'thread 线程':
      // language=HTML
      f.inputCode(`
        new Thread(() -> {
          ${f.argStrTrim||f.end}
        }).start();
      `)
      break
    case 'run-time 运行 执行 时长':
      // language=Java
      f.inputCode(`
        long startTime = System.currentTimeMillis();
        // ${f.t("测试代码")}
        ${f.end}

        long endTime = System.currentTimeMillis();
        System.out.println("${f.t("运行时间：")}" + (endTime - startTime) + "ms");
      `)
      break
    case 'rename 重命名 改名':
      f.inputCode(argStr + `new File([[${f.t('原 文件/目录绝对路径')}]]).renameTo(new File([[${f.t('新 绝对路径')}]]));`)
      break
    // endregion
    // region 基础 -----------------------------------------------------
    case '小数 有效位数 数字格式化':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        DecimalFormat df = new DecimalFormat("#.##");
        df.format(${lastExpression || '[[double]]'});
      `)
      // language=HTML
      f.info(`
        ${f.t("数字格式化")}:

        #.## : ${f.t("百分比")}
        ,### : ${f.t("千分位")}
        #.###E0 : ${f.t("科学计数")}
      `)
      break
    case 'class cls - 继承 抽象 实现':
      let [a1, ...aa] = f.args
      if (a1) {
        className = _.upperFirst(a1)
        aa = _.map(aa, (v, k) => _.upperFirst(v))
        this.arr.push(...aa)
      }
      if ((await f.matchPinyinInSearch('抽象') || hasLocalizedCommandOption('abstract'))) {
        this.abstract='abstract '
      }
      if ((await f.matchPinyinInSearch('继承') || hasLocalizedCommandOption('inheritance'))) {
        this.arr.push(`extends ${f.n1}`)
      }
      if ((await f.matchPinyinInSearch('实现') || hasLocalizedCommandOption('implementation'))) {
        this.arr.push(`implements ${f.n1}`)
      }

      if (_.size(this.arr)>0) {
        this.p = " "+_.join(this.arr, ' ')
      }

      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
        ${this.abstract}class ${className}${this.p}{
          ${f.end}
        }
      `)
      break
    case 'int':
      if (!f.isEndSpace) {
        f.inputCode(f.surplusNoLastExpression + `
          int ${lastExpression} = 0${f.end};
        `)
        break
      }
    case 'Int':
    case 'integer':
      f.inputCode(f.surplusNoLastExpression + `
        Integer ${lastExpression} = 0${f.end};
      `)
      break
    case 'bool':
    case 'boolean':
      if (!f.isEndSpace) {
        f.inputCode(f.surplusNoLastExpression + `
          boolean ${lastExpression} = false${f.end};
        `)
        break
      }
    case 'Bool':
    case 'Boolean':
      f.inputCode(f.surplusNoLastExpression + `
        Boolean ${lastExpression} = false${f.end};
      `)
      break
    case 'long':
      // @i18n longDeclaration
      if (!f.isEndSpace) {
        f.inputCode(f.surplusNoLastExpression + `
          long ${lastExpression} = 0${f.end};
        `)
        break
      }

    case 'Long':
      f.inputCode(f.surplusNoLastExpression + `
        Long ${lastExpression} = 0${f.end}L;
      `)
      break
    case 'double':
      if (!f.isEndSpace) {
        f.inputCode(f.surplusNoLastExpression + `
          double ${lastExpression} = 0${f.end};
        `)
        break
      }
    case 'Double':
      f.inputCode(f.surplusNoLastExpression + `
        Double ${lastExpression} = 0${f.end};
      `)
      break
    case 'str':
      f.inputCode(f.surplusNoLastExpression + `
        String ${lastExpression} = "${f.end}";
      `)
      break
    case 'sb':
      f.inputCode(f.surplusNoLastExpression + `
        StringBuilder ${lastExpression || 'sb'} = new StringBuilder();
      `)
      break
    case 'date':
      if(/^[a-zA-Z$_][a-zA-Z$0-9_.]*$/g.test(lastExpression)) {
        f.inputCode(f.surplusNoLastExpression + `
          Date ${lastExpression} = new Date();
        `)
        break
      }

      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        new Date(${f.lastExpression})${f.endSemicolon}
      `)
      break
    case 'fi finally':
      f.inputCode(argStr.endsWith(' ') ? argStr : (argStr + ' ') + `
        finally {
          ${f.end}
        }
      `)
      break
    case '静态 构造 函数 方法':
      f.inputCode(`
        static {
          ${f.end}
        }
      `)
      break
    case 'long to json':
      // @i18n longJsonString
      // >>> .*Entity.java.*
      f.inputCode(`
        @JsonSerialize(using=ToStringSerializer.class)
      `)
      break
    case 'ps public static':
      f.inputCode(`
        public static ${argStrTrim.replace(/\b(public|static)\b/g, '')}
      `)
      break
    case 'psv public static void':
      f.inputCode(`
        public static void ${argStrTrim.replace(/\b(public|static|void)\b/g, '')}
      `)
      break
    case 'notNull non':
      if (surplusNoLastExpression.trim()) {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          ${lastExpression} != null
        `)
      } else {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          if (${lastExpression} != null) {
          ${f.end}
          }
        `)
      }
      break
    case 'null':
      if (surplusNoLastExpression.trim()) {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          ${lastExpression} == null
        `)
      } else {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          if (${lastExpression} == null) {
          ${f.end}
          }
        `)
      }
      break
    case 'ofNull Optional':
      f.inputCode(surplusNoLastExpression + `
        Optional.ofNullable(${lastExpression || f.n1}).orElse(${f.end})
      `)
      break
    case 'toLong':
      f.inputCode(surplusNoLastExpression + `
        Long.parseLong(${lastExpression})
      `)
      break
    case 'toInt':
      f.inputCode(surplusNoLastExpression + `
        Integer.parseInt(${lastExpression})
      `)
      break
    case 'throw':
      f.inputCode(surplusNoLastExpression + `
        throw new Exception(${lastExpression || '"' + f.end + '"'});
      `)
      break
    case 'contains 包含':
      // language=Java
      f.inputCode(argStrTrim + `
        .contains("${f.end}")
      `)
      break
    case 'is 属于 - string1 .isString1':
      if(f.has1){
        this.type='String'
      }
      // language=Java
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression} instanceof ${this.type||'[[type]]'}
      `)
      break
    // endregion

    // region fun ------------------------------------------------------


    case 'eq equal':
      if (_.endsWith(lastExpression, `"`)) {
        // language=JavaScript
        f.inputCode(surplusNoLastExpression + `
          ${lastExpression}.equals(${f.end})
        `)
        break
      }
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        Objects.equals(${lastExpression || f.n1}, ${f.end})
      `)
      break
    case 'notEqual':
      if (_.endsWith(lastExpression, `"`)) {
        // language=JavaScript
        f.inputCode(surplusNoLastExpression + `
          !${lastExpression}.equals(${f.end})
        `)
      } else {
        // language=JavaScript
        f.inputCode(surplusNoLastExpression + `
          ObjectUtils.notEqual(${lastExpression || f.n1}, ${f.end})
        `)
      }
      break


    case '遍历 目录 文件':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        Files.walk(Paths.get(${lastExpression || '"[[name, name2...]]"'}))
        .filter(path -> path.toFile().isFile())
        .forEach(path -> {
        File file = path.toFile();
        ${f.end}
        });
      `)
      break
    // endregion
    // region 数组 -----------------------------------------------------
    case '数组 String':
      // language=HTML
      f.inputCode(surplusNoArgs + `
        new ${type}[]{${f.end}}
      `)
      break
    // endregion
    // region 集合 -----------------------------------------------------
    case 'toArray':
      // language=HTML
      f.inputCode(argStr + `
        .stream().toArray([[(Long)]][]::new)
      `)


      break
    case 'add .ad':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.add(${f.end})${f.endSemicolon}
      `)
      break

    case 'size':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.size()
      `)
      break

    case 'get .g':
      // <<< ^\s*[a-zA-Z$_][a-zA-Z$0-9_]*\s*$

      if(/[A-Za-z]+\S/g.test(f.searchArgStr)) {
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          ${f.lastExpression}.${f.funName}("${f.searchArgStr}")
        `)
        break
      }
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}(${f.dStr || f.searchArgStr ||f.end})
      `)
      break

    // endregion
    // region 文件 io --------------------------------------------------
    case 'exists 存在':
      f.inputCode(f.surplusNoLastExpression + `
        if (new File(${lastExpression || '[[filePath]]'}).exists()) {
          ${f.end}
        }
      `)
      break
    // endregion
    // region 流 -------------------------------------------------------
    case '数组流':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        Arrays.stream(${lastExpression})
      `)
      break
    case '文件流':
      // language=HTML
      f.inputCode(argStr + `
        Files.lines(Paths.get([["d:/demo.yml"]]))
      `)
      break
    case '无限流':
      // language=HTML
      f.inputCode(argStr + `
        Stream.generate([[Math::random]]).limit(100)
      `)
      // language=HTML
      f.info(`
        Stream.iterate(0, n -> n + 2) : ${f.t("偶数")}
      `)
      break
    case 'kv 流':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${lastExpression}.entrySet().stream()
      `)
      break
    case 'forEach 流':
    case 'collect 流':
    case 'reduce 流':
      // language=HTML
      f.inputCode(`
        ${stream}.${funName}(e -> ${f.end});
      `)
      break
    case 'filter 流':
    case 'map 流 ↑↑↑':
      // @i18n mapStream
    case 'peek 流':
    case 'allMatch 流':
    case 'anyMatch some find 流':
    case 'noneMatch 流':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression+`
        ${stream}.${funName}(e -> ${f.end})
      `)
      break
    case 'flatMap 流':
      // language=HTML
      f.inputCode(`
        ${stream}.${funName}(e -> [[stream]])
      `)
      // language=HTML
      f.info(`
        ${f.t("对象 ➞ 流")}
      `)
      break
    case 'sorted 流':
      // language=HTML
      f.inputCode(`
        ${stream}.${funName}(Comparator.comparing([[Student::getAge]]))
      `)
      // language=HTML
      f.info(`
        .sorted() : ${f.t("自然升序")}
        .sorted(Comparator.reverseOrder()) : ${f.t("自然降序")}
        .sorted(Comparator.comparing(Student::getAge)) : ${f.t("自定义升序")}
        .sorted(Comparator.comparing(...).reversed()) : ${f.t("自定义降序")}
      `)
      break
    case 'ifPresent 如果存在':
      f.inputCode(`
        .ifPresent(e -> ${f.end})
      `)
      break
    case 'max 流':
    case 'min 流':
      // language=HTML
      f.inputCode(`
        ${stream}.${funName}(Comparator.comparing(Integer::intValue))
      `)
      // language=HTML
      f.info(`
        String : Comparator.comparing(String::valueOf)
      `)
      break
    case 'findFirst 流':
    case 'findAny 流':
    case 'distinct 去重 流':
    case 'count 流':
      // language=HTML
      f.inputCode(`
        ${stream}.${funName}()
      `)
      break

    case 'skip 流':
    case 'limit 流':
      // language=HTML
      f.inputCode(`
        ${stream}.${funName}(${f.end})
      `)
      break

    case 'toList':
      if (isStream_) {
        // language=HTML
        f.inputCode(`
          ${stream}.collect(Collectors.toList())
        `)
      } else {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          Lists.newArrayList(${lastExpression})
        `)
      }
      break
    case 'toSet':
      if (isStream_) {
        // language=HTML
        f.inputCode(`
          ${stream}.collect(Collectors.toSet())
        `)
      } else {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          Sets.newHashSet(${lastExpression})
        `)
      }
      break
    case 'toMap':
      // language=HTML
      f.inputCode(`
        ${stream}.collect(Collectors.toMap([[Person::getCity]], e -> e))
      `)
      // language=HTML
      f.info(`
        ${stream}.collect(Collectors.toMap([[Person::getCity, Person::getSum]]))
      `)
      break
    case 'join':
      // language=HTML
      f.inputCode(surplusNoStream+`
        ${stream}.collect(Collectors.joining("[[(, ), start, end]]"))
      `)
      break
    case '真假分类 分区':
      // language=HTML
      f.inputCode(`
        ${stream}.collect(Collectors.partitioningBy([[(e -> )]])
      `)
      break
    case '求和':
      // language=HTML
      f.inputCode(`
        ${stream}.collect(Collectors.summingInt([[(e -> )]])
      `)
      break
    case '平均值/均值':
      // language=HTML
      f.inputCode(`
        ${stream}.collect(Collectors.averagingInt([[(e -> )]])
      `)
      break
    case '累加':
      // language=HTML
      f.inputCode(`
        ${stream}.collect(Collectors.reducing(0, [[Person::getSalary]], (a, b) -> [[a + b]]));
      `)
      break
    case 'groupBy 分类 分组':
      // language=HTML
      f.inputCode(`
        ${stream}.collect(Collectors.groupingBy([[Person::getSalary, Collectors.summingInt()]]));
      `)
      break
    case 'toStream':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        Stream.of(${lastExpression})
      `)
      break
    // endregion
    // region 类 -------------------------------------------------------
    case 'arr':
      // @i18n arrayAsList
      f.inputCode(f.argStr+`
        Arrays.asList([[e1, e2]])
      `)
      break
    case `arr ${f.types}`:
      // @i18n arrayDeclaration
      f.inputCode(`
        ${f.getInType()}[] ${varName || f.n1} = new ${f.getInType()}[[[size]]];
      `)
      break
    case `list ${f.types}`:
      // language=Java
      f.inputCode(surplusNoLastExpression + `
        List<${type}> ${lastExpression || 'list'} = Lists.newArrayList(${f.end});
      `)
      break
    case `map ${f.types}`:
      // @i18n mapDeclaration
      let [k, v] = f.getTypesFromSearch()
      if (!k) {
        k = f.n1
        v = f.n2
      }
      if (!v) {
        v = f.n1
      }
      f.inputCode(`
        Map<${k}, ${v}> ${varName || 'map'} = new HashMap<>();
      `)
      break
    case `set ${f.types}`:
      f.inputCode(`
        Set<${type}> ${varName || 'set'} = new HashSet<>();
      `)
      break
    case 'multiset 统计数量':
      f.input.inputCode2(surplusNoLastExpression + `
        HashMultiset<${type}> ${varName || 'multiset'} = HashMultiset.create();
      `)
      // language=HTML
      f.info(`
        ${f.t("统计数量")}
        multiset.count('好')
      `)
      break
    case 'AtomicReference 原子':
      f.inputCode(surplusNoLastExpression + `
        AtomicReference<${type}> ${varName || 'atomic'} = new AtomicReference<>([[default]]);
      `)
      // language=HTML
      f.info(`
        ${f.t("获取值")}
        Double aDouble = d.get();
      `)
      break

    // endregion

    // region str
    case 'toLowerCase 小写':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.toLowerCase()
      `)
      break
    // endregion

    // region 其他 -----------------------------------------------------
    case '十秒 定时':
      // <<< ^\s*$
      f.inputCode(`
        @Scheduled(cron = "*/10 * * * * ?")
      `)
      break
    case '*格式化 时间':
      // >>> java
      // language=JAVA
      f.inputCode(argStr+`
        new java.text.SimpleDateFormat("yyyy-MM-dd hh:mm:ss").format(${'[[(new Date())]]'})
      `)

      break
    case 'uuid':
      // language=HTML
      f.inputCode(argStr + `
        StringUtils.remove(UUID.randomUUID().toString(), '-')
      `)
      break

    case 'getenv 环境变量':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        StringUtils.trim(System.getenv("${f.lastExpression||f.end}"))
      `)
      break

    // endregion
    default:
      break
  }

}


