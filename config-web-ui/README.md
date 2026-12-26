# Configuration UI source

This directory contains the source for `../config-web-dist`. Use a Node.js version compatible with the pinned Vite/Vitest versions, then install dependencies with `npm ci`.

- `npm test -- --maxWorkers=2` runs the synthetic frontend tests; it does not operate a running application.
- `npm run build` creates the production HTTP-client bundle in `dist`.
- `npm run build:synthetic` creates a separate demo bundle in `dist-synthetic`. Never deploy that directory as the local production UI.

Publish only production `dist` contents to `../config-web-dist`, preserving its third-party notices. Build output, node_modules and local test reports are ignored.


Configuration declarations and UI examples use `bool` and `password`. `bool`/`list<bool>` normalize to the existing `boolean`/`list<boolean>` evidence; the older boolean spelling remains accepted. `password` is the only sensitive configuration type and covers passwords, tokens and other sensitive text through the existing vault. `secret`, `token` and `map<T>` types are rejected. Use `yaml` for mapping/nested objects. `list<T>` keeps its existing whole-YAML storage, list controls for matching scalar arrays, and YAML fallback for complex values; it does not impose element/business validation. These type changes perform no user-data migration.

The page uses the existing Runtime Koa listener and source ESM controller, with no separate Node process or frontend development server. Runtime feature watchers and per-file configuration reload are independent of Vite/HMR. The main script search occupies a 52px row (32px input, 10px above and below); child-alias search is separate. Operation feedback stays in the fixed right toolbar, to the left of Backup and Save. The toolbar is at least 52px high; long notices wrap in a bounded scroll area, and narrow windows stack feedback above the actions. Keep initial search focus, save/reconnect focus behavior and independent pane scrolling. The package button reuses the outline of Host `IconFont.exportIcon` from `fast/Resources/iconfont.ttf` at 16px with the existing text color.

Generic Script configuration opens reuse the existing `f.fast.currentWindow.filePath` / `f.fast.windows[hwnd]` records. The native command carries its pre-popup source window before the compatibility launcher is shown; a null source prevents an ordinary-app command from reusing an older editor record. `f.editorBridge.getCurrentConfigurationFile` checks the existing live bridge owner and cached editor state without another file/content request. The controller captures this hint before waiting for runtime readiness, then resolves an exact physical path against the loaded functional inventory; scripts with no declared fields remain eligible for enable/alias management. Explicit script/file/field locators keep priority. Missing, stale, disconnected, auxiliary and outside-root hints open the ordinary list, and opening a no-ID file remains read-only. The bootstrap selects its Host target on initial mount; subsequent URL navigation retargets the mounted page with the existing unsaved-draft guard.

The startup entry imports the configuration controller and editor facade as ESM once. Reconnecting Host or rebuilding the frontend does not replace those running modules. Source changes to this entry route require a coordinated Runtime process reload and matching Host build; verification builds alone do not update the running application.

Configuration declaration, type, required/reset and reload rules live in the [authoring guide](https://github.com/mmsan/fastjs/blob/main/docs/authoring/configuration.md); public API and current backup behavior are in the [configuration reference](https://github.com/mmsan/fastjs/blob/main/docs/reference/script-configuration.md). Selected-file recovery first tries the existing protected backup key. A matching key must authenticate the complete header and ciphertext; unavailable or mismatched keys use the native historical-password dialog. Matching-key authentication failure rejects the file. Previewing never enrolls keys or changes custody. The selected file stays leased through password retries and the existing preview/restore lifecycle. Host tools/check-configuration-backup-local-recovery.ps1 verifies this flow with synthetic custody and actual source crypto/file leases.

The separate cross-language integration delivery also verified the mounted page with the actual Node controller/HTTP and C# session modules. Its local snapshot harness is not a portable frontend unit test and is not included here. It did not start a production Host or read its settings. Unit/module tests are not a live named-pipe handshake acceptance claim.

The enabled marker reflects verified server state. Unsaved toggle state is shown separately. Session continuation preserves drafts and never replays writes. A content hash is used only for cache correctness, not script approval.

## Inventory

`items.html` is a separate entry in the same Vue and Element Plus build. Open it from FastGoTo so the page receives an inventory-only desktop session. The Host owns inventory, hardware operations, pinyin keys and stock movements. The browser keeps unsubmitted edits in memory and never retries a write. Review stale or uncertain stock changes against the refreshed history.

The desktop's Phone access dialog can enable a short-lived LAN connection. The QR code contains only the address. Enter the one-time code separately on the phone. HTTPS requires an eligible existing TLS endpoint. HTTP requires explicit confirmation and carries unencrypted traffic. Closing the Host inventory window or choosing Stop sharing ends phone access. Mobile clients cannot pair devices, create boxes or delete records.

The Host renderer and icon picker share Element Plus identifiers. When updating the pinned icon package, run `node scripts/export-item-icons.mjs <output.json>` and review the resulting path data before updating the Host resource. Custom images are rasterized to bounded PNGs before upload.
