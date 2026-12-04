# Opt-in Markdown content sources

`markdown.js` is an inert example outside the functional script directories. Copy
it to an application's `host-init` folder, then set `markdownRoot` through script
configuration. The example scans nothing with the default empty root. If you
create another copy, give it a fresh feature ID and a distinct `sourceId`. Both
opening and editing use the existing `f.editWithCode` editor integration.

The shared `utils/content-source-markdown.js` helper has no app-specific paths.
It scans `.md` files only, uses normalized relative paths as stable item IDs,
and uses frontmatter `title` (otherwise basename) for names and `keywords` or
`tags` for keywords. YAML uses the runtime's strict parser: no aliases, anchors,
explicit tags, or unsafe map keys. Invalid metadata fails the complete refresh
and leaves the last successful index unchanged. Search does not evaluate posts.

`hexo.js` is an inert template. Install it once as `host-init/hexo-content.js`
in the private application during the coordinated migration, retaining its
stable feature ID. The shared runtime has no active Hexo provider. New legacy
configuration imports remain disabled until local compatibility acceptance;
existing configuration rows remain authoritative. The script settings are:

- `hexoNote`: absolute posts folder, empty by default
- `localBaseUrl`: `http://127.0.0.1:4000/`
- `remoteBaseUrl`: optional fallback, empty by default

No folder or network access occurs with an empty root. On open, a configured
remote fallback is used if the exact local article URL fails a 1.5-second probe; without
a remote URL the local URL is opened directly. Remote availability is not probed.
Editing uses the Markdown source file. Browser launching uses an argument vector
without a command shell, with a five-second launch timeout.

Hexo links strictly retain the previous encoded basename convention, including
when existing frontmatter contains `permalink`. Local and remote links use the
same article path. The adapter does not interpret frontmatter routing,
`_config.yml`, plugin routing, date/slug templates, or Hexo generation rules.
No static permalink mode is provided. Invalid configured base URLs fail rather
than guessing another path. A successful article probe is only an HTTP
availability check; it does not prove that a server returned the intended page.

Scanning excludes hidden entries, symlinks, `node_modules`, `public`, and common
metadata/cache directories. Limits: 10,000 posts, 100,000 directory entries,
64 levels, 2 MiB per post, 256-character relative IDs. The configured root must
be absolute and must not traverse symlinks. Unavailable roots fail the initial
registration; a later unavailable root retains the previous complete index.
Action execution rechecks that its file still belongs to the root.

Validated directories use nonrecursive change listeners. Events coalesce for
250 ms and scans have a one-second cooldown. Each refresh still scans the full
tree, reusing metadata by filesystem identity, size, mtime and ctime; identical
batches do not republish. Idle sources reconcile every 15 minutes without
repeated five-second scans. At most 2,048 directories are watched. Watch failure
or overflow warns once per source; unwatched changes may wait for reconciliation.
Large or continuously edited folders can still cause long scans, so narrow the
root to the intended posts subtree. Disposal closes listeners and timers and
drains in-flight refreshes before withdrawing registration. Receipt replacement
revalidates the owning feature's current enablement and snapshot.
