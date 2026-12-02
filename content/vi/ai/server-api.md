# Undot server API, CLI and Vite plugin (for maintainers and AI assistants)

Server side of the editor: `packages/editor/server/*` (Vite dev server plugins) and `packages/runtime/vite/*` (project plugin,
asset registry, build). The React side talks to it **only** through `packages/editor/src/server/client.ts` (typed wrappers).
Contract for formats (asset files, registry JSON, references): [architecture.md](architecture.md) §2–3.

## Commands and environment

| Command | What |
|---|---|
| `node scripts/undot.mjs editor [project]` | The editor for a project folder (or a `.uproject` file); without one, the **Project Browser** |
| `node scripts/undot.mjs build [project] [--target web] [--out dir] [--set k=v ...]` | Runs a build target. Default output `<Project>/Saved/StagedBuilds/Web`; `--out` is relative to the cwd |
| `node scripts/undot.mjs create <path> [--template Blank] [--name Name]` | New project from `templates/<Id>` (name defaults to the folder name) |
| `node scripts/undot.mjs templates` | Lists `templates/*` |
| `node scripts/undot.mjs build <project> --target playable [--network applovin ...]` | Playable Ads (plugin `PlayableAds`, enabled in the `.uproject`): `--network` = `--set networks=...` (case-insensitive ids) → `Saved/StagedBuilds/Playable/<Name>/` |
| `node scripts/undot.mjs agent [project] [--port 5290] [--editor-url url] [--allow-origin origin] [--token t]` | Shares a project with the hosted editor (architecture.md §15): WebSocket `/ws?token=` + token-guarded HTTP `/t/<token>/`, 127.0.0.1 only; prints the editor link `…?agent=ws://127.0.0.1:<port>&token=…` |
| `node scripts/undot.mjs server [project] [--port 7777] [--map /Game/Maps/X] [--static dir|none]` | Dedicated server (Node, no rendering) on the project's files (runtime/vite/serverDev.ts → `Intermediate/Server/server-dev.mjs`); serves the last web build on the same port. Build target `server` packages it (networking.md §5a) |
| `node scripts/undot.mjs signal [--port 7778]` | WebRTC signaling relay (`/signal?room=role=host|client`) for browser listen servers (networking.md) |
| `node scripts/undot.mjs build-editor` | The hosted editor (static site, offline) → `packages/editor/dist` (gitignored; `agent` serves it at `/` when present) |
| `node scripts/undot.mjs convert <file> [--out path] [--set k=v ...]` | The import converters on a file: FBX / OBJ → GLB (sidecars from its folder; `--set` = `FModelConvertOptions`, e.g. `bConvertScene=false`), TGA / BMP → PNG, HDR / EXR → `.hdr`. Prints axes / unit / counts / warnings |
| `node scripts/test.mjs [filter ...]` | Bundles every `packages/*/tests/**/*.test.ts` with esbuild and runs them with `node --test` (cwd = repo root) |
| `node scripts/e2e/editor.mjs <url> <outPrefix> "<steps>"` | Headless Chrome driver (see the file header for the step language) |

| Env | Meaning |
|---|---|
| `UNDOT_PORT` | Dev server port, default **5270** |
| `UNDOT_NO_OPEN=1` | Never open a browser window, the file manager or a code editor (`/reveal`, `/open-in-editor` answer `{ ok: false, skipped: true }`). Always set it in tests |
| `UNDOT_HOME` | State folder, default `~/.undot`; holds `projects.json` (`{ projects: [{ path, lastOpened }], lastLocation }`) |
| `UNDOT_CODE_EDITOR` | Command used by `/open-in-editor` (wins over Editor Preferences ▸ Source Code Editor; default VS Code `code -g file:line`, Cursor `cursor -g`, or the OS default app) |
| `UNDOT_CHROME` | Browser executable for the e2e driver |
| `UNDOT_PROJECT`, `UNDOT_BROWSER`, `UNDOT_ENGINE_ROOT` | Set by `launcher.ts` for `packages/editor/vite.config.ts` (`UNDOT_BROWSER=1` = Project Browser mode). `UNDOT_PROJECT` / `UNDOT_OUT_DIR` are also read by `packages/runtime/vite.config.ts` |

`launcher.ts` keeps one Vite server per process and **restarts it on the same port** to switch project / Project Browser
(`globalThis.__undotEditorLauncher.switchProject(path | null)`). After `open` / `close` / `create+open` the page polls
`/__undot/browser/state` and reloads (`projectBrowser.waitForSwitch`). Editing a server file restarts the server too (Vite config dependency).

Every `/__undot/*` request with an `Origin` header whose host differs from `Host` is refused with 403 (`isForeignOrigin`;
the Project Browser plugin is first in the plugin list so its guard runs before any route).

## Static files served from the project (dev, no-cache) — `undotProjectPlugin`
`/Content/*`, `/Plugins/<Name>/Content/*`, `/Config/*`, `/<Name>.uproject` → the project's files (404 when missing — except a level's optional build data
`*.ulightmap / .ureflection / .ulandscape / .unavmesh` (`OPTIONAL_PAYLOAD_RE`): 204 No Content, so editors asking for lighting /
captures / nav data that were never built log no failed request; the agent's file server does the same; never outside those
folders). `/__undot/game/*` → the last web build (`Saved/StagedBuilds/Web`, `editorApi.ts`).

## Project API — `/__undot/api/*` (`projectApi.ts`, mounted by `editorApi.ts`)

Errors: status 500 (or 404 / 409 where noted) with `{ error: string }`; the client throws `ServerError(status, message)`.
`path` parameters are project-relative with forward slashes and may not leave the project.

| Route | Method | Params / body | Response |
|---|---|---|---|
| `/project` | GET | | `ProjectInfo { root, engineRoot, engineVersion, name, uproject, config: { Engine, Game, Input, Editor } }` |
| `/project` | PUT | body = `.uproject` JSON | `{ ok }` (written with tabs, like UE) |
| `/config` | GET | `?file=DefaultEngine` (any `[A-Za-z0-9_]+` name under Config/) | parsed ini `{ [section]: { [key]: value } }` (`{}` when missing) |
| `/config` | PUT | `?file=`, body = parsed ini | `{ ok }` — rewritten with `updateIniText` (keeps the file's header comment and the comments right above section headers; other comments are dropped) |
| `/assets/registry` | GET | | `FAssetRegistryJson` (architecture.md §2) with `MTime` / `PayloadMTime`; files without / with a duplicated `Guid` get one written. Unchanged files are served from an mtime cache |
| `/tree` | GET | | `ProjectTree { Content: ContentFolderNode (/Game), Plugins: ContentFolderNode[], Source: SourceNode \| null, PluginSources: SourceNode[] }` — folders only for content (empty ones included); assets come from the registry |
| `/file` | GET | `?path=` | the file's bytes with its MIME type (404 when missing) |
| `/file` | PUT | `?path=`, raw body | `{ ok, path, mtime }` — creates folders; binary-safe; refuses the `.uproject` (use `/project`) |
| `/mkdir` | POST | `?path=` | `{ ok, path, packagePath }` |
| `/delete` | POST | `?path=` | `{ ok, deleted: string[] }` — an asset's payload and its import source (`ImportData.SourceFile`) go with it (unless another asset of the folder uses them); folders recursive; refuses the project root, `Content`, `Config`, `Source`, `Plugins`, `Saved`, the `.uproject` |
| `/rename` | POST | `?from=&to=` | `RenameResult { ok, path, fromPackagePath?, toPackagePath?, changed: string[], sourceMentions: string[] }` — see below |
| `/duplicate` | POST | `?path=` (asset / level file) `[&name=]` | `{ ok, path, packagePath, guid }` — new `Guid`; name = trailing number appended / incremented (`SM_Rock` → `SM_Rock1` → `SM_Rock2`); the payload is copied as `<NewName>.<ext>` |
| `/import` | POST | `?dir=/Game/Folder&name=File.glb[&overwrite=1]`, raw body = the file | `ImportResult { ok, payload, payloadName, suggestedName, kind, dir }` — stores the payload (sanitized name; `_1`, `_2`… instead of clobbering unless `overwrite=1`). `kind`: glb/gltf/fbx/obj → `mesh`, png/jpg/jpeg/webp/tga/hdr → `texture`, wav/ogg/mp3 → `sound`, else `other`. **The client writes the `.uasset.json`** (`Payload: payloadName`) |
| `/import/stage` | POST / DELETE | `?batch=` (`[A-Za-z0-9_-]{1,64}`) `&name=`, raw body | `{ ok }` — sidecars of a model import (MTL, textures dropped with it) in `Intermediate/ImportStaging/<batch>/`; DELETE removes the batch |
| `/import/convert` | POST | `?source=` (project-relative source file) `[&batch=]`, body = options JSON (models: `FModelConvertOptions`) | models (`.fbx` / `.obj`): `{ ok, kind: 'model', sourceMTime, info: FModelConvertInfo, outputs: [{ name, meshName?, glb: base64 }] }` (sidecars from the batch, then the source's folder); textures: `{ ok, kind: 'texture', sourceMTime, ext, width, height, bHdr, bHasAlpha, bConverted, data?: base64 }` (TGA / BMP → `.png`, HDR / EXR → `.hdr`, PNG / JPEG / WebP / GIF unchanged). 404 when the source is missing. Nothing is written: the client uploads the results with `/import` |
| `/import/source-info` | GET | `?path=` | `{ exists, mtime }` — re-import on change compares it with `ImportData.SourceFileTimestamp` |
| `/texture-preview` | GET | `?path=` (an `.hdr` file) | tonemapped PNG (≤ 512 px), cached in `Intermediate/TexturePreviews/` by path + mtime + size |
| `/source/new` | POST | `{ module, className, content, fileName?, parentClass? }` | `{ ok, path, addedModule }` — writes `Source/<module>/<className>.ts` with `content` as is (409 when it exists); adds the module to the `.uproject` when new |
| `/reveal` | POST | `?path=` (project-relative; `Engine/Plugins/<Name>/…` = `<engine>/plugins/<Name>/…`) | `{ ok }` / `{ ok: false, skipped: true }` under `UNDOT_NO_OPEN` |
| `/open-in-editor` | POST | `?file=` (project-relative as `UClass.SourceFile` stores it, `Engine/Plugins/<Name>/…`, or absolute inside project / engine) `[&line=][&symbol=Name1,Name2][&editor=VisualStudioCode\|Cursor\|SystemDefault]` | `{ ok, file (absolute, forward slashes), line, editor }` (`ok: false, skipped: true` under `UNDOT_NO_OPEN`, nothing launched). `symbol` = class names: without `line`, the 1-based line of the first `class <Name>` declaration (line scan, `findClassLine`) — Content Browser ▸ TypeScript Classes / actor menu "Open X.ts". `editor` = Editor Preferences ▸ Source Code Editor (a fixed list: never a command line from the browser; `UNDOT_CODE_EDITOR` wins) |
| `/build/targets` | GET | | `{ targets: TargetInfo[], errors: string[] }` (`web` + plugin targets) |
| `/plugins` | GET | | `PluginInfo[]` (project + engine plugins, descriptor fields, `Enabled`, `bIsEngine`) |
| `/plugins/enable` | POST | `{ name, enabled }` | `{ ok, plugins }` — writes the `.uproject` "Plugins" entry (only when it differs from the plugin's default) |
| `/source/compile` | POST | | **agent only**: compiles Source now → `{ ok, version, errors }`; the bundle comes as a `source` event |
| `/build` | POST | `{ target?, outDir?, options? }` | `TargetRunResult { ok, target, ms, outDir (absolute), outputs, report: string[], runFile?, error? }`; 409 while a build runs |
| `/log` | POST | `{ line }` \| `{ lines: [] }` \| raw text | `{ ok }` — appended to `Saved/Logs/<Project>.log` |
| `/saved` | GET / PUT / DELETE | `?file=` (under `Saved/` only), PUT body raw | bytes (204 No Content when missing: optional files, no console noise) / `{ ok }` — per-user editor state (layout, autosaves) |
| `/thumbnails` | GET | | `{ [key]: mtimeMs }` — index of cached thumbnails |
| `/thumbnail` | GET / PUT / DELETE | `?guid=` (`[A-Za-z0-9_-]{1,80}`), PUT body = PNG | PNG (404 when none) / `{ ok, mtime }` — `Intermediate/Thumbnails/<guid>.png` |

### Rename and reference fix-up
- Asset / level file: the extension (`.uasset.json` / `.umap.json`) must be kept. The payload moves with it and is renamed
  when it was named after the asset (`Payload` in the JSON is updated). The `Guid` does not change, so GUID references survive.
  Its import source (`ImportData.SourceFile`) follows a move to another folder (copied when other assets of the old folder use it).
- Folder: moved as a whole.
- When the package path changed, every `*.uasset.json` / `*.umap.json` of every content root and every `Config/*.ini` is
  rewritten (`makeReferenceFixer`, string-boundary aware): `/Game/A/X` → `/Game/B/Y`, `/Game/A/X.X` → `/Game/B/Y.Y`,
  `/Game/A/X.X_C` → `/Game/B/Y.Y_C`; for folders `/Game/A/...` → `/Game/B/...` (never `/Game/AB`, never an asset named `/Game/A.A`).
  `changed` lists the rewritten files. **Source files are never rewritten**: the ones still naming the old path are in `sourceMentions`.

### Revision control — `/__undot/api/scm/*` (`scmApi.ts`, git)
Transport-agnostic: plain functions `scmInfo / scmStatus / scmDiff / scmShow / scmLog / scmAdd / scmRevert / scmCommit /
scmSync / scmPush / scmInit (projectRoot, args)` + `createScmApi({ projectRoot }).handle(method, route, query, body)` (null when
the route is not `/scm/*`); projectApi.ts forwards to it, the hosted-editor agent can forward the same calls. Client: `scm.*` in
`editor/src/server/client.ts`. Paths are project-relative (forward slashes).
| Route | Does |
|---|---|
| `GET scm/info` | `{ available, provider, repoRoot, projectPrefix, branch, hasUpstream, version }` — repo found at the project root or above |
| `POST scm/provider` `{ provider: 'None'\|'Git' }` | saved in `Saved/Config/SourceControlSettings.ini` (`[SourceControl.SourceControlSettings] Provider=`), default None |
| `GET scm/status` | `{ branch, ahead, behind, files: { path, state: Modified\|Added\|Deleted\|Renamed\|Untracked\|Conflicted, staged, origPath? }[] }` — project files only (porcelain v1 `-z`, `parsePorcelainV1`) |
| `GET scm/diff?path=` | `{ path, base (HEAD, null = new), current (null = deleted), binary, basePath? (rename source) }` — property diff on the client (`editor/src/scm/PropertyDiff.ts`) |
| `GET scm/show?path=&rev=` / `GET scm/log?path=&limit=` | content at a revision / commits `{ hash, shortHash, author, email, date, subject, body }` (`--follow` for a file) |
| `POST scm/add` / `revert` / `commit` `{ paths, message? }` | stage; revert = tracked → HEAD (index + working copy), staged-new → unstaged and kept, untracked → 400; commit = exactly these paths (`git commit --only`, a rename takes its source along, conflicts → 409, empty description / no change → 400) → `{ hash }` |
| `POST scm/sync` / `push` / `init` | `pull --rebase --autostash` / `push` (409 without upstream) / `git init` + `.gitignore` (409 inside a repo) |
Safety: path arguments must resolve inside the project (realpath-checked: `..`, other drives, links out → 400), git runs without
a shell (argument arrays), cwd = project, pathspecs inside the project, `GIT_TERMINAL_PROMPT=0`, timeouts, one git call at a
time per project. Never `reset --hard` / `clean` / force; untracked files are never deleted by the server (UI confirms first).
`UNDOT_GIT` overrides the git binary. Tests: `packages/editor/tests/scmApi.test.ts` (temp repos), `propertyDiff.test.ts`.

## MCP bridge — `/__undot/mcp/*` (`mcpBridge.ts`, installed by `editorApi.ts`; local editor only)

`undot mcp` (`scripts/undot-mcp.mjs`, MCP over stdio, hand-written JSON-RPC 2.0, no SDK; tool schemas live there) calls the
project API above for file / asset / config / build tools and this bridge for editor tools:

| Route | Method | Body | Response |
|---|---|---|---|
| `status` | GET | — | `{ pages: [{ title, project, level, lastSeenMs }] }` (editor pages connected) |
| `call` | POST | `{ tool, args, timeoutMs? }` | `{ ok, result \| error }`; 503 when no page is connected |

The bridge forwards over **Vite's HMR socket** (custom events): pages send `undot:mcp-hello` (load, focus, every 5 s; the most
recently focused page answers) and `undot:mcp-bye` (pagehide; closed sockets are dropped too); the server sends
`undot:mcp-call { id, tool, args }`; the page answers `undot:mcp-result`. Page side: `src/editor/McpTools.ts`
(`InstallMcpTools`, from `main.tsx` after `GEditor.Init`; guarded against React StrictMode's double effect — two listeners ran
every tool twice). Its HMR listener never awaits the tool: Vite's client handles messages one at a time and waits for listeners,
so `create_class` waiting for Live Coding would block the HMR update that registers the class.

## Project Browser — `/__undot/browser/*` (`projectBrowser.ts`, available in both modes)

| Route | Method | Params / body | Response |
|---|---|---|---|
| `/state` | GET | | `BrowserState { project \| null, engineRoot, engineVersion, canSwitch, defaultLocation }` |
| `/projects` | GET | | `BrowserProject[] { path, name, description, lastOpened, modified, exists, sample, hasThumbnail }` — recent first, then never-opened `templates/*` as `sample: true` |
| `/templates` | GET | | `BrowserTemplate[] { Id, Name, Description, Category, SortKey, Icon?, HasThumbnail, Path }` from `templates/*/Template.json` |
| `/ls` | GET | `?path=` (empty = drives / well-known folders; a missing folder falls back to its nearest existing ancestor) | `DirListing { path, parent, isProject, entries: [{ name, path, isProject }], roots }` |
| `/template-thumbnail` | GET | `?id=` | `templates/<Id>/Thumbnail.png` |
| `/project-thumbnail` | GET | `?path=` (must be a listed project) | `<Project>/Saved/AutoScreenshot.png` (the editor may write it through `/saved`) |
| `/open` | POST | `{ path }` | `{ ok, path }` then the server restarts on that project |
| `/close` | POST | `{}` | `{ ok }` then the server restarts in Project Browser mode |
| `/create` | POST | `{ name, location, template }` | `{ ok, path }` — `createProject`: copies the template (no `Saved/`, `Intermediate/`, `Template.json`, `Thumbnail.png`), renames the `.uproject` and the primary module (`Source/<Template>` → `Source/<Name>`, `/Script/<Template>.` → `/Script/<Name>.` in json/ini/ts), sets `ProjectName`, writes `tsconfig.json` (paths to the engine), `package.json`, `.gitignore`. Name rule: `^[A-Za-z][A-Za-z0-9_]{0,39}$` |
| `/remove` | POST | `{ path }` | `{ ok }` (forgets a recent project; files untouched) |

## Vite plugin — `packages/runtime/vite/undotProjectPlugin.ts`
`undotProjectPlugin({ projectRoot, engineRoot, mode: 'editor' | 'game', maps?, include?, target? })`

- Aliases `@undot/core|render-playcanvas|physics|runtime` → `packages/<name>/src/index.ts`, `@undot/editor` → `packages/editor/src/api.ts`;
  `define EDITOR` (`true` editor / `false` game); esbuild `experimentalDecorators` + `useDefineForClassFields` + `keepNames`.
- `virtual:undot/project-source` — exactly the module of architecture.md §3. Module name = first folder under `Source/`
  (files directly in `Source/` → the project name); plugins: `Plugins/<P>/Source/<Module>/…` of enabled plugins. Game builds
  skip modules declared `"Type": "Editor"`. Adding / removing a Source file (or changing the `.uproject`) reloads the module;
  editing a file reaches it through Vite's HMR graph (it is self-accepting).
- `virtual:undot/project` — `export const Project = { Name, UProject, Config: { Engine, Game, Input, Editor }, Dev }` (also the
  default export). `Dev` is true in the editor's dev server; in game builds `Config.Editor` is `{}`. Types: `packages/runtime/src/virtual.d.ts`.
- HMR custom event **`undot:assets-changed`** `{ files: string[] }` (project-relative, debounced 150 ms) when files under
  `Content/`, plugin `Content/`, `Config/` or the `.uproject` are added / changed / removed (`onAssetsChanged(cb)` in client.ts).
- Game mode: `buildStart` → `planBuild`; `writeBundle` copies the level files + payloads of shipped assets, writes
  `AssetRegistry.json` (site root; `Json` embedded for non-level assets, so the `.uasset.json` files themselves are **not**
  copied), `Config/*.ini` (not `DefaultEditor.ini`), the `.uproject`, and `<Project>/Saved/BuildReport.json`
  (outside the shipped folder). The page title is `ProjectName` from DefaultGame.ini. Code goes to `_undot/`.

## Build — `buildPlan.ts`, `buildTargets.ts`, `buildApi.ts` (`@undot/build`)
- `planBuild({ projectRoot, maps?, include? }) → BuildPlan { maps, assets, stripped, files, source, warnings, ... }`:
  maps = `GameDefaultMap` + `+MapsToCook` (DefaultEngine.ini `[/Script/EngineSettings.GameMapsSettings]`); then every GUID and
  `/Game/…` / `/<Plugin>/…` path found in shipped levels / assets (recursively), in Config values (not `EditorStartupMap`, not
  DefaultEditor.ini), in Source text; plus `+DirectoriesToAlwaysCook` (DefaultGame.ini `[/Script/UnrealEd.ProjectPackagingSettings]`,
  plain `/Game/Input` or UE's `(Path="/Game/Input")`). A path that resolves to nothing and is not a folder holding assets is a warning.
- `BuildReport` = `{ Project, Target, Time, Maps, Shipped[], Stripped[] ({ PackagePath, Class, Bytes, PayloadBytes }), Source, Output[] ({ File, Bytes }), TotalBytes, Warnings, Summary: string[] }`.
- `runBuildTarget({ projectRoot, engineRoot, targetId?, outDir?, overrides?, log? }) → TargetRunResult`. Built-in target `web`
  (Vite build of `packages/runtime`, `gameBuildConfig`). Refuses output folders inside / around `Content`, `Config`, `Source`, `Plugins`.
- **Extension point** (e.g. a playable-ads target): a plugin's `.uplugin` has `"BuildTargets": "Build/index.ts"`; the module
  default-exports a `BuildTarget { id, name, description?, icon?, outDirName?, options?, build(ctx) }` (or an array). `ctx: BuildContext`
  gives `buildGame({ outDir?, entry?, singleFile?, target?, minify?, include?, maps? })` (single-file = one IIFE `game.js` with every
  dynamic import inlined), `bundleScript`, `resolve`, `options` (defaults ← DefaultGame.ini `[BuildTarget.<id>]` ← `--set` / request), `log`, `warn`, `outDir`.

## ini files — `packages/runtime/vite/ini.ts` (no Node imports; usable in the browser)
`parseIni(text)`, `stringifyIni(obj)`, `updateIniText(oldText, obj)`, `getIni(ini, section, key, fallback)`, `getIniArray`, `setIni`.
Values: `true`/`false` (any case) → boolean; JSON numbers / quoted strings / objects / arrays → JSON; anything else → string.
`+Key=v` appends (unique), `.Key=v` appends (duplicates kept), `-Key=v` removes, `!Key=` clears; an array is written as `+Key=` lines
(`Key=[]` when empty). `;` and `#` start comments. BOMs are stripped.

## Tests
`node scripts/test.mjs runtime editor` — `packages/runtime/tests/{ini,assetRegistry}.test.ts` (ini, registry scan, package paths,
virtual modules, build plan) and `packages/editor/tests/projectApi.test.ts` (project creation from the Blank template, every
route incl. rename fix-up, import → rename → duplicate → delete). Temp projects live in `node_modules/.cache/undot/tmp/`.
