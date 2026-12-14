/// 定时器
// @id 3Gco1l10YLyX4Kn3rGs32k

export function main ({argStr,child}) {

  argStr=argStr.trim()

  let {lastExpression,argStrTrim,beginSpaceStr} = f.parseArgs(argStr)

  let t=parseFloat(argStrTrim)

  switch (child) {
    case '间隔执行 定时器':
      // >>> js
      let delay = '[[(100)]]'
      if (/^\d+$/g.test(lastExpression)) {
        delay = parseInt(lastExpression)
      }
      // language=JavaScript
      f.inputCode(`
        let timer = setInterval(() => {
          [[(clearInterval(timer))]]
        }, ${delay})
      `)
      break
    case '停止 定时器':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        clearInterval([[mytime]])
      `)
      break


    case '间隔执行 定时器 ':
      // >>> java
      // language=HTML
      f.inputCode(`
        Timer timer = new Timer();

        // ${f.tLong({"zh-CN": "[执行间隔]: 上一次执行结束到下一次开始间隔一定", "en": "[Execution interval]: The interval from the end of one execution to the start of the next is constant", "zh-TW": "[執行間隔]: 上一次執行結束到下一次開始間隔一定", "ja": "[実行間隔]: 前回の終了から次回の開始までの間隔は一定", "es": "[Intervalo de ejecución]: El intervalo entre el fin de una ejecución y el inicio de la siguiente es constante", "de": "[Ausführungsintervall]: Der Abstand vom Ende einer Ausführung bis zum Beginn der nächsten ist konstant", "fr": "[Intervalle d’exécution]: Le délai entre la fin d’une exécution et le début de la suivante est constant", ko: "[실행 간격]: 한 번의 실행이 끝난 후 다음 실행이 시작될 때까지의 간격이 일정합니다"})}
        timer.schedule(new TimerTask() {
          @Override
          public void run() {
            // ...
          }
        }, 1000, 1000);

        // ${f.tLong({"zh-CN": "1. 上一次执行结束到下一次开始间隔不一定: 0 ~ 指定周期", "en": "1. The interval from the end of one execution to the next start can vary: 0 ~ the specified period", "zh-TW": "1. 上一次執行結束到下一次開始間隔不一定: 0 ~ 指定週期", "ja": "1. 前回の終了から次回の開始までの間隔は一定ではない: 0 ~ 指定周期", "es": "1. El intervalo entre el fin de una ejecución y el siguiente inicio puede variar: 0 ~ el período indicado", "de": "1. Der Abstand vom Ende einer Ausführung bis zum nächsten Beginn kann variieren: 0 ~ die angegebene Periode", "fr": "1. Le délai entre la fin d’une exécution et le début de la suivante peut varier: 0 ~ la période indiquée", ko: "1. 실행 종료부터 다음 실행 시작까지의 간격은 0 ~ 지정한 주기 사이에서 달라질 수 있습니다"})}
        // ${f.tLong({"zh-CN": "2. [执行频率] 假如还有间隔时间, 上次开始运行到下次开始运行时间一定", "en": "2. [Execution frequency] If time remains between executions, the time between their starts is constant", "zh-TW": "2. [執行頻率] 假如還有間隔時間, 上次開始執行到下次開始執行時間一定", "ja": "2. [実行頻度] 実行間に時間が残る場合、開始時刻の間隔は一定", "es": "2. [Frecuencia de ejecución] Si queda tiempo entre ejecuciones, el tiempo entre sus inicios es constante", "de": "2. [Ausführungsfrequenz] Wenn zwischen Ausführungen Zeit bleibt, ist der Abstand ihrer Startzeiten konstant", "fr": "2. [Fréquence d’exécution] Si du temps reste entre les exécutions, le délai entre leurs débuts est constant", ko: "2. [실행 빈도] 실행 사이에 여유 시간이 있으면 실행 시작 시점 간의 간격이 일정합니다"})}
        timer.scheduleAtFixedRate(new TimerTask() {
          @Override
          public void run() {
            // ...
          }
        }, 1000, 1000);
      `)
      break
    default:
      break
  }

}





