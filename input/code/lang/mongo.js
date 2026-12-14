// >>> .*(\.mongo|- Navicat Premium).*
// @id 21LM15K3h9fFK9Z2Kr4Saw
export async function main ({argStr, child}) {




  let {beginSpaceStr,lastExpression, surplusNoLastExpression,argStrTrim} = f.parseArgs(argStr)
  let hasDB=_.includes(argStrTrim, 'db.')
  let funName = _.first(_.split(child, /\s+/))

  // let dbAndFun=`${hasDB?'':'db.'}${hasCollection?'':(lastExpression?lastExpression+'.':'[[collection]].')}`

  let dbAndFun = argStrTrim || '[[collection]]'
  dbAndFun+=`.${funName}`
  if (!hasDB) {
    dbAndFun = 'db.' + dbAndFun
  }

  function inputForCollection (arg) {
    if (_.isNull(arg)) {
      arg = f.end
    } else if(_.isUndefined(arg)){
      arg = '{' + f.end + '}'
    }

    // language=HTML
    f.inputCode(`
      ${dbAndFun}(${arg})
    `)
  }

  function inputKey (arg) {
    // language=HTML
    f.inputCode(surplusNoLastExpression+`
      ${funName}: {
        ${arg || f.end},
      }
    `)
  }

  function inputCondition (arg) {
    lastExpression=lastExpression||'[[filed]]'
    // language=HTML
    f.inputCode(surplusNoLastExpression+`
      ${lastExpression}: {${funName}: ${arg || f.end}},
    `)
  }

  switch (child) {
    case 'find 查找':
      inputForCollection(`{${f.end}}`)
      // language=HTML
      f.info(`
        find([query], [projection: ${f.t("投影")}])
      `)
      break
    case 'insert save 插入':
    case 'remove 删':
    case 'aggregate 聚合':
      inputForCollection()
      break
    case 'skip 跳过':
    case 'limit':
      inputForCollection(null)
      break
    case 'sort 排序':
      inputForCollection(`{${f.end}}`)
      // language=HTML
      f.info(`
        // 1 ${f.t("升序")}
        // -1 ${f.t("降序")}
        db.demo.find().sort({age: 1})
      `)
      break
    case 'createIndex 创建 索引':
      inputForCollection(`{[[filed: 1]]}`)
      // language=HTML
      f.info(`
        // unique: true ${f.t("唯一性索引")}
        db.accountsWithIndex.createIndex({name: 1}, {unique: true})
      `)
      break
    case 'dropIndex 删除 索引':
      inputForCollection(`{[[filed: 1]]}`)
      // language=HTML
      f.info(`
        db.accountsWithIndex.dropIndex({name: 1})
      `)
      break
    case 'getIndexes 查询 查找 索引':
      inputForCollection('')
      break
    case 'count':
      // @i18n countDocuments
      // language=HTML
      f.inputCode(`
        ${dbAndFun}()
      `)
      break
    case 'update 更新':
      // language=HTML
      f.inputCode(`
        ${dbAndFun}({
          [[field]]: [[value]]
        },{
          ${f.end}
        })
      `)
      // language=HTML
      f.info(`
        db.collection.update(<query>, <update>, <options>)

          db.demo.update({
          age: 11
        }, {
            $set: { // $set
                age: 12
            }
        }, {
            upsert: true, // ${f.t("没有则插入 (默认不插入)")}
            multi: true, // ${f.t("更新所有 (默认一条)")}
        })
      `)
      break
    case '$project 投影':
      inputKey(`[[field]]: [[${f.t("1:包含, 0:不包含 (1)")}]]`)
      break
    case '$set 更新字段':
      inputKey('[[field]]: [[value]]')
      break
    case '$unset 删除字段':
      inputKey(`[[field]]: ''`)
      break
    case '$rename 重命名字段':
      inputKey(`[[field]]: [[newName]]`)
      break
    case '$inc 加 减':
      inputKey(`[[field]]: [[value ${f.t("负数为减")}]]`)
      break
    case '$mul 乘 除':
      inputKey(`[[field]]: [[value ${f.t("小数为除")}]]`)
      break
    case '$min 保留小值':
      // @i18n updateMinimum
    case '$max 保留大值':
      // @i18n updateMaximum
    case '$match 保留大值':
      inputKey(`[[field]]: [[value]]`)
      break

    case '$addToSet 添加元素 不重复':
      inputKey(`[[field]]: [[value]]`)
      // language=HTML
      f.info(`
        // ${f.t("插入多个元素")}
        db. accounts. update(
          {name: "karen"},
          {$addToSet: {contact: {$each: ["contact1","contact2"]}}}
        )
      `)
      break
    case '$pop 移除元素':
      inputKey(`[[field]]: [[${f.t("-1:第一个, 1:最后一个")}]]`)
      break
    case '$pullAll 移除元素':
      inputKey(`[[field]]: [[v1, v2]]`)
      break
    case '$pull 移除元素 根据条件':
      inputKey(`[[field]]: [[condition]]`)
      // language=HTML
      f.info(`
        db.accounts.update(
          {name: "karen"},
          {$pull: {contact: {$regex: /hi/}}}
        )
      `)
      break
    case '$lt 小于':
    case '$lte 小于等于':
    case '$gt 大于':
    case '$gte 大于等于':
    case '$ne 不等于':
    case '$not 非':
    case '$type 类型':
      inputCondition()
      break
    case '$in':
    case '$nin':
      inputCondition(`[${f.end}]`)
      break
    case '$exists 存在':
      inputCondition(`[[bool (true)]]`)
      break
    case '$and':
    case '$or':
    case '$nor':
      // language=HTML
      f.inputCode(`
        ${funName}: [{
          ${f.end}
        }]
      `)
      break
    case '$literal 常量':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: [[v]]
      `)
      // language=HTML
      f.info(`
        $literal: "$name" // ${f.t("指示常量字符串")}"$name"
      `)
      break
    case '$limit 管道':
    case '$skip 跳过 管道':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: ${f.end}
      `)
      break
    case '$unwind 展开数组':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: {
          path: '$[[filed]]',
        }
      `)
      // language=HTML
      f.info(`
        // [{name:'hi', arr:[1,2]}] ➞
        // [{name:'hi', arr:1}, {name:'hi', arr:2}]
        db.accounts.aggregate([
          {
            $unwind: {
              path: '$currency',
              includeArrayIndex: "index", // ${f.t("新增字段 index, 记录被展开元素在数组中的位置")}
              preserveNullAndEmptyArrays: true, // ${f.t("允许空数组")}
            }
          }
        ])
      `)
      break
    case '$sort 排序':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: {
          [[filed]]: [[${f.t("1: 升序, (-1): 降序")}]],
        }
      `)
      // language=HTML
      f.info(`
        // 1 ${f.t("升序")}
        // -1 ${f.t("降序")}
        db.demo.find().sort({age: 1})
      `)
      break
    case '$lookup 关联':
      // @i18n lookupJoin
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: {
          from: [[collection]],
          localField: [[field]],
          foreignField: [[field]],
          as: [[outField]]
        }
      `)
      // language=HTML
      f.info(`
        db.accounts.aggregate([
          {
            $lookup: {
              from: 'forex',
              localField: 'cμrrency',
              foreignField: 'ccy',
              as: 'forexData'
            }
          }
        ])
      `)
      break
    case '$lookup 复杂':
      // @i18n lookupPipeline
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: {
          from: [[collection]],
          let: {[[varName: $field]]},
          pipeline: [${f.end}],
          as: [[outField]]
        }
      `)
      // language=HTML
      f.info(`
        db.accounts.aggregate([{
          $lookup: {
            from: 'forex',
            let: {bal: '$balance'},
            pipeline: [{
              $match: {
                $expr: {
                  $and: [
                    {$eq: ['$date', new Date('2018-12-21')]},
                    {$gt: ['$$bal', 100]}
                  ]
                }
              }
            }],
            as: 'forexData'
          }
        }])
      `)
      break

    case '$group 分组':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: {
          _id: [[$filed]],
        }
      `)
      // language=HTML
      f.info(`
        db.transactions.aggregate([
          {
            $group: {
              _id: '$currency', // ${f.t("对整个文档进行分组")} _id: null
              totalQty: {$sum: '$qtγ'},
              totalNotional: {$sum: {$multiply: ['$price', '$qty']}},
              avgPrice: {$avg: '$price'},
              count: {$sum: 1},
              maxNotional: {$max: {$multiplγ: ['$price', '$qtγ']}},
              minNotional: {$min: {$multiply: ['$price', '$qtγ']}},
              symbols: {$push: '$symbol'} // $symbol ${f.t("总的有哪几种")}
            }
          }
        ])
      `)
      break
    case '$multiply 相乘':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: [${f.end}],
      `)
      break
    case '$sum 求和':
    case '$avg 平均值/均值':
    case '$max 管道':
      // @i18n maximumFieldValue
    case '$min 管道':
      // @i18n minimumFieldValue
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        ${funName}: '[[$field]]',
      `)
      break
    case 'count 数量':
      // @i18n countGroupDocuments
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        [[(count)]]: {$sum: 1},
      `)
      break
    case 'explain 性能':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        .explain("executionStats")
      `)
      // language=HTML
      f.info(`
        ${f.t("只能用于 find 不能用于管道")}
      `)
      break
    default:
      break
  }
}


