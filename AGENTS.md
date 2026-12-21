# Fast Bridge Family - Agent Guide

## Summary

- a user application checkout = "私有库" = the owner's personal application.
- `../fastjs` = the reusable application starter, formerly `fastjs-template`.
- `../fastjs-runtime` = "公有库" = Fast JS runtime, the shared runtime.
- In NodeJS tasks, "公有库/私有库" refer only to the runtime and the user application. "开源端/闭源端" refer to the separate C# repositories `<host-repository>`/`<core-repository>`; do not map these terms across stacks.
- Both `fastjs` and a user application depend on `fastjs-runtime`; the runtime must not depend on either application. The open C# host at `<host-repository>` starts only the configured application entry and connects the editor plugins.

## Application and runtime project relationship

- Runtime owns initialization, gRPC/WebSocket communication, the message bus, dynamic loading, watching, hot reload, and the base `f` facade.
- The private app owns user functionality, application configuration, application dependencies, its entry file, and named `f` extensions.
- Shared loading keeps each file's physical path and loads corresponding directories from both roots. Do not add same-name overrides, fallback lookup, or a redundant `my/` directory.
- Reusable generic code belongs in runtime; application-specific code belongs in the private app. Runtime must not depend on private modules. Do not copy shared listeners, loaders, watchers, or hot-reload infrastructure into the app.
- Each app uses `fastjs-runtime/...` for shared imports and keeps its third-party dependencies in its own project directory. Local development uses `file:../fastjs-runtime` from an application sitting next to the runtime.
- In editable local mode runtime watches both roots; with a packaged runtime it watches only the app root. Watch definitions from both roots are loaded.
- Shared `utils/f.js` builds `f` first. Private `utils/f.js` may add unused names; conflicts are reported and must not replace shared members.

## Script authoring entrypoints

- For Codex/agent-authored FastGoTo scripts, start at the existing [authoring index](../fastjs/docs/README.md); do not create a parallel guide.
- Read [configuration](../fastjs/docs/authoring/configuration.md) for annotations, enablement and ID timing, [data and files](../fastjs/docs/reference/data-files.md) for automatic script-owned storage, and [execution attribution](../fastjs/docs/foundation/runtime.md#execution-attribution) for helpers/callbacks.
- The [source coverage notes](../fastjs/docs/reference/sources.md#current-identity-storage-and-logging-source) identify the inspected local implementation and installation limits. Current source does not prove that the running Host/Core has been deployed or restarted.
- For environment-aware scripts, follow [current-state fields and lifetimes](../fastjs/docs/reference/core-ui.md#current-state-is-observational) and [mutable context](../fastjs/docs/foundation/runtime.md#context-is-mutable). Treat `f.fast` as live runtime-owned observations, not an invocation snapshot: startup can rebuild state or restore prior window data, and window updates or clipboard replacement/expiry can leave fields absent or stale. Capture only needed values and revalidate targets before effects. `f.fast.currentUrl` is a short-lived Host-confirmed cache, not a fresh browser query or writable navigation API; see [URL cache](../fastjs/docs/reference/core-ui.md#browser-url-cache). Do not author writes to internal query/cache/generation state.

## Working rules

- Write code comments in English by default.
- For C# ↔ NodeJS startup, gRPC, the message bus, `f.emit`, or plugin handoff, read the runtime communication documentation and the matching host repository's communication documentation; obtain their local locations from the checkout owner.
- For editor-bridge changes, also read the affected plugin repository's `AGENTS.md` and editor-bridge documentation. Resolve its location from the current checkout; do not assume a fixed workspace root. Skip these notes for ordinary NodeJS module work.
- Preserve public IDs, handshakes, package names, versions, `f.emit` method names, JSON fields, and response fields unless migration is explicit.
- Resource-manager probes must use the current-window bridge and include `target.instanceId`; do not identify a target by project name alone.
- Diagnostics use `f.show([...], true)` and must not expose source text, selections, tokens, passwords, or bearer credentials.
- Shared behavior changes require checking equivalent plugin implementations, affected Fast adapters, and protocol docs, followed by verification for all three plugins.
- `cmd/` 和 `input/` 目录中的命令必须保留 `main` 内固定的 `switch(child) { case ... default: ... }` 结构，主应用扫描依赖该格式；不能改成 `if` 或任意调整结构。

## JS file headers

- When adding imports or other code to a JS file, preserve the entire leading block of blank lines and comments. Insert new code only after that block, never before the first header comment or between header comments. This includes command metadata such as `// >>` and `// @tip`.

## Verification

Run checks from the affected project root. For core runtime changes, check at least:

```powershell
node --check utils/socket-browser.js
node --check utils/socket-idea.js
node --check utils/socket-visual-studio.js
node --check utils/socket-vscode.js
node --check utils/f.js
```

For plugin artifacts, resolve each placeholder to the explicitly selected checkout and use its documented wrapper:

- IDEA: `<idea-repository>/build-plugin.cmd -Verify`
- Visual Studio: `<visual-studio-repository>/build-plugin.cmd`
- VS Code: `<vscode-repository>/publish-local-plugin.cmd -NoVersionBump -SkipInstall`

## Coordinated release

Only run this when explicitly requested. Read the current versions, increment the patch once, write the same version to all maintained version files including `bridge-version.json`, back up those files, and publish in IDEA → Visual Studio → VS Code order with `-NoVersionBump`. Verify all artifacts and feeds; on failure restore every backup and leave no partial release. IDEA publishing uses the standalone JDK 17 and isolated `.intellijPlatform-release` directory; prefer the bundled Gradle distribution when available.

## Publish fastjs-runtime to npm

Publish only when explicitly requested for a specific version. Review and commit the intended runtime changes on `main` in `D:/v/fastjs-runtime`. GitHub CLI needs a one-time sign-in with write access to `mmsan/fastjs-runtime` (`gh auth login --hostname github.com`). Run from the runtime root and substitute the requested version.

```powershell
.\publish-npm.ps1 1.0.2 -Preview  # Build and check the archive
.\publish-npm.ps1 1.0.2           # Publish the approved version to npm
```

The command pushes the selected commit and prints the GitHub Actions run URL. The workflow verifies the commit SHA and uses npm Trusted Publishing for the `fastjs-runtime` package. Wait for a successful run, then confirm the exact version and `latest` on the official npm registry. If dispatch or publication is uncertain, check the existing run and registry before retrying. The [npm release guide](D:/Obsidian/knowledge/projects/fastjs-runtime/npm-release.md) covers archive verification and manual recovery.

## Script configuration and feature identity

- For startup/reconnect/admission changes, distinguish authenticated transport, current protected configuration, completed package-data recovery and actual execution. Reject stale, disabled or incomplete registrations before asynchronous recovery; capture the original grant snapshot and invocation epoch, then recheck both after every admission await. Never let an old callback borrow replacement-session authority or wait recursively for the refresh that is awaiting that callback.
- Complete shared data recovery after publishing the fresh grant inventory but before notifying startup/watch/socket lifecycle handlers, then recheck the refresh authority epoch. Their synchronous data-ready checks otherwise can silently skip enabled features with no later startup notification. Keep recovery independent of the refresh that awaits it; a quiet error log is not evidence that initialization ran.
- Treat explicit generation/session revocation as expected stale work (`HOST_SESSION_EXPIRED` at configuration boundaries, `FAST_SCRIPT_NOT_AUTHORIZED` at functional admission), while preserving denial. Malformed replies, invalid recovery receipts, unsupported operations, protected-state failures and current-session transport failures must remain visible; do not silence every recovery error, invent an empty inventory, bypass a gate or blindly retry writes. Test both resolved and rejected old RPCs, invalidation during awaits, and genuine failures with synthetic inputs; syntax checks do not prove live Host reconnection.

- Functional script `// @id` source annotations use the fixed-width 22-character Base62 short format, not a hyphenated UUID or 32-character hex string. The underlying persistent identity remains a UUID; that internal storage format is not the format to write in new scripts. Preserve the original command header as the first scanner item; insert ID below that header, never above it. Do not change existing identities when renaming or editing a feature; legacy UUID source forms remain compatible.
- New script `// @id` values must use exactly 22 case-sensitive Base62 characters (no hyphens), encoding a complete UUID v4 with alphabet `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz` and left-zero padding. Use `newFeatureId()` from `utils/feature-id.js`; use `base62FeatureId(existingUuid)` only to change an existing UUID's representation without changing its identity. Do not truncate UUIDs or merely remove hyphens. Package `fastgoto.libraryId` remains a D-form UUID.
- Discovery/open/browse/cancel must never assign a missing ID. Configuration may use an in-memory file view for a missing-ID functional script; its reference must never become a database, credential or backup key. Logging alone also must not assign an ID; authors need not hand-write IDs for every new script. The first managed storage access (including a read or period-object getter), a semantically changed configuration Save, or confirmed package export may request a 22-character Base62 ID insertion. Managed storage must await protected write confirmation and runtime identity reconciliation; unknown identity or an unavailable writer fails without temporary/shared storage. Preserve BOM, UTF-8 bytes, newline style, header and ACL; reject changed source/object, read-only, invalid or duplicate IDs. Reuse a verified written ID after a later save/export failure. The Windows writer uses a bounded NTFS transaction on the verified original object, with writes and deletes denied to other handles; keep its file ID and ACL. Unsupported transactional filesystems/APIs fail without an unprotected fallback. File insertion and settings storage are separate commits: retain the verified ID after a storage failure, refresh the protected Host snapshot, and retry with revision checks. Never weaken the lease to make a test pass.
- A generic configuration open reuses `f.fast.currentWindow.filePath` or the command source's existing `f.fast.windows[hwnd]` record through `f.editorBridge.getCurrentConfigurationFile(sourceWindow)`. The Host captures its pre-popup editor window; an explicit null source forbids reuse of a delayed previous-editor record. Verify the same live instance/socket/window and its current cached editor state without a new editor request or content read. Capture the hint before runtime-readiness waits, bound an asynchronous hint to 1.3 seconds, and give explicit script/file/field targets priority. Select only an exact normalized physical file in the loaded functional inventory, including features with no configuration fields; unavailable, stale, outside-root, linked and auxiliary files show the ordinary list. Never evaluate a script or assign an ID just to locate its form.
- Read `utils/feature-metadata.js`, `utils/feature-runtime.js`, and the indexed [authoring guide](https://github.com/mmsan/fastjs/blob/main/docs/authoring/configuration.md) before adding configurable features.
- Use declaration-local `@config`, `@label`, and optional `@desc` comments. Keep reusable logic here; personal values belong in the host's feature configuration table or scoped credential vault, not shared defaults.
- Declare `// @config field type` beside one matching simple `const`, `let`, or `var` binding; the field name is mandatory. Read the variable normally: the loader substitutes a saved override in memory and otherwise evaluates its original initializer. Do not add a second manual settings API or rewrite source to persist values.
- Override presence is explicit: `0`, `false`, and an ordinary empty string remain saved values; reset removes only that field's override after Save. `yaml` also accepts `null`, arrays, and plain nested objects. Scalar `null` is invalid. Mark required fields with `// @configRequired field`; missing/blank/null required values block execution, while `0`, `false`, `[]`, and `{}` count as present. Computed defaults are never evaluated by discovery.
- Supported types are `string`/`text`, `number`, `bool`, `dir`, `file`, `date`, `time`, `datetime`, `password`, `yaml`, and non-sensitive `list<T>`. Recommend `bool`; existing `boolean` declarations remain compatible and internal transport/storage stays `boolean`. Use `password` for passwords, tokens and other sensitive text; `secret`/`token` and `map<T>` configuration types are no longer accepted. Use `yaml` for mapping/nested objects. `list<T>` retains list controls and normalizes to `yaml`, without element/business schemas. There is no enum/select/options annotation. Use the [current local authoring guide](../fastjs/docs/authoring/configuration.md) for formats, required values, reset, and reload details.
- Preserve feature and library UUIDs when editing, renaming or moving. A field rename creates a new settings key. The existing protected identity reconciliation supports same-ID moves within or between registered libraries after a complete unique inventory scan proves the former physical file is absent; legacy bindings without a protected observation must first be observed at their stored location. Use that path and existing copy-identity handling instead of generating replacement IDs or directly editing protected records. New valid scripts use the existing default-enabled rule, including registered missing-ID files; an explicit disable remains effective. Ordinary scripts require no individual trust/hash approval or author-created signing keys. Host service admission/licensing remains separate.
- Static discovery must never import/evaluate functional scripts. Execution uses the host-validated ID, library identity, relative path and explicit enable/disable state. Source-content hashes are not authorization criteria.
- Script-facing `f.db` automatically uses the execution identity at each Promise-returning call; ordinary helpers inherit the caller, and a managed A → B entry restores A after B completes. Do not import the global infrastructure `utils/db.js` as a script API or manually prefix IDs. Old `store_*` data is not automatically migrated.
- `f.dataToday`/`f.dataWeek` return automatic objects for local calendar dates/Monday weeks; retained references keep their original owner/bucket. Nested/array changes autosave. Await `flushData`/`retryDataSave` and inspect `dataSaveState` for ordinary save failures; `atomicDataUpdate` must change only its synchronous draft and its awaited rejection must be caught, since updater/transaction failures need not set `state.error`.
- `f.log(msg, isShow, tag, isFromSelf)` preserves informational formatting and deferred display, but sends each call separately with the current existing script identity and `scriptLog: true` for Host INFO persistence. The Host persists messages even without a script ID and prefixes only verified identities; logging never assigns an ID. `f.info` remains ordinary batched UI output. `__temp` remains memory-only for both APIs. Keep `f.error(msg, isShow = true, tag)` on its independent diagnostic error pipeline with Error stacks and source attribution. Runtime-managed callbacks retain attribution; arbitrary third-party callbacks may not. Attribution does not extend execution admission.
- Per-file configuration changes use the existing hot-reload paths. Persistent startup listeners must return a disposable controller or export `destroy`/`dispose`; unmanaged callbacks require an explicit restart warning, never a silent restart.
- `scripts/feature-manifest.js` is explicit release tooling. Unsigned inventories grant no trust. Never generate production signing keys or copy credentials into the repository.
- No new test files/cases/infrastructure unless explicitly requested. Use existing safe checks and focused temporary verification; the default test command may include real service integrations.
- These runtime contracts require the matching open-host/Core protocol integration and Windows validation. A successful `node --check` is not a host/runtime acceptance result.

## Local content encryption compatibility

- Active password derivation runs in open Host `LocalContentEncryption.DeriveKey`; it must not call Core. Native derivation remains only for older Host compatibility. Preserve the existing protected credential-vault storage independently of this computation.
- Treat persisted ciphertext and derived credentials as a permanent recovery contract. Before changing password normalization/encoding, KDF algorithm, salt, iterations, key length, credential representation, cipher, IV/tag rules, AAD, version bytes, envelope layout or Base64 encoding, explain the effect on existing ciphertext to the user and obtain explicit confirmation for the concrete compatibility/migration plan. A general refactor or optimization request is not approval for a compatibility break.
- Never silently change an existing format's rules or remove an existing derivation/decryption/migration path. Preserve old-format recovery; introduce a new format when parameters change and verify old ciphertext remains decryptable. Even increasing PBKDF2 iterations changes the derived key. If preservation is impossible, stop and explain the blocker before editing.
- Current format-1 rules are documented in the Host checkout's `docs/local-content-encryption.md`. Coordinate Host LocalContentEncryption.cs, native FastLocalEncryptionDerive and runtime utils/password-cipher.js. A fixed derived key must never imply a fixed GCM IV. Never reset authorization/usage, delete ciphertext/old keys or overwrite source data as a compatibility workaround.

## Function-key mapping

- Use F24/F23/F22/F21/F20/F19 for the former F13/F14/F15/F16/F17/F18 roles; mouse search is F18 and mouse mode is F17. Right Alt uses F23, emits F21 on a single click and F11 on a double click. Ctrl+F23 retains Host-only restart.
- The [keyboard migration and compatibility guide](../fastjs/docs/reference/key-script.md#fastgoto-application-mapping) records the stable internal names, system-map boundary and coordinated activation requirements. In particular, `f.isRunningF13`, `EnableShiftF13Shortcuts` and `OpenByAltF13` remain compatibility identifiers for new F24 behavior.
- Hotkey filename changes keep each script ID and require simultaneous import/reference updates. Prepare outside watched roots; do not expose partial renames to an active watcher or claim a cross-project atomic edit.

## Static command name internationalization

For static `cmd/` and `input/` titles backed by adjacent resources, the first whitespace-delimited word is the default translation ID. Omit redundant `// @i18n ID` comments when they equal that default. Use an explicit ID when distinct titles would otherwise collide or need a different stable resource key; put it in the `///` parent header or `case` label’s own initial metadata block, before its first actual logic. It may be interleaved with `// >>`, `// >>>`, other comments, and blank lines. It is command translation metadata, distinct from feature `@id`; it does not inherit across cases, executable bodies, or a subsequent `///` header. Use a stable, distinct ID for each distinct title (exact whitespace-sensitive selector variants may have different IDs; do not trim their identities or force them to share one). An ID is one non-whitespace token except `__proto__`, `prototype`, and `constructor`; prefer English lowerCamelCase for new IDs and preserve existing IDs. For example:

```js
/// title
// @i18n parentId
switch (child) {
  case '耗时':
    // @i18n elapsedTime
```

Use adjacent `cmd.ID` for the pure localized title and the same ID for `@tip`, `@tips`, and `@desc`. Resolve all eight locales with default-locale source fallback. Never prepend metadata IDs to titles, children, or search. Preserve real English API words, aliases, numbered grammar, priority symbols, and exact source execution selectors. First-token lookup applies to unannotated public, external and private scripts; C# Tool lookup retains its first-token rule.

Command-title translations do not translate generated editor content. Localize human-readable labels, emitted comments, and descriptive placeholders before inserting code, using the ordinary inline/YAML text rules. Preserve target-language quoting, template markers, identifiers, APIs, units, data keys, and source selectors; verify generated output in all eight locales rather than checking only the generator's JavaScript syntax.

Before changing a source header or case title, audit exact child comparisons/callers and f.funName/f.getFunName dependencies. Preserve generated API behavior and direct callers.
Static command title metadata must remain readable by Host scanning, including when there are fewer than five phrases. Do not replace case selectors or headers with f.tLong. Ordinary display text still follows the existing fewer-than-five inline rule.

Command names are distinct from numbered invocation syntax. Existing Host execution uses source ExecutionKeys; translating an option word while retaining its number does not make that translated option executable. Keep source numbered terms unchanged unless a separately verified source-slot alias and value-normalization migration is approved. Adapt existing raw-query-dependent semantics only locally, preserving old behavior and arguments; never rewrite the whole query to a source title.

Before completion, verify old/new selectors, generated API names, option/alias/template invariants, all eight locale resolutions, no missing or ambiguous resource keys, and the real Windows Host search/trigger paths. Cloud mocks and node --check do not prove live Host acceptance.
