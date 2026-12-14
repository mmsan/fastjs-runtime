// >>> java
// @id 2eQWZqBSKm28SxyQe9YV6f
export function main ({child, argStr}) {


  let {args,surplusNoArgs,lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  let {0: arg1, 1: arg2, 2: arg3} = args
  let funName = f.getFunName(child)

  switch (child) {
    // region IOUtils --------------------------------------------------
    case '写入流 str to stream':
      // language=HTML
      f.inputCode(`
        try (
          InputStream is = IOUtils.toInputStream(${lastExpression}, "utf-8");
          OutputStream os = new FileOutputStream("[[path]]")
        ) {
          IOUtils.copy(is, os);
        }
      `)
      // language=HTML
      f.info(`
        copyLarge：${f.t("同copy，支持2GB以上数据的复制")}
      `)
      break
    case '流 to 文件':
      // language=HTML
      f.inputCode(`
        FileUtils.copyInputStreamToFile(new FileInputStream("D://test/test1"), new File("D://test/test1"));
      `)
      break
    case '读取文件 file to str':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        FileUtils.readFileToString(new File("${lastExpression||"[[path]]"}"), "utf-8");
      `)
      break
    case '写入文件 str to file':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        FileUtils.writeStringToFile(new File("${f.end}"), ${lastExpression||"[[str]]"}, StandardCharsets.UTF_8);
      `)
      break
    case 'readLines 读取行':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        try (FileInputStream fin = new FileInputStream(${lastExpression||"[[path]]"})) {
          List<String> lines = IOUtils.readLines(fin, "utf-8");
          ${f.end}
        } catch (IOException e) {
          e.printStackTrace();
        }
      `)
      break
    case 'writeLines 写入行':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        try (OutputStream os = new FileOutputStream("test3.txt")) {
          IOUtils.writeLines(${lastExpression||[[list]]}, IOUtils.LINE_SEPARATOR_WINDOWS, os, "utf-8");
        } catch (IOException e) {
          e.printStackTrace();
        }
      `)
      break
    // endregion

    // region FileUtils ------------------------------------------------
    case '删除文件':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FileUtils.deleteQuietly(${lastExpression||f.end})${f.endSemicolon}
      `)
      break
    case '创建目录':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        File dir = new File("${lastExpression||'[[dir]]'}");
        try {
          FileUtils.forceMkdirParent(dir);
          FileUtils.forceMkdir(dir);
        } catch (IOException e) {
          e.printStackTrace();
        }
      `)
      break
    case '删除目录':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        try {
          FileUtils.deleteDirectory(new File(${lastExpression||f.n1}));
        } catch (IOException e) {
          e.printStackTrace();
        }
      `)
      break
    case '清空目录':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        try {
          FileUtils.cleanDirectory(new File(${lastExpression||f.n1}));
        } catch (IOException e) {
          e.printStackTrace();
        }
      `)
      break
    case '复制目录 拷贝目录':
      // @i18n copyDirectory
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FileUtils.copyDirectory(new File("${lastExpression||'[[from]]'}"), new File("[[to]]"));
      `)
      break
    case '复制目录 拷贝目录 筛选':
      // @i18n copyFilteredDirectory
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FileUtils.copyDirectory(new File("${lastExpression||'[[from]]'}"), new File("[[to]]"), pathname -> {
          if(pathname.isDirectory()) return true;

          String name = pathname.getName();
          return name.endsWith(".txt") || name.endsWith(".jpg");
        });
      `)
      break

    case '移动文件 移动目录':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FileUtils.moveFileToDirectory(new File("${lastExpression||'[[from]]'}"), new File("[[to]]"), true);
      `)
      break
    case '下载文件':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        URL url = new URL("http://www.");
        File file = new File("");
        FileUtils.copyURLToFile(url, file);
      `)
      break
    case '获取网页':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        URL webUrl = new URL("https://www.");
        InputStream ins = webUrl.openStream();
        String contents = IOUtils.toString(ins, "utf-8");
      `)
      break
    case '文件大小':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FileUtils.sizeOf(new File("${lastExpression||f.n1}"))
      `)
      break
    case '目录大小':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FileUtils.sizeOfDirectory (new File("${lastExpression||f.n1}"))
      `)
      break
    // endregion

    // region StringUtils ----------------------------------------------
    case 'isNumeric 数字':
    case 'isNumericSpace 数字 空格':
    case 'isAllLowerCase 全小写 全部小写':
    case 'isAllUpperCase 全大写 全部大写':
    case 'deleteWhitespace 删除空格':
    case 'capitalize 首字母大写':
    case 'uncapitalize 首字母小写':
    case 'reverse 反转 颠倒':
      // @i18n reverseString
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.${funName}(${lastExpression||f.n1})
      `)
      break
    case 'startsWith 开头 开始':
    case 'endsWith 结尾':
    case 'contains 包含':
      // @i18n stringContains
    case 'containsAny 包含相同字符':
      // @i18n containsAnyCharacter
    case 'containsNone 不包含相同字符':
    case 'abbreviate 省略尾部 省略结尾':
    case 'appendIfMissingIgnoreCase 加后缀':
    case 'substringBefore 截取 指定字符串 之前的字符串':
    case 'substringBeforeLast 截取 最后一个指定字符串 之前的字符串':
    case 'substringAfter 截取 指定字符串 之后的字符串':
    case 'substringAfterLast 截取 最后一个指定字符串 之后的字符串':
    case 'countMatches 出现次数':
    case 'remove 去除字符 去掉字符':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.${funName}(${lastExpression||f.n1}, "${f.end}")
      `)
      break
    case 'startsWithAny 开头 开始 之一':
    case 'endsWithAny 结尾 之一':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.${funName}(${lastExpression||f.n1}, new String[]{"${f.end}"})
      `)
      break
    case 'getCommonPrefix 开始相同部分':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.${funName}(new String[]{${lastExpression||"[[1]]"}, "${f.end}"})
      `)
      break
    case 'replace 替换所有':
    case 'replaceOnce 替换一次':
    case 'rightPad 补全':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.${funName}(${lastExpression||f.n1}, "${f.n2}", "${f.n3}")
      `)
      break
    case 'abbreviateMiddle 省略中间':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.${funName}(${lastExpression||f.n1}, "[[(...)]]", "${f.n3}")
      `)
      break

    case 'replaceEach 对应替换':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.${funName}(${lastExpression||f.n1}, new String[]{"[[from1, from2...]]"}, new String[]{"[[to1, to2...]]"})
      `)
      break

    case 'isEmpty 为空 空白':
      // @i18n isEmptyString
    case 'isBlank 空白 为空':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.isBlank(${lastExpression||f.n1})
      `)
      break
    case 'isNotEmpty 不为空 不为空白':
      // @i18n isNotEmptyString
    case 'isNotBlank 非空':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.isNotBlank(${lastExpression||f.n1})
      `)
      break
    case 'trim 去除首尾空格':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        StringUtils.trimToEmpty(${lastExpression||f.n1})
      `)
      break

    // endregion

    // region FilenameUtils --------------------------------------------
    case 'concat 合并路径和文件名':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FilenameUtils.${funName}(${lastExpression||'[[fileDirectory]]'}, ${f.end||'[[fileName]]'})
      `)
      break
    case 'getName 文件名':
    case 'getBaseName 文件名 无后缀':
    case 'getExtension 后缀':
    case 'removeExtension 去除后缀':
    case 'getFullPath 目录':
    case 'normalize 当前系统目录 无结尾分隔符':
    case 'normalizeNoEndSeparator 当前系统目录 无结尾分隔符':
    case 'getPathNoEndSeparator 去除结尾分隔符':
    case 'separatorsToUnix 转换分隔符为 linux 系统分隔符':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FilenameUtils.${funName}(${lastExpression||'[[path]]'})
      `)
      break
    case 'directoryContains 包含指定文件或目录':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FilenameUtils.${funName}(${lastExpression||'[[path]]'}, "[[file|dir]]")
      `)
      break
    case 'isExtension 是否扩展名 后缀':
      // @i18n hasFileExtension
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FilenameUtils.${funName}(${lastExpression||'[[path]]'}, "${f.end}")
      `)
      break
    case 'isExtension 是否扩展名 后缀 多个 数组':
      // @i18n hasAnyFileExtension
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        FilenameUtils.${funName}(${lastExpression||'[[path]]'}, new String[]{"${f.end}"})
      `)
      break
    // endregion

    // region CollectionUtils ------------------------------------------
    case 'isEmpty 集合为空':
      // @i18n isEmptyCollection
    case 'isNotEmpty 集合不为空':
      // @i18n isNotEmptyCollection
    case 'reverseArray 反转数组':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        CollectionUtils.${funName}(${lastExpression||f.n1})
      `)
      break
    case 'subtract 差集':
    case 'union 并集':
    case 'intersection 交集':
    case 'disjunction 交集的补集 唯一':
    case 'isEqualCollection 集合是否相等':
    case 'collate 集合合并':
    case 'containsAll 包含所有':
    case 'containsAny 包含一个':
      // @i18n containsAnyCollectionItem
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        CollectionUtils.${funName}(${lastExpression||f.n1}, ${f.end})
      `)
      break
    // endregion



    // region other ----------------------------------------------
    case 'md5Hex':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        DigestUtils.${funName}(${lastExpression||f.end})
      `)
      break
    case 'contains 数组包含':
      // @i18n arrayContains
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ArrayUtils.${funName}(${lastExpression||f.n1}, ${f.end})
      `)
      break
    case 'reverse 数组颠倒 反转':
      // @i18n reverseArrayInPlace
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ArrayUtils.reverse(${lastExpression||f.n1})
      `)
      break

    case 'format 格式化 日期 时间 - 秒1 毫秒2 日3 天3 分4':
      this.format='yyyy-MM-dd HH:mm:ss'
      if(f.has2){
        this.format='yyyy-MM-dd HH:mm:ss:SSS'
      } else if(f.has3){
        this.format='yyyy-MM-dd'
      } else if(f.has4){
        this.format='yyyy-MM-dd HH:mm'
      }
      f.inputCode(surplusNoLastExpression+`
        ${lastExpression||f.n1}.toInstant()
          .atZone(ZoneId.systemDefault())
          .toLocalDate()
          .format(DateTimeFormatter.ofPattern("${this.format}"));
      `)
      // language=HTML
      f.info(`
        yyyy-MM-dd HH:mm:ss SSS
        y ${f.t("年")}
        M ${f.t("月")}
        d ${f.t("日")}
        H ${f.t("24进制的小时")}
        h ${f.t("12进制的小时")}
        m ${f.t("分钟")}
        s ${f.t("秒")}
        S ${f.t("毫秒")}
      `)
      break
    case '解析日期 parseDate':
      // >>> java
      f.inputCode(surplusNoLastExpression+`
        Date.from(
          LocalDate.parse(${lastExpression||f.n1}, DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss${f.end}"))
            .atStartOfDay(ZoneId.systemDefault())
            .toInstant()
        )
      `)
      // language=HTML
      f.info(`
        y ${f.t("年")}
        M ${f.t("月")}
        d ${f.t("日")}
        H ${f.t("24进制的小时")}
        h ${f.t("12进制的小时")}
        m ${f.t("分钟")}
        s ${f.t("秒")}
        S ${f.t("毫秒")}
      `)
      break
    case 'randomNumeric 随机字符 数字':
    case 'randomAlphabetic 随机字符 大小写字母':
    case 'randomAlphanumeric 随机字符 大小写字母 数字':
    case 'randomAscii 随机字符 特殊字符':
      // >>> java
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        RandomStringUtils.${funName}(${lastExpression||'[[len]]'})
      `)
      // language=HTML
      f.info(`
        ${f.t("两个参数: 字符串长度范围")}
      `)
      break
    case 'isNumber 是否是有效数字':
      // >>> java
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        NumberUtils.isNumber(${lastExpression||'[[len]]'})
      `)
      break
    // endregion


    default:
      break
  }
}


