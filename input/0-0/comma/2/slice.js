// @id 6ptLzmIby5yMVF5HsZy7Is
import {inputDate, inputMonth, inputYear} from "../../../../utils/f-str.js";
import {replaceSizeFromJs} from "../../../code/base/substr.js";



export async function main({argStr, child, search}) {
  if(f.isDouble) return
  
  // rust
  if(f.isRs()){
    d`&ls,1 3 ➞ &ls[1..3]`
    d`&ls,2 ] ➞ &ls[2..]`
    d`&ls,2  ] ➞ &ls[..2]`
    d`map,key ➞ map["key"]`
    
    if(f.d2Str) {
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        &${_.replace(f.lastExpression, /^&/g, '')}[${f.dStr}..${f.d2Str}]
      `)
    } else if(f.dStr && f.isEndDoubleSpace){
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        &${_.replace(f.lastExpression, /^&/g, '')}[..${f.dStr}]
      `)
    } else if(f.dStr && f.isStartSpace){
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        &${_.replace(f.lastExpression, /^&/g, '')}[${f.dStr}..]
      `)
    } else if(f.dStr){
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        &${_.replace(f.lastExpression, /^&/g, '')}[${f.dStr}]
      `)
    } else if(f.lastExpression && !f.isInBracket && !search.includes(' ')){
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}["${search}"]
      `)
      
    }
    return
  }
  
  
  let argStrTimeEnd = _.trimEnd(argStr)
  if(f.isC() && f.isEndSpace) {
    d`c: [struct,name ] ➞ struct->name`
    if(/^[a-zA-Z$_][a-zA-Z$0-9_]*\s*$/g.test(search)) {
      // language=HTML
      await f.inputSync(argStrTimeEnd + `
        ->${_.trim(search)}
      `)
    }
    return
  }
  
  
  
  if(f.isPy()) {
    d`arr, 3 ➞ arr,0 3 ➞ arr[0, 3]`
    if(/^\s+-?(0|[1-9]\d*)$/g.test(search)) {
      search = '0' + search
    }
  }
  
  // dict, key ➞ ✖
  if(_.startsWith(search, ' ') && !/^\s*\d+\s*$/g.test(search)) {
    return
  }
  // (...dict,key ➞ ✖
  // (...dict,key ] ➞ dict[key]
  let isEndSpace = _.endsWith(search, ' ')
  if(/[(\[{]/g.test(f.encoderString(argStr)) &&
    !isEndSpace &&
    !/^(\s*-?(0|[1-9]\d*)\s*)+$/g.test(search)) {
    return
  }

  if(!['py', 'cs', 'js'].includes(f.editCodeType)) return
  d`dict,key ➞ dic['key']`
  if(f.isPy()) d`py: list,1 3 ➞ list[1, 3]`
  
  // js: 只匹配之前是变量 || xxx,1
  // if(f.isJs() && !(
  //   /^\s*[a-zA-Z$_][a-zA-Z$.0-9_]*$/g.test(argStr) ||
  //   /^-?\d+ ?$/g.test(search))) return
  
  if(/^-?(0|[1-9]\d*)(\.\d+)$/g.test(search)) return
  if(['t', 'f', 'n'].includes(search)) return
  if(f.isPy() && ['True', 'False', 'None'].includes(f.lastExpression)) return
  if(f.isJs() && ['true', 'false', 'null', 'undefined'].includes(f.lastExpression)) return
  
  
  if(isEndSpace && f.isJs()) return
  if(isEndSpace) {
    search = _.trimEnd(search)
  }
  if(
    _.startsWith(search, ' ') ||
    !/(\)|\]|[a-zA-Z$_][a-zA-Z$\d_]*)\s*$/g.test(argStr)
  ) {
    return
  }
  if(_.isEmpty(_.trim(search))) return
  if(search.includes(':') && !f.isPy()) return
  if(_.isEmpty(_.trim(argStrTimeEnd))) return
  
  

  d`dict,key value ➞ dict['key'] = value`
  let quoteChar = f.quoteChar
  if(f.isJs()) quoteChar = ''
  
  let isSlicePy = f.isPy() && (/\b(df|np)\b/g.test(search) || /^\d+\s+\S/g.test(search))
  
  if(!isSlicePy && search.includes(' ')) {
    let [k, v] = _.split(search, /\s+/)
    if(v) {
      k = `${quoteChar}${k}${quoteChar}`
      f.inputCode(argStrTimeEnd + `
        [${k}] = ${v}${f.end}${f.endSemicolonSure}
      `)
      return
    }
  }
  
  let key = search
  
  if(f.isPy()) {
    key = getSlice(key, search)
    
    
    if(!key && /[a-zA-Z$_][a-zA-Z$\d_]*/g.test(search)) {
      key = `['${search}']`
    }
  }
  
  if(f.isJs()) {
    d`xx,[-1] ➞ _.last(xxx)`
    if(key === '-1' && !_.isEmpty(_.trim(f.surplusNoLastExpression))) {
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
      _.${'last'}(${f.lastExpression})
    `)
      return
    }
  }
  
  if(/^(-?\d+|[ijk])$/g.test(key)) {
    quoteChar = ''
    if(!f.isPy()) {
      d`ls.-1 ➞ ls[size-1]`
      if(_.startsWith(key, '-')) {
        
        
        key = replaceSizeFromJs(`_.size(${f.lastExpression})${key}`)
      }
    }
  }
  f.inputCode(argStrTimeEnd + `
    ${/^[\.\[]/g.test(key) ? key : (`[${quoteChar}${key}${quoteChar}]`)}
  `)
  
}

function getDate(g3) {
  if(/\d+[-/]\d+/g.test(g3)) {
    let count = _.size(_.split(g3, /[-/]/g))
    if(count === 3) {
      let date = _.first(inputDate(_.trim(g3)))
      if(date) {
        g3 = ' ' + `'${date}'`
      }
    } else if(count === 2) {
      let date = _.first(inputMonth(_.trim(g3)))
      if(date) {
        g3 = ' ' + `'${date}'`
      }
    }
  } else if(/['"]/g.test(g3) && /^['"]?\d+['"]?$/g.test(g3)) {
    let date = _.first(inputYear(_.trim(_.replace(g3, /['"]/g, ''))))
    if(date) {
      g3 = ' ' + `'${date}'`
    }
  }
  return g3
}

function getSlice(key, search) {
  key = _.trim(key)
  d`[a,1 ] ➞ a[1:]`
  if(f.isEndSpace && /^\d+$/g.test(key)) {
    return `[${key}:]`
  }
  let isNumpy = _.endsWith(key, ' np') || _.endsWith(key, ' ')
  if(isNumpy) {
    key = _.replace(key, /\s+np$/g, '')
  }
  let isDataFrame = f.isPy() && _.includes(f.argStr, 'df')
  if(_.endsWith(key, ' df')) {
    isDataFrame = true
    key = key.substring(0, _.size(key) - 3)
  }
  let hasTwo
  let hasOne
  key = _.replace(key, /\s*([><=]{1,2})\s*/g, '$1')
  key = _.replace(key, /\s*(is null|is not null)\s*/gi, (v, g1) => {
    return `${_.snakeCase(g1)} `
  })
  key = _.replace(key, /\s*in(\s\S+){1,}(?=(\s{2,}|\s*$))/gi, (v, g1) => {
    return `${_.replace(_.trimStart(v), /\s/g, '❄')} `;
  })
  let ss = _.split(key, /\s+/g)
  let isNegative = false
  if(_.includes(key, ' ') || /[><=]/g.test(key) || _.includes(key, ':')) {
    hasOne = true
    if(_.includes(key, '  ')) {
      let isAllNum = _.every(ss, (v, k) => /^\d+$/g.test(v))
      let isAllStr = _.every(ss, (v, k) => /^[a-zA-Z$_][a-zA-Z$\d_]*$/g.test(v))
      hasTwo = isAllNum || isAllStr
      if(hasTwo) {
        let [k1, k2] = _.split(key, /\s{2,}/g)
        let slice1 = _.chain(k1).split(/\s+/g).map((v, k) => isAllNum ? v : `'${v}'`).join(', ').value()
        let slice2 = _.chain(k2).split(/\s+/g).map((v, k) => isAllNum ? v : `'${v}'`).join(', ').value()
        return `${isAllNum ? '.iloc' : '.loc'}[[${slice1}], [${slice2}]]`
      }
    }
    let indexes = []
    let columns = []
    let filters = []
    let hasOr = false
    let range
    _.forEach(ss, (v, i) => {
      if(['!', '~'].includes(v)) {
        isNegative = true
      }
      
      let hasFilter = false
      v = _.replace(v, /(\S+?)([><=]+|is_not_|is_|in❄)(\S+)/g, (v, g1, g2, g3) => {
        hasFilter = true
        if(_.startsWith(g1, '|')) {
          hasOr = true
          g1 = _.replace(g1, /^\|+/g, '')
        }
        if(/^['"].*[^'"]$/g.test(g3) || /^[^'"].*['"]$/g.test(g3)) {
          g3 = _.replace(g3, /['"]/g, '')
          g3 = `'${g3}'`
        }
        if(_.startsWith(g3, '\'') && !_.endsWith(g3, '\'')) {
          g3 += '\''
        }
        g3 = ' ' + g3
        g2 = ' ' + g2
        
        if(g2 === ' is_') {
          g2 = '.isna()'
          g3 = ''
        } else if(g2 === ' is_not_') {
          g2 = '.notna()'
          g3 = ''
        } else if(g2 === ' in❄') {
          let arr = _.split(_.trimStart(g3), /❄/g)
          arr = _.map(arr, (v, k) => {
            if(!/^(\-)?\d+(\.\d+)?$/g.test(v)) {
              return `'${v}'`
            }
            
            return v
          })
          g2 = `.isin([${_.join(arr, ', ')}])`
          g3 = ''
        }
        
        // region dfDir
        if(!f.__dfDir) {
          f.__dfDir = ['T', '_AXIS_LEN', '_AXIS_ORDERS', '_AXIS_TO_AXIS_NUMBER', '_HANDLED_TYPES', '__abs__', '__add__', '__and__', '__annotations__', '__array__', '__array_priority__', '__array_ufunc__', '__array_wrap__', '__bool__', '__class__', '__contains__', '__copy__', '__deepcopy__', '__delattr__', '__delitem__', '__dict__', '__dir__', '__divmod__', '__doc__', '__eq__', '__finalize__', '__floordiv__', '__format__', '__ge__', '__getattr__', '__getattribute__', '__getitem__', '__getstate__', '__gt__', '__hash__', '__iadd__', '__iand__', '__ifloordiv__', '__imod__', '__imul__', '__init__', '__init_subclass__', '__invert__', '__ior__', '__ipow__', '__isub__', '__iter__', '__itruediv__', '__ixor__', '__le__', '__len__', '__lt__', '__matmul__', '__mod__', '__module__', '__mul__', '__ne__', '__neg__', '__new__', '__nonzero__', '__or__', '__pos__', '__pow__', '__radd__', '__rand__', '__rdivmod__', '__reduce__', '__reduce_ex__', '__repr__', '__rfloordiv__', '__rmatmul__', '__rmod__', '__rmul__', '__ror__', '__round__', '__rpow__', '__rsub__', '__rtruediv__', '__rxor__', '__setattr__', '__setitem__', '__setstate__', '__sizeof__', '__str__', '__sub__', '__subclasshook__', '__truediv__', '__weakref__', '__xor__', '_accessors', '_accum_func', '_add_numeric_operations', '_agg_by_level', '_agg_examples_doc', '_agg_summary_and_see_also_doc', '_align_frame', '_align_series', '_append', '_arith_method', '_as_manager', '_attrs', '_box_col_values', '_can_fast_transpose', '_check_inplace_and_allows_duplicate_labels', '_check_inplace_setting', '_check_is_chained_assignment_possible', '_check_label_or_level_ambiguity', '_check_setitem_copy', '_clear_item_cache', '_clip_with_one_bound', '_clip_with_scalar', '_cmp_method', '_combine_frame', '_consolidate', '_consolidate_inplace', '_construct_axes_dict', '_construct_axes_from_arguments', '_construct_result', '_constructor', '_constructor_sliced', '_convert', '_count_level', '_data', '_dir_additions', '_dir_deletions', '_dispatch_frame_op', '_drop_axis', '_drop_labels_or_levels', '_ensure_valid_index', '_find_valid_index', '_flags', '_from_arrays', '_from_mgr', '_get_agg_axis', '_get_axis', '_get_axis_name', '_get_axis_number', '_get_axis_resolvers', '_get_block_manager_axis', '_get_bool_data', '_get_cleaned_column_resolvers', '_get_column_array', '_get_index_resolvers', '_get_item_cache', '_get_label_or_level_values', '_get_numeric_data', '_get_value', '_getitem_bool_array', '_getitem_multilevel', '_gotitem', '_hidden_attrs', '_indexed_same', '_info_axis', '_info_axis_name', '_info_axis_number', '_info_repr', '_init_mgr', '_inplace_method', '_internal_names', '_internal_names_set', '_is_copy', '_is_homogeneous_type', '_is_label_or_level_reference', '_is_label_reference', '_is_level_reference', '_is_mixed_type', '_is_view', '_iset_item', '_iset_item_mgr', '_iset_not_inplace', '_item_cache', '_iter_column_arrays', '_ixs', '_join_compat', '_logical_func', '_logical_method', '_maybe_cache_changed', '_maybe_update_cacher', '_metadata', '_mgr', '_min_count_stat_function', '_needs_reindex_multi', '_protect_consolidate', '_reduce', '_reduce_axis1', '_reindex_axes', '_reindex_columns', '_reindex_index', '_reindex_multi', '_reindex_with_indexers', '_rename', '_replace_columnwise', '_repr_data_resource_', '_repr_fits_horizontal_', '_repr_fits_vertical_', '_repr_html_', '_repr_latex_', '_reset_cache', '_reset_cacher', '_sanitize_column', '_series', '_set_axis', '_set_axis_name', '_set_axis_nocheck', '_set_is_copy', '_set_item', '_set_item_frame_value', '_set_item_mgr', '_set_value', '_setitem_array', '_setitem_frame', '_setitem_slice', '_slice', '_stat_axis', '_stat_axis_name', '_stat_axis_number', '_stat_function', '_stat_function_ddof', '_take_with_is_copy', '_to_dict_of_blocks', '_typ', '_update_inplace', '_validate_dtype', '_values', '_where', 'abs', 'add', 'add_prefix', 'add_suffix', 'adult', 'agg', 'aggregate', 'align', 'all', 'animal', 'any', 'append', 'apply', 'applymap', 'asfreq', 'asof', 'assign', 'astype', 'at', 'at_time', 'attrs', 'axes', 'backfill', 'between_time', 'bfill', 'bool', 'boxplot', 'clip', 'columns', 'combine', 'combine_first', 'compare', 'convert_dtypes', 'copy', 'corr', 'corrwith', 'count', 'cov', 'cummax', 'cummin', 'cumprod', 'cumsum', 'describe', 'diff', 'div', 'divide', 'dot', 'drop', 'drop_duplicates', 'droplevel', 'dropna', 'dtypes', 'duplicated', 'empty', 'eq', 'equals', 'eval', 'ewm', 'expanding', 'explode', 'ffill', 'fillna', 'filter', 'first', 'first_valid_index', 'flags', 'floordiv', 'from_dict', 'from_records', 'ge', 'get', 'groupby', 'gt', 'head', 'hist', 'iat', 'idxmax', 'idxmin', 'iloc', 'index', 'infer_objects', 'info', 'insert', 'interpolate', 'isin', 'isna', 'isnull', 'items', 'iteritems', 'iterrows', 'itertuples', 'join', 'keys', 'kurt', 'kurtosis', 'last', 'last_valid_index', 'le', 'loc', 'lookup', 'lt', 'mad', 'mask', 'max', 'mean', 'median', 'melt', 'memory_usage', 'merge', 'min', 'mod', 'mode', 'mul', 'multiply', 'name', 'ndim', 'ne', 'nlargest', 'notna', 'notnull', 'nsmallest', 'nunique', 'pad', 'pct_change', 'pipe', 'pivot', 'pivot_table', 'plot', 'pop', 'pow', 'prod', 'product', 'quantile', 'query', 'radd', 'rank', 'rdiv', 'reindex', 'reindex_like', 'rename', 'rename_axis', 'reorder_levels', 'replace', 'resample', 'reset_index', 'rfloordiv', 'rmod', 'rmul', 'rolling', 'round', 'rpow', 'rsub', 'rtruediv', 'sample', 'select_dtypes', 'sem', 'set_axis', 'set_flags', 'set_index', 'shape', 'shift', 'size', 'skew', 'slice_shift', 'sort_index', 'sort_values', 'squeeze', 'stack', 'std', 'style', 'sub', 'subtract', 'sum', 'swapaxes', 'swaplevel', 'tail', 'take', 'to_clipboard', 'to_csv', 'to_dict', 'to_excel', 'to_feather', 'to_gbq', 'to_hdf', 'to_html', 'to_json', 'to_latex', 'to_markdown', 'to_numpy', 'to_parquet', 'to_period', 'to_pickle', 'to_records', 'to_sql', 'to_stata', 'to_string', 'to_timestamp', 'to_xarray', 'to_xml', 'transform', 'transpose', 'truediv', 'truncate', 'tz_convert', 'tz_localize', 'unstack', 'update', 'value_counts', 'values', 'var', 'weight', 'where', 'xs']
          
          _.remove(f.__dfDir, v => ['index'].includes(v))
        }
        
        
        // endregion
        if(f.__dfDir.includes(g1)) {
          g1 = `['${g1}']`
        } else {
          if(/^[A-Za-z\u4e00-\u9fa5]/g.test(g1)) {
            g1 = '.' + g1
          }
        }
        
        if(/[><=]/g.test(g2)) {
          g3 = getDate(g3)
        }
        
        if(/^\s*[a-zA-Z$_][a-zA-Z$\d_]*\s*$/g.test(g3)) {
          g3 = ` ${f.lastExpression}.${_.trim(g3)}`
        }
        
        return `${f.lastExpression}${g1}${g2}${g3}`
      })
      
      if(hasFilter) {
        filters.push(v)
      }
      
      if(/^\d+$/g.test(v)) {
        indexes.push(v)
        return
      }
      if(/^[a-zA-Z$_][a-zA-Z$\d_]*$/g.test(v)) {
        columns.push(`'${v}'`)
        return
      }
      
      if(_.includes(v, ':')) {
        if(/\d+[-/]/g.test(v) || /['"]/g.test(v)) {
          let ss = _.split(v, /:/g)
          ss = _.map(ss, (v, k) => {
            if([0, 1].includes(k)) {
              if(!/[-/]/g.test(v) && !/['"]/g.test(v)) {
                v += '\''
              }
              
              v = _.trim(getDate(v))
            }
            return v
          })
          if(f.moment(ss[0]).toDate() > f.moment(ss[1]).toDate()) {
            let [s1, s0] = ss
            ss[0] = s0
            ss[1] = s1
          }
          v = _.join(ss, ':')
        }
        range = v
      }
    })
    if(_.includes(key, ':')) {
      let isFirstNum = /^\d+$/g.test(ss[0])
      if(_.size(columns) > 0) {
        return `.loc[${range}, [${_.chain(columns).join(', ').value()}]]`
      } else if(_.includes(range, '\'')) { // 日期范围
        return `[${range}]`
      }
      if(isFirstNum) {
        return `${isDataFrame ? '.iloc' : ''}[[${_.join(indexes, ', ')}], ${range}]`
      } else {
        let indexesStr = `, [${_.join(indexes, ', ')}]`
        if(_.size(indexes) === 0) {
          indexesStr = ''
        }
        
        // numpy slice
        d`a,1:4:2 ::2 ➞ a[1:4:2, ::2]`
        if(!indexesStr && _.includes(key, ' ')) {
          if(/^[\d: ]+$/g.test(key)) {
            return `[${_.replace(key, /\s+/g, ', ')}]`;
          }
        }
        
        return `${isDataFrame ? '.iloc' : ''}[${range}${indexesStr}]`
      }
    }
    // at
    if(!_.endsWith(key, ' ') &&
      _.size(ss) === 2 &&
      (/^[a-zA-Z$_][a-zA-Z$\d_]*$/g.test(ss[0]) || /^\d+$/g.test(ss[0])) &&
      (/^[a-zA-Z$_][a-zA-Z$\d_]*$/g.test(ss[1]) || /^\d+$/g.test(ss[1])) &&
      isDataFrame) {
      if(/^\d+$/g.test(ss[0]) && /^\d+$/g.test(ss[1])) {
        return `.iat[${ss[0]}, ${ss[1]}]`
      }
      if(!/^\d+$/g.test(ss[1])) {
        if(/[a-zA-Z$_]/g.test(ss[0])) {
          ss[0] = `'${ss[0]}'`
        }
        
        return `.at[${ss[0]}, '${ss[1]}']`
      }
    }
    
    if(_.size(columns) > 0 || _.size(filters) > 0) {
      let columnsStr = `]`
      let hasColumn = false
      if(_.size(columns) > 0) {
        hasColumn = true
        columnsStr = `, [${_.join(columns, ', ')}]]`
      }
      
      if(_.size(filters) > 0) {
        if(_.size(filters) > 1) {
          filters = _.map(filters, (filter, k) => `(${filter})`)
        }
        let filterStr = _.join(filters, hasOr ? ' | ' : ' & ')
        if(isNegative) {
          filterStr = `~(${filterStr})`
        }
        return `${hasColumn ? '.loc' : ''}[${filterStr}${columnsStr}`
      } else if(_.size(indexes) > 0) {
        return `${hasColumn ? '.loc' : ''}[[${_.join(indexes, ', ')}]${columnsStr}`
      }
      
      return `.loc[:${columnsStr}`
    }
    if(_.size(indexes) > 0) {
      
      if(isNumpy) {
        return `[${_.join(indexes, ', ')}]`
      }
      
      d`arr,1 3 ➞ arr[1:3]`
      if(!isDataFrame && /^-?(0|[1-9]\d*)\s+-?(0|[1-9]\d*)$/g.test(search)) {
        if(_.size(ss) === 2 && ss[0] === '0') { // arr[0:n] ➞ arr[:n]
          ss[0] = ''
        }
        // language=HTML
        f.info(`
          ls[-∞:∞] ${f.tLong({"zh-CN": "范围可越界", "en": "Range may extend beyond bounds", "zh-TW": "範圍可超出邊界", "ja": "範囲は境界を超えてもよい", "es": "El rango puede superar los límites", "de": "Bereich darf Grenzen überschreiten", "fr": "La plage peut dépasser les limites", ko: "범위를 벗어날 수 있습니다"})}
        `)
        return `[${_.join(ss, ':')}]`
      }
      return `${isDataFrame ? '.loc' : ''}[[${_.join(indexes, ', ')}]]`
    }
    
    
  }
  
  // x,1
  let n = _.trim(search)
  if(/^(\-)?\d+$/g.test(n)) {
    key = n
    if(isDataFrame) {
      return `.loc[${key}]`
    }
    return `[${key}]`
  }
  
  if(hasOne) {
    key = _.chain(search).split(/\s+/g).map((v, k) => `'${v}'`).join(', ').value()
    key = `[${key}]`
    return key
  }
  
}









