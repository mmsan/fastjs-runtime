# fastjs-runtime

中文 | [English](README.en.md)

[FastGoTo 官网](https://fastgoto.com) · [安装与快速上手](https://github.com/mmsan/fastjs/blob/main/docs/foundation/setup.md)

`fastjs-runtime` 是 FastGoTo 的 Node.js 脚本运行库，也是 [fastjs 模板](https://github.com/mmsan/fastjs) 使用的 npm 依赖，提供窗口控制、键鼠操作和 OCR 等 API。FastGoTo 启动配置好的脚本项目，由项目自动加载运行库。

## 提供哪些能力

- 初始化、WebSocket、gRPC 和消息通信
- 动态加载、文件监听和热更新
- 组装全局工具对象 `f`，提供输入自动化、文件、数据、界面和宿主交互等 API
- 提供可复用的命令、热键、快捷输入等公共功能

### 生命周期与自动清理

受管脚本可以直接调用全局 `setInterval` / `setTimeout`。脚本源码热更新、删除或配置失效时，运行时会自动清理该脚本旧版本的定时器，并阻止旧异步上下文重新注册定时器。其他脚本的定时器和不归属任何脚本的后台定时器均不受影响。若配置未变，Host 重连会保留原有生命周期。

运行时也会自动移除受管脚本的 `f.subscribe` / `subscribeToFast`、`whenShow`、窗口变化和退出订阅，并清理旧版本的 `once` / `debounce` / `throttle` 缓存。脚本版本失效时，`f.sleep` 会以 `FAST_SCRIPT_NOT_AUTHORIZED` 拒绝，使等待中的循环退出。自行用定时器构造的 Promise 不会自动完成，已启动的其他异步操作也无法强制中止。

公共入口加载的普通功能模块会保留实际旧模块的 `destroy` / `dispose`，在新版本加载前等待清理完成；清理失败或超过 5 秒会报错并阻止替换。启动脚本继续使用原有 controller 生命周期。原生事件监听、连接和其他外部资源仍须显式清理；显式导入 `node:timers` / `node:timers/promises`、`promisify(setTimeout)` 和第三方自行保存的原生定时器不在自动托管范围内。此机制需要新 runtime 启动后生效，无法追溯接管启动前的旧资源。

## 与 fastjs 的关系

[fastjs](https://github.com/mmsan/fastjs) 是创建自己脚本库的应用模板，负责应用入口、个人脚本、配置、依赖和 `f` 扩展。本仓库负责共享工具、通用功能和运行基础设施。

```text
FastGoTo Windows 宿主
→ 配置的应用入口 fast.js
→ fastjs-runtime/fast.js
→ 共享运行时和应用脚本
```

模板默认通过 `npm install` 安装 npm 上的 `fastjs-runtime@latest`。如果要联调同级目录中的运行库源码，可在本地将模板的依赖改为 `file:../fastjs-runtime`，再运行 `npm install`。完整安装、宿主配置和启动排查统一见 [fastjs 安装和启动文档](https://github.com/mmsan/fastjs/blob/main/docs/foundation/setup.md)。

## 写脚本与查 API

脚本编写文档统一维护在 [fastjs/docs](https://github.com/mmsan/fastjs/tree/main/docs)，按任务查看：

- [运行时基础](https://github.com/mmsan/fastjs/blob/main/docs/foundation/runtime.md)：宿主、应用、共享运行时、导入与执行上下文
- [脚本编写](https://github.com/mmsan/fastjs/blob/main/docs/authoring/README.md)：命令、快捷输入、处理与触发器
- [API 索引](https://github.com/mmsan/fastjs/blob/main/docs/reference/catalog.md)：查找 `f` 方法和对应模块
- [脚本配置](https://github.com/mmsan/fastjs/blob/main/docs/authoring/configuration.md)：配置声明、启用状态和稳定 ID
- [数据与文件](https://github.com/mmsan/fastjs/blob/main/docs/reference/data-files.md)：脚本独立存储、每日/每周数据与保存处理

### 普通输出与错误诊断

- `f.log(msg, isShow, tag, isFromSelf)` 和 `f.info(msg, isShow, tag, isFromSelf)` 默认延迟显示，输出类型为 `info`。两者使用相同的标签和格式化规则，`f.log` 还会为已有身份的脚本逐条写入 Host INFO 日志。`__temp` 只保留在内存中。
- `f.error(msg, isShow = true, tag)` 保留独立的错误诊断处理：异常堆栈、已有脚本来源 ID 和诊断合批，输出类型仍为 `log`。默认请求显示，但空闲等显示策略仍可抑制显示。
- 普通 `f.log` / `f.info` 不附加诊断的 `scriptId` / `sourceId`。旧代码中的 `f.log` 调用现在也按普通输出处理；需要保留错误诊断格式和来源的调用，应明确使用 `f.error`。

## 添加共享功能

- 通用工具放在 `utils/`，由 `utils/f.js` 汇总到 `f`。
- 可复用功能放入对应目录，例如 `cmd/`、`hotkey/`、`input/` 或 `api/`。
- 个人脚本、个人配置和应用依赖放在自己的应用库；共享源码不包含个人值。
- 启动、监听和通信基础设施只在本仓库维护，应用直接复用。
- 应用通过 `fastjs-runtime/...` 导入共享模块；runtime 不依赖具体应用。

编辑或重命名已有功能时保留其 ID。ID 的声明和生成时机见[脚本配置文档](https://github.com/mmsan/fastjs/blob/main/docs/authoring/configuration.md)。
