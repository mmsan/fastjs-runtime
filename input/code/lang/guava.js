// >>> java
// @id 3LTBFVPyLmCc4dhDV9PRlW
export function main({child, argStr}) {
  let {args,surplusNoArgs,lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  this.types = f.getTypesForIn()

  this.type1 = this.types[0] || '[[(String)]]'
  this.type2 = this.types[1] || '[[type2]]'
  this.type3 = this.types[2] || '[[type3]]'
  let [arg1, arg2, arg3, arg4]  = f.args
  let varName = arg1 || '[[varName]]'
  arg1 = arg1 || f.n1
  arg2 = arg2 || f.n2
  arg3 = arg3 || f.n3

  switch (child) {
    case `Bimap 双向 map - ${f.types}`:
      f.inputCode(surplusNoArgs + `
        BiMap<${this.type1}, ${this.type2}> ${varName} = HashBiMap.create();
      `)
      // language=HTML
      f.info(`
        bimap.inverse().get("valueXXX")
      `)
      break
    case `Table - ${f.types}`:
      f.inputCode(surplusNoArgs + `
        Table<${this.type1}, ${this.type2}, ${this.type3}> ${varName} = HashBasedTable.create();
      `)
      // language=HTML
      f.info(`
        tables.put("csc", "lwl", 1);
        tables.get("csc","lwl")
      `)
      break
    case `Multimap 多值|多个 map - ${f.types}`:
      f.inputCode(surplusNoArgs + `
        Multimap<${this.type1}, ${this.type2}> ${varName} = ArrayListMultimap.create();
      `)
      f.info(`
        ${f.t("一个键 可以存多个值")}
      `)
      break
    case 'MultiSet 多值 set':
      f.inputCode(surplusNoLastExpression + `
        ImmutableList.copyOf(${lastExpression})
      `)
      // language=HTML
      f.info(`
        set.size();
        set.count("xxx");
      `)
      break
    case 'ImmutableList 不可变 list':
      f.inputCode(surplusNoLastExpression + `
        ImmutableList.${lastExpression ? 'copyOf' : 'of'}(${lastExpression || f.end})
      `)
      break
    case 'ImmutableSet 不可变 set':
      f.inputCode(surplusNoLastExpression + `
        ImmutableSet.${lastExpression ? 'copyOf' : 'of'}(${lastExpression || f.end})
      `)
      break
    case 'ImmutableMap 不可变 map':
      f.inputCode(surplusNoLastExpression + `
        ImmutableMap.${lastExpression ? 'copyOf' : 'of'}(${lastExpression || f.end})
      `)
      break


    case '交集 map':
      f.inputCode(surplusNoLastExpression + `
        Maps.difference(${lastExpression}, ${f.n1}).entriesInCommon()
      `)
      break
    case '差集 map':
      f.inputCode(surplusNoLastExpression + `
        Maps.difference(${lastExpression}, ${f.n1}).entriesDiffering()
      `)
      // language=HTML
      f.info(`
        MapDifference
        <String, Integer> mapDifference = Maps.difference(mapA, mapB);
        // ${f.t("key 和 value 都相同")}
        mapDifference.entriesInCommon()

        // ${f.t("key 相同的, value 不同的")}
        mapDifference.entriesDiffering()

        // ${f.t("只存在 第一个 map 中")}
        mapDifference.entriesOnlyOnLeft()

        // ${f.t("只存在 第二个 map 中")}
        mapDifference.entriesOnlyOnRight()
      `)
      break
    case '子级':
      f.inputCode(surplusNoLastExpression + `
        Sets.powerSet(${lastExpression})
      `)
      break
    case '笛卡尔积 集合组合':
      f.inputCode(surplusNoLastExpression + `
        Sets.cartesianProduct(${lastExpression}, ${f.n1})
      `)
      break
    case '正则分割':
      f.inputCode(surplusNoLastExpression + `
        List <String> result= Splitter.onPattern("[[regex]]").omitEmptyStrings().splitToList(${lastExpression});
      `)
      break
    case 'EventBus 事件':
      f.inputCode(surplusNoLastExpression + `
        EventBus eventBus = new EventBus("${f.end}");
      `)
      f.info(`
        @Data
        @AllArgsConstructor
        public class OrderMessage {
          String message;
        }

        // ${f.t("使用 @Subscribe 注解,表明使用dealWithEvent 方法处理 OrderMessage类型对应的消息")}
        // ${f.t("可以注解多个方法,不同的方法 处理不同的对象消息")}
        public class OrderEventListener {
          @Subscribe
          public void dealWithEvent(OrderMessage event) {
            System.out.println("${f.t("内容：")}" + event.getMessage());
          }
        }
        -------------------------------------
        EventBus eventBus = new EventBus("demo");
        // ${f.t("注册")}
        eventBus.register(new OrderEventListener());
        // ${f.t("发布消息")}
        eventBus.post(new OrderMessage("msg"));
      `)
      break

    case 'copyFile 复制文件 拷贝文件':
      f.inputCode(surplusNoLastExpression + `
        Files.copy(${lastExpression || '[[from]]'}, [[to]]);
      `)
      break

    default:
      break
  }
}


