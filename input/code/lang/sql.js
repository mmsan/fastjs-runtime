// >>> .*(\.sql|DDL|Navicat).*
// @id 5T7EWmxLji34t9WdfMWmvG

export async function main ({argStr, child}) {

  let re

  let {beginSpaceStr,lastExpression, surplusNoLastExpression,argStrTrim} = f.parseArgs(argStr)
  switch (child) {


    case 'select 查询':
      // language=SQL
      // noinspection SqlNoDataSourceInspection
      f.inputCode(`
        select *
        from [[table_name]]
        [[( where )]];
      `)
      break
    case 'count 数量':
      // << (select|SELECT)
      if(_.startsWith(f.trimmedArgText, 'select ') || _.startsWith(f.trimmedArgText, 'SELECT ')) {
        f.trimmedArgText = _.replace(f.trimmedArgText, /(?<=(select|SELECT) )\*/g, 'count(*)')
      }

      // language=text
      await f.inputSync(`
        ${f.trimmedArgText}
      `)
      break
    case '修改 update 改':
      // language=SQL
      // noinspection SqlNoDataSourceInspection
      f.inputCode(`
        update [[tableName]] set
        [[column_name]] = [[newValue, cc=vv]]
        where ${f.end};
      `)
      break
    case '删除 delete 删':
      // language=SQL
      // noinspection SqlNoDataSourceInspection
      f.inputCode(`
        delete from [[tableName]] where ${f.end};
      `)
      break


    case '删除表':
      // language=SQL
      // noinspection SqlNoDataSourceInspection

      f.inputCode(`
        drop table if exists [[tableName]];
      `)
      break
    case 'drop 删除列':
      // language=SQL
      // noinspection SqlNoDataSourceInspection
      f.inputCode(`
        alter table [[table_name]] drop [[column_name]];
      `)
      break
    case 'add 添加列':
      // language=SQL
      // noinspection SqlNoDataSourceInspection
      f.inputCode(`
        alter table [[table_name]] add [[column_name]];
      `)
      break
    case '视图':
      // language=SQL
      // noinspection SqlNoDataSourceInspection
      f.inputCode(`
        create view v_goods as [[${f.tLong({ en: 'select statement', 'zh-CN': 'select 语句', 'zh-TW': 'select 語句', ja: 'select 文', es: 'sentencia select', de: 'select-Anweisung', fr: 'instruction select' , ko: "select 문"})}]]
      `)
      break
    case '事务':
      // language=SQL
      // noinspection SqlNoDataSourceInspection
      f.inputCode(`
        begin;
        ${f.end}
        commit;
      `)
      break
    default:
      break
  }

  re && f.input.inputString(argStr + re)
}



