# fastjs-runtime

[中文](README.md) | English

[FastGoTo website](https://fastgoto.com) · [Installation and quick start](https://github.com/mmsan/fastjs/blob/main/docs/foundation/setup.en.md)

`fastjs-runtime` is the Node.js script library for FastGoTo and an npm dependency of the [fastjs template](https://github.com/mmsan/fastjs/blob/main/README.en.md). Its APIs include window control, keyboard and mouse input, and OCR. FastGoTo starts the configured script project, which loads the library automatically.

## What it provides

- Initialization, WebSocket, gRPC and message communication
- Dynamic loading, file watching and hot reload
- The global `f` utility object, with APIs for input automation, files, data, UI and host interaction
- Reusable commands, hotkeys and quick-input features

### Lifecycle and automatic cleanup

Scripts may continue to call the global `setInterval` / `setTimeout` within managed execution contexts. Source reload, removal, or configuration invalidation clears the script's previous timers and prevents stale asynchronous contexts from registering new timers. Other scripts and timers without script ownership remain unaffected. Host reconnection with unchanged configuration preserves the existing lifecycle.

Managed `f.subscribe` / `subscribeToFast`, `whenShow`, window-change, and exit subscriptions are removed automatically. `once` / `debounce` / `throttle` caches are cleared with the old generation. `f.sleep` rejects with `FAST_SCRIPT_NOT_AUTHORIZED` when its generation expires so waiting loops can unwind. Custom Promises around cancelled timers are not settled automatically. Other running asynchronous operations cannot be forcibly interrupted.

Ordinary functional modules loaded by public entrypoints retain their actual old namespace's `destroy` / `dispose`; replacement waits for cleanup. Cleanup errors or a 5-second timeout are reported and block replacement. Startup scripts retain their existing controller lifecycle. Native event listeners, connections and other external resources still need explicit cleanup. Explicit `node:timers` / `node:timers/promises` imports, `promisify(setTimeout)` and third-party cached native timer functions remain outside automatic management. The mechanism takes effect when the new runtime starts and cannot retroactively adopt older resources.

## Relationship to fastjs

[fastjs](https://github.com/mmsan/fastjs/blob/main/README.en.md) is the template for your own script library. It owns the application entry point, personal scripts, configuration, dependencies and `f` extensions. This repository owns shared utilities, reusable features and runtime infrastructure.

```text
FastGoTo Windows host
→ configured application entry fast.js
→ fastjs-runtime/fast.js
→ shared runtime and application scripts
```

By default, `npm install` in the template installs `fastjs-runtime@latest` from npm. To develop against a sibling runtime checkout, set the dependency to `file:../fastjs-runtime` in your local template project and rerun `npm install`. For complete installation, host configuration and startup troubleshooting, follow the [fastjs setup guide](https://github.com/mmsan/fastjs/blob/main/docs/foundation/setup.en.md).

## Write scripts and find APIs

Script authoring documentation is maintained in [fastjs/docs](https://github.com/mmsan/fastjs/blob/main/docs/README.en.md). Choose the topic you need:

- [Runtime fundamentals](https://github.com/mmsan/fastjs/blob/main/docs/foundation/runtime.md): host, application, shared runtime, imports and execution context
- [Script authoring](https://github.com/mmsan/fastjs/blob/main/docs/authoring/README.md): commands, quick input, processing and triggers
- [API catalog](https://github.com/mmsan/fastjs/blob/main/docs/reference/catalog.md): `f` methods and their owning modules
- [Script configuration](https://github.com/mmsan/fastjs/blob/main/docs/authoring/configuration.md): configuration declarations, enablement and stable IDs
- [Data and files](https://github.com/mmsan/fastjs/blob/main/docs/reference/data-files.md): script-owned storage, daily/weekly data and save handling

### Informational output and error diagnostics

- `f.log(msg, isShow, tag, isFromSelf)` and `f.info(msg, isShow, tag, isFromSelf)` default to deferred display and emit `type: 'info'`. They share tag and formatting rules. For scripts with an existing identity, `f.log` also sends each call separately for Host INFO persistence. `__temp` stays in memory.
- `f.error(msg, isShow = true, tag)` retains the independent diagnostic pipeline: Error stacks, existing script/source IDs and diagnostic batching. Its wire type remains `log`. It requests display by default, subject to idle and other display suppression policies.
- Ordinary `f.log`/`f.info` output does not attach diagnostic `scriptId`/`sourceId`. Existing `f.log` callers now use informational semantics; use `f.error` explicitly where diagnostic formatting and attribution are required.

## Add shared features

- Put general utilities in `utils/` and expose them through `utils/f.js` on `f`.
- Put reusable features in their corresponding directories, such as `cmd/`, `hotkey/`, `input/` or `api/`.
- Keep personal scripts, configuration and application dependencies in your own application library. Do not include personal values in shared source.
- Maintain startup, watching and communication infrastructure here; applications reuse it.
- Applications import shared modules through `fastjs-runtime/...`; the runtime does not depend on a particular application.

Preserve an existing feature's ID when editing or renaming it. See [script configuration](https://github.com/mmsan/fastjs/blob/main/docs/authoring/configuration.md) for ID declarations and when IDs are generated.
