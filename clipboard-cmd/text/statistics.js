// 统计
// @id 4CzhwNptKCXwnNoJhQpEwy

import m from 'simple-statistics';

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (/[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))/g.test(text)) return


  if (!/^[-\d.\s\n,;\[\]]+$/.test(text)) return

  let ms = text.match(/(\-)?\d+(\.\d{1,})?/g)
  if (!ms) return

  ms = ms.map((e) => {
    return parseFloat(e)
  })

  if (ms.length < 3) return

  let sum = m.sum(ms)

  let sortUp = ms.sort((a, b) => {
    return a - b
  })


  setTimeout(async () => {
    const sorted = await f.copyUi(sortUp.join(', '))
    let re = f.tLong({
      en: `
        Count: ${ms.length}
        Total: ${sum}
        Average: ${sum / ms.length}
        Minimum: ${m.min(ms)}
        Median: ${m.medianSorted(ms)}
        Maximum: ${m.max(ms)}
        Skewness: ${m.sampleSkewness(ms)}
        Sample standard deviation: ${m.sampleStandardDeviation(ms)}
        Median absolute deviation: ${m.medianAbsoluteDeviation(ms)}
        Sorted: ${sorted}
      `,
      'zh-CN': `
        数量: ${ms.length}
        合计: ${sum}
        平均值: ${sum / ms.length}
        最小值: ${m.min(ms)}
        中间值: ${m.medianSorted(ms)}
        最大值: ${m.max(ms)}
        偏差: ${m.sampleSkewness(ms)}
        样本标准差: ${m.sampleStandardDeviation(ms)}
        中位偏差: ${m.medianAbsoluteDeviation(ms)}
        排序: ${sorted}
      `,
      'zh-TW': `
        數量: ${ms.length}
        合計: ${sum}
        平均值: ${sum / ms.length}
        最小值: ${m.min(ms)}
        中位數: ${m.medianSorted(ms)}
        最大值: ${m.max(ms)}
        偏度: ${m.sampleSkewness(ms)}
        樣本標準差: ${m.sampleStandardDeviation(ms)}
        中位數絕對偏差: ${m.medianAbsoluteDeviation(ms)}
        排序: ${sorted}
      `,
      es: `
        Cantidad: ${ms.length}
        Total: ${sum}
        Media: ${sum / ms.length}
        Mínimo: ${m.min(ms)}
        Mediana: ${m.medianSorted(ms)}
        Máximo: ${m.max(ms)}
        Asimetría: ${m.sampleSkewness(ms)}
        Desviación estándar de la muestra: ${m.sampleStandardDeviation(ms)}
        Desviación absoluta mediana: ${m.medianAbsoluteDeviation(ms)}
        Ordenados: ${sorted}
      `,
      ja: `
        個数: ${ms.length}
        合計: ${sum}
        平均: ${sum / ms.length}
        最小値: ${m.min(ms)}
        中央値: ${m.medianSorted(ms)}
        最大値: ${m.max(ms)}
        歪度: ${m.sampleSkewness(ms)}
        標本標準偏差: ${m.sampleStandardDeviation(ms)}
        中央値絶対偏差: ${m.medianAbsoluteDeviation(ms)}
        並べ替え: ${sorted}
      `,
      de: `
        Anzahl: ${ms.length}
        Gesamt: ${sum}
        Mittelwert: ${sum / ms.length}
        Minimum: ${m.min(ms)}
        Median: ${m.medianSorted(ms)}
        Maximum: ${m.max(ms)}
        Schiefe: ${m.sampleSkewness(ms)}
        Standardabweichung der Stichprobe: ${m.sampleStandardDeviation(ms)}
        Median der absoluten Abweichungen: ${m.medianAbsoluteDeviation(ms)}
        Sortiert: ${sorted}
      `,
      fr: `
        Nombre: ${ms.length}
        Total: ${sum}
        Moyenne: ${sum / ms.length}
        Minimum: ${m.min(ms)}
        Médiane: ${m.medianSorted(ms)}
        Maximum: ${m.max(ms)}
        Asymétrie: ${m.sampleSkewness(ms)}
        Écart type de l’échantillon: ${m.sampleStandardDeviation(ms)}
        Écart absolu médian: ${m.medianAbsoluteDeviation(ms)}
        Triés: ${sorted}
      `,
      ko: `
        개수: ${ms.length}
        합계: ${sum}
        평균: ${sum / ms.length}
        최솟값: ${m.min(ms)}
        중앙값: ${m.medianSorted(ms)}
        최댓값: ${m.max(ms)}
        왜도: ${m.sampleSkewness(ms)}
        표본 표준편차: ${m.sampleStandardDeviation(ms)}
        중앙 절대 편차: ${m.medianAbsoluteDeviation(ms)}
        정렬: ${sorted}
      `,
    })
    // language=HTML
    f.info(`
      ${ms.join(' | ')}
      'gray
      ${_.replace(_.trim(re), /\r?\n\s*/g, '\n__indent__')}
      '
    `, false, {tag: 'statistics'})
  }, 0)
};
