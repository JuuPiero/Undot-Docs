# Content Browser, asset types, import, thumbnails, asset editors (`packages/editor/src/content`)

UE5's Content Browser / Content Drawer, the asset type registry (UE's `FAssetTypeActions`), the import pipeline,
thumbnails, the asset editors (Static Mesh, Texture, Material, Material Instance, Sound Wave, Details-only editors,
Blueprint Class) and the "New TypeScript Class" wizard. Contracts with the shell: `src/contracts.ts`
(`FContentBridge`, `FAssetTypeActions`, drag payloads). Dev / e2e page: `/content.html` (`src/dev/content-dev.tsx`,
a recording test bridge; scripts in `scripts/e2e/content/`).

## Files
| File | Role |
|---|---|
| `index.ts` | barrel (keeps the contract names) + registers the built-in asset types on import |
| `ContentBrowser.tsx` | the browser / drawer component (`Id` persists folder, view settings, sources split) |
| `ContentState.ts` | shared stores: folder tree (`/tree`), registry refresh (`/assets/registry` → `AssetRegistry.SetData`), path helpers, focused-browser handle (Ctrl+B) |
| `AssetTypeRegistry.ts` / `AssetTypes.tsx` | registry (falls back through parent classes) / the engine's types |
| `AssetOps.ts` | create / rename / move / duplicate / delete files, reference search |
| `Factories.tsx` | "+ Add" factories (Level, Blueprint, Material, Material Instance, Data Asset, Input…), asset picker window |
| `Dialogs.tsx` | Pick Parent Class / class pickers, Save Asset As, Delete Assets, Static Mesh Import Options |
| `Import.ts` | import pipeline |
| `SourceImport.ts` / `ModelImportOptions.tsx` | FBX / OBJ / TGA / BMP / HDR / EXR import through the server converters, Reimport from the source, re-import on change; the "FBX Import Options" window |
| `Thumbnails.ts` | thumbnail renderer + cache |
| `PreviewScene.ts` / `PreviewViewport.tsx` | preview worlds (sun + sky light + atmosphere) / interactive orbit viewport (own backend) |
| `PlayCanvasApp.ts` | multi-backend workaround (see Gotchas) |
| `NewClassWizard.tsx` | Tools ▸ New TypeScript Class |
| `SourceClasses.ts` | "TypeScript Classes" roots (UE's C++ Classes): classes / structs / enums of Source modules from the registry, virtual folders (+ Source folders on disk), kinds, menu rules (DOM-free) |
| `ReferenceGraph.ts` / `ReferenceViewer.tsx` | Reference Viewer: one-level referencers / dependencies of an asset or a TypeScript class / struct / enum (DOM-free graph) and its nomad tab |
| `editors/*` | asset editors (`AssetEditorCommon.tsx`: toolbar, Details host, refresh signal) |
| `RecentAssets.ts` | "Recently Opened" MRU (20 package paths, localStorage `undot.cb.recentlyOpened`), fed by `GEditor.OpenAsset` / `OpenLevel` through `NoteAssetOpened` |

## View options and filters (UE's Settings ▸ View Type, Filters)
- **Tiles** (`ui/TileView`, revision control badge top-left of the thumbnail, `*` = unsaved bottom-right), **List** (`ListView`, 40 px
  rows: thumbnail + name + type), **Columns** (`ListView` with a sortable header: Name, Type, Path = package folder, Disk Size,
  Last Modified, Revision Control). Header click = sort / toggle direction (`TreeView` `onSortChange` / `sortColumn` /
  `sortAscending`, the caller sorts); folders stay first. Sorting applies to the Columns view only.
- Settings persist per browser `Id` in localStorage `undot.cb.<Id>` (`View`, `ThumbSize`, `Filters`, `OtherFilters`, `bFilterRecursively`,
  `SortColumn` = `label | type | path | size | modified | scm`, `bSortAscending`).
- Disk Size = asset file + payload bytes: `FAssetData.DiskSize` / registry JSON `DiskSize`, filled by the editor's scan (`mtimes`)
  only — 0 in builds and for entries added by `AddOrUpdate` until the next scan.
- Filters: type filters are OR'ed; **Other Filters** (Recently Opened, Modified = unsaved assets / the dirty open level, Checked Out =
  any revision control change except untracked, Not Revision Controlled = untracked) must all pass. Revision control filters are
  disabled (and ignored) while revision control is off. With any filter active the listing is recursive and folders are hidden (UE's
  "Filter Recursively", a Settings toggle, on by default).
- Revision control state comes from `scm/SourceControlState.ts` (`GetFileScmState(d.File)`, `ScmStateLabel`, `ScmStateSortKey`); the
  browser never calls git. e2e: `scripts/e2e/content/views.js` (steps `columns`, `sort`, `list`, `filters`, `scm`, `scmcolumns`, `scmoff`,
  `reset`; fakes states with `SetScmState`).

## Shell integration (what the editor shell does)
- Mount `<ContentBrowser Bridge Id="ContentBrowser1" />` in a tab and `<ContentBrowser Bridge Id="ContentDrawer" bDrawer OnDockInLayout />` in the drawer (Ctrl+Space; `layout/StatusBar.tsx` `Drawers`, mounted in `.ed-major-body` so it slides up over the level editor AND asset editor tabs, like UE).
- Asset editor tabs: `AssetTypeRegistry.Get(Data.AssetClass)?.Editor` with props `{ Asset, Data, Bridge }` (Asset = `AssetRegistry.LoadObject(null, Data.Guid || Data.PackagePath)`).
- `FContentBridge` calls made by this module: `OpenAsset` (double-click / Edit…; levels use `OpenLevel`), `PlaceInLevel` (context menu of meshes / actor Blueprints), `SaveAll` ("Save All"), `IsAssetDirty` (asterisk badges, Save button), `MarkAssetDirty(Asset, true)` after every edit, `SaveAsset` (asset editor Save / Ctrl+S, browser Save), `BeginAssetTransaction` / `EndAssetTransaction` around every edit gesture (one per scrub / typed value / structural Blueprint change), `NotifyAssetChanged` after each committed edit.
- After undo / redo restored an asset's properties, call `NotifyAssetEdited(Asset)` (open editors re-read it; thumbnail re-rendered). When dirty flags change outside this module, bump `ContentDirtyVersion`.
- `SaveAsset` should write `AssetRegistry.SerializeAsset(Asset)` to `Data.File` and `AssetRegistry.AddOrUpdate` the entry with the new JSON + mtime, then this module calls `MarkThumbnailSaved`.
- Details hosts in the level editor: `GetThumbnailUrl` → `GetThumbnailUrl(ref)`, `BrowseToAsset` → `SyncContentBrowserToAsset`, `GetSelectedAsset` → `GetSelectedContentBrowserAsset`, `GetAssetAppearance` → `AssetTypeRegistry.GetAppearance`, `GetBlueprintClasses` → `GetBlueprintClasses`.
- Live Coding: the browser itself only writes Source files (`/source/new`); `virtual:undot/project-source` HMR registers the classes. A Blueprint's generated class is recompiled after a rename / move (its name is `<AssetName>_C`); `UBlueprint.OnCompiled` is where the shell re-instances placed actors.
- Drag payloads produced: `{ type: 'assets', data: FAssetsDragData }` (tiles), `{ type: 'folder', data: FFolderDragData }`. Dropped OS files (HTML5) are imported into the current folder.

## Asset types (built in)
| Class | Colour | Icon | "+ Add" | Editor |
|---|---|---|---|---|
| World (Level) | `#ff9c00` | earth | Basic Asset ▸ Level (`NewMap`) | — (shell: OpenLevel) |
| Blueprint | `#3f7eff` | workflow | Basic Asset ▸ Blueprint Class (Pick Parent Class) | Blueprint Editor |
| Material | `#40c040` | circle-dot | Basic Asset ▸ Material (graph material) | Material Editor (graph, palette, stats, preview) |
| MaterialInstanceConstant | `#008000` | circle-dot | Materials ▸ Material Instance (pick parent or None) | Material Instance Editor |
| StaticMesh | `#00e5e5` | cuboid | import | Static Mesh Editor |
| Texture2D | `#c04040` | image | import | Texture Editor |
| SoundWave | `#6155d4` | volume-2 | import | Sound Wave editor (play / stop) |
| DataAsset (+ project subclasses) | `#c91d55` | database | Miscellaneous ▸ Data Asset (class picker) | Details |
| InputAction / InputMappingContext | `#7fffff` / `#ffff7f` | gamepad-2 / keyboard | Input ▸ … | Details |
| SkeletalMesh / Skeleton | `#f064dc` / `#69b5cd` | person-standing / bone | skinned glTF / FBX import | Skeletal Mesh / Skeleton Editor (animation.md) |
| AnimSequence / AnimMontage | `#80d080` / `#6464ff` | film / clapperboard | import / Animation ▸ Animation Montage | Animation Editor |
| BlendSpace / BlendSpace1D | `#ffb482` / `#ffc896` | grid-2x2 / sliders-horizontal | Animation ▸ Blend Space (pick skeleton) | Blend Space Editor |
| PhysicalMaterial | `#c8c080` | layers | Physics ▸ … | Details |
| NiagaraSystem | `#ff5c00` | sparkles | FX ▸ Niagara System (New system from template window) | Niagara System Editor (content/niagara) |
| DataTable / CompositeDataTable | `#3e8c23` / `#2f6e1b` | table / table-2 | Miscellaneous ▸ Data Table (Pick Row Structure); `.csv` / `.json` import (DataTable Options) | Data Table editor (content/data, architecture.md §14) |
| UserDefinedStruct / UserDefinedEnum | `#67ceda` / `#ffc8c8` | braces / list-ordered | Blueprint ▸ Structure / Enumeration | Structure / Enumeration editors |
| EditorUtilityWidgetBlueprint / EditorUtilityBlueprint | `#6c5cfb` / `#3f6fd0` | layout-template / wrench | Editor Utilities ▸ … | Widget Blueprint Editor / Blueprint Editor (+ Run actions; editor/src/scripting) |

**New asset type** (packages / later phases — Material Graph, Niagara, Sequencer, UMG…):
```ts
import { AssetTypeRegistry, CreateSimpleAsset } from '../content';
AssetTypeRegistry.Register({
  ClassName: 'NiagaraSystem', DisplayName: 'Niagara System', Color: '#ff5c00', Icon: 'sparkles', Category: 'FX',
  CreateNew: (Folder) => CreateSimpleAsset(Folder, 'NiagaraSystem', 'NewNiagaraSystem'),
  Editor: NiagaraEditor,                       // ({ Asset, Data, Bridge }) => JSX
  GetActions: (Assets) => [{ label: 'Simulate', icon: 'play', onClick: () => … }],
});
```
The class must be a registered `@UCLASS` (asset files store `Class`). The registry also registers the Details appearance.
Thumbnails: `RegisterThumbnailRenderer({ Match(ClassName), Spawn(World, Data, Ref), Prepare?(Actor, Ref) })` (Thumbnails.ts; used by
AnimationContent.ts for skeletal meshes and animations), or keep the icon look. If the asset references
other files, make the build follow them (runtime/vite/buildPlan.ts follows GUIDs / `/Game/` paths in the JSON already).

## Import pipeline (`Import.ts`)
`ImportFiles(Folder, File[], { bPromptOptions?, MeshOptions?, bOverwrite? })` (also the OS file picker `ImportAssets` and
OS drops): uploads with `/import` (the payload goes next to the asset), then writes the asset JSON built from an object in
memory (`CreateAssetFromObject` = delta vs class defaults):
- `.glb` / self-contained `.gltf` → "Static Mesh Import Options" (uniform scale, rotation, collision: box from bounds /
  complex as simple / none, import materials / textures) → `UStaticMesh` (`ExtendedBounds`, `NumTriangles`, `NumVertices`,
  `StaticMaterials` slots, `SimpleCollision`) + one `UMaterial` per glTF material (base colour / metallic / roughness /
  emissive / alpha mode / two sided) + `UTexture2D` per used embedded image (normal maps: sRGB off, `TC_Normalmap`).
  Bounds come from `InspectGltf` (UE axes, after the import transform).
- `.png` / `.jpg` / `.webp` → `UTexture2D` (`ImportedSizeX/Y` via `createImageBitmap`; names ending `_N` / `Normal` → linear).
- `.wav` / `.ogg` / `.mp3` → `USoundWave` (channels / sample rate: RIFF header for WAV, else WebAudio decode).
- `.fbx` / `.obj` and `.tga` / `.bmp` / `.gif` / `.hdr` / `.exr` → converted on the editor server (`SourceImport.ts`, below).
- Unsupported (error toast): `.dae`, `.3ds`, `.blend`, `.dds`, `.psd`, `.tif`; `.gltf` with external buffers / images.
- Plugin importers: `RegisterImportHandler({ Match, Import })` per file; `RegisterImportBatchHandler({ Extensions?, Import(Folder,
  Files) → { Created, Consumed } })` sees the whole drop / picker selection BEFORE the per-file importers (after FBX / OBJ) and
  takes the files it handled (Spine: `.atlas` + its page images + skeleton files); `ImportPayloadFile(Folder, Name, Blob)` uploads
  a payload for `CreateAssetFromObject(..., { Name: PayloadName })`; `ImportTexture` is exported too (editor API).
- `ReimportAsset(Data, NewSource?, bPayloadOnly?)`: assets with `ImportData` (or a new FBX / OBJ / TGA... file) go to
  `ReimportFromSource`; otherwise replaces the payload (same name) when a file is given, then re-reads bounds / counts
  (materials and collision kept).

### Converted sources (`SourceImport.ts`, `ModelImportOptions.tsx`; server `server/importApi.ts`, converters `runtime/vite/import/`)
- **Models**: `ImportFiles` hands `.fbx` / `.obj` to `ImportModelSources(Folder, Models, Others, State)` first: the source is
  uploaded with `/import` (it stays next to the assets), the other dropped files that may be sidecars (`.mtl`, images) go
  to a staging folder (`/import/stage?batch=`), the **FBX Import Options** window (`ShowModelImportOptions`; options remembered
  per file name in localStorage, Import All reuses them) → `/import/convert?source=&batch=` returns GLB(s) (base64) + the
  converter's info (axes, unit, skins, takes, used / missing sidecars, warnings) → each GLB goes through the glTF path
  (`ImportMesh`, so skinned glTF handling added there applies) → `ImportData` written into the main asset. Sidecars the
  model used are reported as consumed and not imported again. Import Translation is applied as the mesh's
  `ImportTranslation` (bounds / box collision shifted); rotation / uniform scale use the existing `FMeshImportOptions`.
- **Skeletal**: with Skeletal Mesh checked (default for skinned files) the converter keeps skins / takes and the GLB goes to
  `ImportMesh(..., Skeletal)` → `SkeletalImport.tsx` (USkeleton / USkeletalMesh / UAnimSequence per take). Unchecked: bind
  pose, Static Mesh. `SkeletalImportSupport.bSkinnedGltf` (SourceImport.ts) is the switch; off = skinned files always static
  with a warning and the dialog box disabled.
- **Textures**: `ImportConvertedTexture` — `.tga` / `.bmp` → PNG payload (`<Source>.png`, source kept), `.hdr` → normalised in
  place (payload = source), `.exr` → `.hdr` payload, `.gif` kept. HDR → `TC_HDR`, sRGB off, no mips (asset prefix `HDR_`);
  `_N` / `_Normal` → `TC_Normalmap`; `_ORM` / `_ARM` / `_Mask(s)` / `_M` / `_R` / `_AO` → `TC_Masks`.
- **`ImportData`** (top-level key of the asset file, kept by `AssetRegistry.SerializeAsset`): `{ SourceFile (relative to the asset
  folder), SourceFileTimestamp (source mtime at import), Options (dialog options), MeshName? (Combine Meshes off) }`.
  `ReimportFromSource(Data, NewSource?)` converts again with the stored options, replaces the payload in place (same GUID),
  re-reads it (`ReimportAsset(Data, undefined, true)`), updates the timestamp. `ReimportWithNewFile` (context menu) picks a
  new source. `WatchImportSources()` (installed by the barrel) listens to `undot:assets-changed`: a changed source whose mtime
  differs from `SourceFileTimestamp` re-imports its assets (UE's Auto Reimport). The server moves / copies the source along
  with renames across folders and deletes it with the last asset using it.
- HDR payloads are shown through `GetTextureDisplayUrl` (Thumbnails.ts) = `/texture-preview` (tonemapped PNG, cached).
- Logs: `LogFbx` / `LogTexture` in the Output Log (file axes / unit / scale, counts, warnings), toasts per file.

## Renames, moves, deletes
Renames / moves go through `/rename`, which **rewrites references** in every asset / level / ini file (UE leaves Redirectors
instead; Undot fixes the files up). GUID references are unaffected anyway. Source files that still name the old path are
reported in a toast (code is never rewritten). Delete shows UE's "Delete Assets" dialog with the referencers found by
scanning the registry JSON, level files and Config (Force Delete when referenced).

## Thumbnails (`Thumbnails.ts`)
- ONE offscreen `FPlayCanvasBackend` (+ one preview world "ThumbnailScene") renders meshes, materials (on a sphere) and actor
  Blueprints; textures show their payload image; other types show their icon on the type colour (UE look).
- `GetThumbnailUrl(ref)` / `useThumbnail(ref)`: lazy (only visible tiles / slots ask), one job at a time between idle
  callbacks; waits for the backend's pending loads before the 256² capture.
- Cache: PNGs on the server (`Intermediate/Thumbnails/<guid>.png`, `/thumbnail`); valid while newer than the asset file,
  its payload and every asset it references (GUIDs in its JSON, depth 3). Assets with unsaved edits render in memory only
  (`InvalidateThumbnail(Asset, true)`; saved → `MarkThumbnailSaved`).
- Preview actors are pooled per asset (hidden between jobs) and replaced only after the new one rendered.

## Asset editors
All: toolbar (Save*, Browse, type buttons), Ctrl+S, Details through `useAssetDetailsHost` (one asset transaction per gesture,
dirty + thumbnail invalidation). Viewports are `PreviewViewport` (own canvas + backend, disposed on close; LMB orbit,
RMB / wheel zoom, MMB pan, F frame; renders on demand).
- **Static Mesh**: stats overlay (Triangles / Vertices / Materials / Approx Size / collision primitives), Collision / Bounds /
  Grid toggles (persistent debug lines of the preview world), Details, Reimport Base Mesh.
- **Material** (`editors/MaterialEditor.tsx` + `MaterialGraph.ts`, UE5 layout): toolbar Save / Browse / Apply / Search / Home / Hide Unrelated /
  Stats / Palette; Viewport (sphere / cube / cylinder / plane / the Static Mesh selected in the Content Browser, Realtime toggle); Details of
  the selected expressions (the material when none); the graph (shared node-graph component, schema in `MaterialGraph.ts`: node id =
  `MaterialExpressionGuid`, main node `MaterialRoot` with greyed pins, reroutes = Knots, comments = Comment nodes, `Data.Props` = the
  expression delta for copy / paste, node menu "Convert to Parameter"); Palette (categories, search, drag into the graph, double-click
  adds); Stats (instruction estimate, samplers, errors — click focuses the node; nodes get red badges). Content Browser textures dropped
  on the graph make Texture Samples. UE hold-key + click: 1 / 2 / 3 / 4 constants, S / V scalar / vector parameter, T texture sample,
  U texcoord, M multiply, A add, L lerp, D divide, E power, O one minus, P panner, I if, N normalize, R reroute. Every graph edit is
  one asset transaction (undo / redo) applied to the asset at once (preview, level and thumbnails follow); Apply recompiles and refreshes
  users. Phase-1 parameter materials show a "Convert to Material Graph" banner. Tests read preview pixels through `_MaterialPreviews`.
- **Material Instance**: UE's Parameter Groups — the parent's parameters by `Group` (named groups first, then Global Scalar / Vector /
  Texture / Static Switch Parameter Values), sorted by SortPriority, with override checkboxes, scalar slider ranges and static switches;
  unchecked rows show the parent value greyed; the raw `*ParameterValues` arrays are hidden from Details.
- **Texture**: image on a checker, Fit / 100% / wheel zoom, imported / displayed sizes, Details.
- **Sound Wave**: play / stop (HTML audio of the payload), duration / channels / rate, Details.
- **Blueprint** (UE's Blueprint Editor; graphs, My Blueprint, member Details, Compiler / Find Results, debugging: architecture.md §9):
  Compile (status icon), Save, Browse, Find, Class Settings (Details of the UBlueprint), Class Defaults, Play; Components panel
  (Self, inherited components "(Inherited)" — not deletable / renamable —, SCS nodes: "+ Add" (BlueprintSpawnableComponent
  classes by ClassGroup), F2 rename (children's `Parent` follow), Delete (children move to its parent), drag to re-parent);
  Viewport (preview instance, click to select a component, orange outline; "Actor Hidden In Game" still shown like UE);
  Details of the selection. Editing model: the Details panel edits a template instance of the generated class; each change
  writes back deltas — SCS node `Properties` (vs the component class CDO), inherited `ComponentOverrides[Name]` (vs the parent
  class's component), `ClassDefaults` (vs the parent CDO) and the own variables' `DefaultValue` — then recompiles (debounced 150 ms) and
  respawns the preview. Graph / variable / function edits are asset transactions that only mark the Blueprint dirty (Compile / Play).
  Moving components with a gizmo in this viewport is not implemented: edit the Transform in Details.

- **Niagara System** (`content/niagara/NiagaraEditor.tsx`, architecture.md §13): toolbar Save / Browse / Compile (stack issues → Messages) /
  Thumbnail (ThumbnailTime = preview time) / Bounds / Play-Pause / Restart / speed; Preview (`PreviewViewport`, the editor drives
  `AdvanceSimulation`, loops completed systems); Parameters (User parameters: add by type, rename / delete menu, default values);
  System Overview (system node + emitter nodes listing the stack groups with counts / issues; add emitter from a template, rename,
  duplicate, enable, delete); Selection (the emitter stack in UE colours, "+" search menus filtered by `static Usages`, enable
  checkboxes, ✕, drag to reorder, Link Inputs ▸ User.X); Details of the selected module / renderer / emitter / system; bottom tabs
  Timeline (scrub = re-simulate from 0), Curves (`CurveEditors.tsx`: FRichCurve keys, gradient stops), Messages. Every edit is one
  asset transaction (`Commit` / gesture callbacks); the preview restarts on each change. Tests: `_NiagaraEditors` (asset → preview
  handle, actor, time) and `scripts/e2e/niagara/editor-step.js`. Thumbnails simulate the system to `ThumbnailTime` in fixed steps
  (`bAutoTickInEditor` off).

## TypeScript Classes (UE's "C++ Classes" folders, `SourceClasses.ts`)
- **Data**: the runtime registry only — `FSourceModules.Register` sets `UClass.Module` / `SourceFile` for every exported reflected
  class of a Source file (project `Source/`, project plugins `Plugins/<P>/Source/`, engine plugins `Engine/Plugins/<P>/Source/`),
  and `Module` / `SourceFile` on exported `@USTRUCT`s (`UScriptStruct.Find(export)`) and `UENUM`-registered enums
  (`UEnum.ForObject(export)`); re-exports of engine structs / enums are skipped (sealed with the engine classes in
  `_SealEngineClasses`). `FSourceModules.GetFiles()` lists `Classes` / `Structs` / `Enums` per file.
  `GetSourceClasses()` lists live classes (registered, no `ClassGeneratedBy`, no `NewerClass`) plus the structs / enums declared by
  the files loaded now (`Type: 'Class' | 'Struct' | 'Enum'`, `Ref` = `/Script/<Module>.<Name>`, `Class` null for structs / enums),
  cached by `UClass.RegistryVersion` + the Source generation. No parsing (the declaration line is found by the server on open:
  `findClassLine` matches `class X` and `enum X`).
- **Virtual folders**: `/Classes_Game/<Module>/<sub folders as on disk>` (root "TypeScript Classes", inserted right after Content in
  the Sources tree) and `/Classes_<Plugin>/<Module>/…` ("<Plugin> TypeScript Classes"). Files directly in `Source/` are listed under
  their module's folder. `IsClassesPath` tells them from content paths; `ClassFolderSourcePath` maps a folder back to disk (Show in
  Explorer). Folders on disk without classes (new, empty, helper code only) are listed too: `SourceTreeClassFolders(ContentTree)`
  maps the server tree's `Source` / `PluginSources` folders (project plugins; engine plugins only through their classes) to classes
  folders (→ on-disk path, preferred by Show in Explorer), merged by `GetClassFolders` / `GetClassRoots(Entries, DiskFolders)`.
- **Browser** (`ContentBrowser.tsx`): item kind `class` (`ItemId` = `class:/Script/<Module>.<Name>`), tile = class icon (own
  `Icon` option when the editor knows it, else the kind's: Actor / Character / Pawn / Actor Component / Scene Component / Widget /
  Game Mode / HUD / AI Controller / Data Asset / Object…, `ClassKindOf`) + kind label on `CLASS_TYPE_COLOR`, sub label
  "TypeScript Class", tooltip = TS name, parent, module, path, reference (`ClassToolTip`); List / Columns rows too (Path column = source file).
  Search matches reflected / TS names; the **TypeScript Class** / **TypeScript Struct** / **TypeScript Enum** type filters
  (`SOURCE_ENTRY_FILTERS`, `EntryFilterId`) — each item passes only its own (and no Other Filter); recursive like assets. Structs /
  enums: `braces` / `list-ordered` icons on `STRUCT_TYPE_COLOR` / `ENUM_TYPE_COLOR` (`EntryIconName`, `EntryColor`,
  `EntryTypeLabel`), menu = Open / Show in Explorer / Copy Reference / Copy File Path / Reference Viewer (no derive / place), not
  draggable. View Options ▸ **Show TypeScript Classes** (`bShowCppClasses`, default on, persisted with the browser
  settings; turning it off while browsing classes goes back to `/Game`). Class folders are read-only: no import / new folder / OS
  drop / rename / delete / move; "+ Add" there = New TypeScript Class…
- **Actions**: double-click / "Open <File>.ts" → `Client.openInCodeEditor(SourceFile, undefined, 'TsName,Name')` (server finds the
  line; under `UNDOT_NO_OPEN` an info toast says where it would have opened). Menu (UE): Create TypeScript Class Derived from X
  (`ShowNewSourceClassWizard({ ParentClass, Module })`: naming page, the parent's module preselected when the project has it;
  `MakeClassSource` imports engine plugin parents through `@undot/plugins/<P>/…` and project plugin parents relatively), Create
  Blueprint Class Based on X (`IsBlueprintBaseClass`: actors / components unless NotBlueprintable, other objects only
  `Blueprintable`, never widgets / anim instances / function libraries; `ShowSaveAssetDialog` "Name Your New X Blueprint" →
  `CreateBlueprintAsset(Folder, Class, Name)` → opens the Blueprint editor), Place in Level (`IsPlaceableClass`), Show in Explorer,
  Copy Reference (`/Script/<Module>.<Name>`), Copy File Path, Reference Viewer... (Alt+Shift+R). No Rename / Delete (UE). No Size Map.
- **Drag**: payload `{ type: 'class', data: { ClassRef } }` (FClassDragData) — the level viewport spawns concrete actor classes
  (`GetEntryById('class:…')` now refuses non-actor / abstract classes); class slots (`ClassPickerEditor`, `ClassOfDragPayload`:
  `class` payloads or one Blueprint asset, must derive from the MetaClass) and Blueprint variable / parameter type selectors
  (`PinTypeSelector`: native class → Object Reference, container kept) accept it.
- **Live updates**: `useSourceModulesVersion()` re-renders on `FSourceModules.OnReloaded` (Live Coding, New TypeScript Class,
  file renames / deletes) — classes and folders follow without a reload.
- Tests: `node scripts/test.mjs source-classes reference-viewer projectApi`; e2e `scripts/e2e/cppclasses/*.js`, `scripts/e2e/refviewer/*.js` (see testing.md).

## Reference Viewer (UE's Reference Viewer, `ReferenceGraph.ts` / `ReferenceViewer.tsx`)
- Opened from the asset / class / struct / enum context menu ("Reference Viewer...") or **Alt+Shift+R** on the selection, and
  Window ▸ Reference Viewer. A nomad tab with `Placement: 'Center'` (new: a tab in the viewport's group, DockArea), history
  Back / Forward, Refresh, Referencers / Dependencies toggles, a search filter. Layout: referencers | centre (orange) | dependencies,
  SVG curves; double-click a node to recentre; node menu: Reference Viewer, Edit... (assets, through the opening browser's bridge),
  Open X.ts (code), Show in Content Browser (`GetFocusedBrowser().SyncToAsset` / `NavigateTo(classes folder)`), Copy Reference.
- **Graph** (`BuildReferenceGraph(Target, IO)`, one level, `FReferenceIO` = server reads by default, injectable for tests):
  - asset → referencers: assets / levels (read from disk, JSON not in the registry) / `Default*.ini` mentioning its GUID or package
    path (`MentionsAsset`); dependencies: the assets its JSON mentions + the code it names.
  - code → referencers: assets / levels / ini naming it (`CodeMentionsOf`: a JSON string equal to `/Script/<Module>.<Name>`, or its
    short name under pin-type-like keys — `SubCategoryObject`, `MemberParent`, `Class`, `ParentClass`, `RowStruct`, `Struct`,
    `Enum`… — so free text never matches), code deriving from it, code whose **own** UPROPERTYs use it (`PropertyTypeEntries`:
    object / class / soft / struct / enum, through arrays and maps); dependencies: the parent class / struct (engine parents as
    non-navigable "Engine Class" nodes) + its own property types.
- Limits: one level; code ⇄ code only through reflection (an import or a call in a function body is not a reference); engine
  classes / config files are not navigable.

## New TypeScript Class wizard
Choose Parent Class (common classes: None, Character, Pawn, Actor, Actor Component, Scene Component, Player Camera Manager,
Player Controller, Game Mode Base, World Settings, HUD, Player State, Game State Base; "Show All Classes" tree) → Name
(UE prefix added: `A` for actors, `U` otherwise), module (from the `.uproject`), path preview → `/source/new` writes
`Source/<Module>/<Name>.ts` from a per-parent template (`MakeClassSource`) → Live Coding registers it.

## Gotchas
- **Several PlayCanvas backends in one page**: PlayCanvas' `new pc.Entity(name)` attaches to the global "current app" (set
  only when an app is constructed or ticks). The render backend creates its proxy entities without passing its app, so with
  several backends proxies can land in another backend's app and never render. `PlayCanvasApp.ts` makes the right app current
  around every backend call of this module and restores the previous one. Real fix (render-playcanvas): pass
  `this.Scene.Backend.App` to every `new pc.Entity(...)` (Proxies.ts, Scene.ts, Backend.ts).
- **Shared meshes are freed with their last instance**: PlayCanvas destroys a mesh (engine shapes, glTF container meshes)
  when its last MeshInstance is destroyed; the backend's caches keep handing the dead mesh out ("vertex_position not present",
  then "Cannot read properties of undefined (reading 'device')" and a stuck render pass). Preview worlds keep one microscopic
  keeper actor per engine shape, and replaced preview actors are destroyed only after the replacement rendered. Real fix
  (render-playcanvas Resources.ts): `mesh.incRefCount()` once when a mesh enters the cache.
- React StrictMode mounts twice: backend creation is serialized per canvas and skipped when unmounted meanwhile;
  preview worlds are cleaned up with a deferred, ref-counted hook (`usePreviewWorldCleanup`).
- Never set stores from code that runs during React renders (`GetThumbnailUrl` / `AssetTypeRegistry.Get` are render-safe).
- e2e: the driver splits steps on `;` — join assignments with commas in `eval|`; tree rows select on pointer-down, so use a
  zero-length `dragjs` (`scripts/e2e/content/pos.js`) as a real click.
