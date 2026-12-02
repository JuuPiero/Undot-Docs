# Undot architecture (for maintainers and AI assistants)

Undot is to **Unreal Engine 5** what PiaEngine is to Unity: a web game engine in TypeScript whose editor
workflow, naming, shortcuts, file roles and scripting API mirror UE5, rendering through **PlayCanvas 2.x**.
No Epic assets / icons / source: icons are lucide, meshes are primitives or the project's own files.

This file is the contract between the packages. Sections marked **(contract)** are relied upon by several
packages / agents: change them only together with every user.

## 0. Repo map

```
packages/core               @undot/core — runtime, NO PlayCanvas / DOM import (runs in Node). src/:
  Math/                       FVector, FVector2D, FRotator, FQuat, FTransform, FLinearColor / FColor, FBox, FMath, UKismetMathLibrary
  Core/                       UE_LOG + log categories (GLog), delegates (FMulticastDelegate / FDelegate), GConfig (Config ini values)
  CoreUObject/                reflection (UCLASS / UPROPERTY / UFUNCTION / UENUM / USTRUCT, UClass, FProperty), UObject, PropertyIO
                              (value (de)serialization, delta vs archetype, FSoftObjectPtr)
  Engine/                     AActor, UActorComponent, USceneComponent, UPrimitiveComponent, UWorld / ULevel (spawn, tick groups,
                              traces), FTimerManager, LevelSerialization (levels, DuplicateWorld / DuplicateActors), DebugDraw,
                              SceneInterface (renderer hook), SourceModules (Live Coding), GEngine (on-screen messages)
  Physics/                    collision channels / profiles / FHitResult / queries, FBodySetup, shape components, physical material,
                              trigger + blocking volumes, PhysicsInterface (provider hook)
  Assets/                     UTexture2D, UMaterial / UMaterialInstanceConstant / UMaterialInstanceDynamic (FResolvedMaterial),
                              material expressions + graph compiler (MaterialExpressions.ts, MaterialCompiler.ts), UStaticMesh,
                              engine assets (/Engine/BasicShapes/*, engine materials)
  Components/                 mesh components + AStaticMeshActor, lights + light actors, sky atmosphere / sky light / height fog,
                              post process (FPostProcessSettings, APostProcessVolume), arrow / billboard
  GameFramework/              game instance, world settings, game mode / state, controllers, pawns, ACharacter +
                              UCharacterMovementComponent, camera / spring arm / camera manager, HUD + UCanvas, movement
                              components, UGameplayStatics, UKismetSystemLibrary, console manager, framework hooks of UWorld
  Input/                      FKey / EKeys + DOM tables, UPlayerInput, legacy UInputComponent, Enhanced Input
  Audio/                      USoundWave, UAudioComponent, AAmbientSound, GAudio device hook
  AssetRegistry/              AssetRegistry (FAssetData, LoadObject), UBlueprint (generated classes + graphs), UDataAsset
  Kismet/                     Blueprint graphs (§9): graph data, pin types, UFUNCTION signatures, K2 nodes, compiler + VM,
                              UBlueprintFunctionLibrary, Kismet String / Array libraries (math: Math/KismetMathLibrary.ts)
  Animation/                  USkeleton, USkeletalMesh, UAnimSequence (.uanim payloads), blend spaces, montages, anim graph nodes,
                              UAnimInstance, USkinnedMeshComponent / USkeletalMeshComponent, ASkeletalMeshActor (animation.md)
  Niagara/                    UNiagaraSystem / emitters / stack modules / renderer properties (assets), CPU simulation (SoA data sets),
                              UNiagaraComponent, ANiagaraActor, UNiagaraFunctionLibrary, system templates (§13)
  Navigation/                 nav mesh bounds / modifier volumes, ARecastNavMesh, nav areas, UNavigationSystemV1, geometry export (§12)
  AIModule/                   AAIController, UPathFollowingComponent, Blackboard, Behavior Tree assets + runtime, perception (§12)
  Data/                       UDataTable / UCompositeDataTable / FDataTableRowHandle, CSV / JSON (DataTableUtils), User Defined Structs /
                              Enums, USaveGame + FSaveGameSystem, Get Data Table Row / async save nodes (§14)
  Blutility/                  editor utility base classes: UEditorUtilityObject, UAssetActionUtility, UActorActionUtility,
                              UEditorUtilityWidget(+Blueprint), UEditorUtilityBlueprint (§14)
  Curves/                     FRichCurve, UCurveFloat / UCurveVector / UCurveLinearColor, Blueprint Timeline (UTimelineComponent + K2 node) (§16)
  MovieScene/                 ULevelSequence / UMovieScene, tracks + sections, evaluator, ULevelSequencePlayer, ALevelSequenceActor, cine camera (§16)
packages/render-playcanvas  @undot/render-playcanvas — FPlayCanvasBackend (one PlayCanvas app per canvas), FPlayCanvasScene (one per
                            UWorld), proxies (Proxies.ts, RegisterSceneProxy), Resources.ts (mesh / material / texture caches),
                            MaterialShader.ts (material graphs → StandardMaterial shader chunks), Sky.ts
                            (analytic sky + env atlas), Gltf.ts (payload inspection), SceneView.ts (FSceneView + projection helpers),
                            coords.ts = the ONLY place converting UE ↔ PlayCanvas space; demo/ = standalone render demo page
packages/physics            @undot/physics — Rapier 3D provider (RapierPhysicsScene.ts, RapierBodyAdapter.ts, Convert.ts = UE cm ↔ m)
packages/physics-builtin    @undot/physics-builtin — Builtin provider: pure-JS collision detection / queries, no simulation (physics.md)
packages/navigation         @undot/navigation — Recast / Detour nav mesh provider (recast-navigation-js WASM), registers itself on import (§12)
packages/net                @undot/net — networking (NetDriver, replication, RPCs, transports; node/ = WebSocket listener, signaling, dedicated server) (§25)
packages/runtime            @undot/runtime — src/: UGameEngine (game player, main.ts), FGameViewportClient (input → player controller,
                            player view, HUD overlay; also used by the editor's PIE), FCanvas2DImpl, FWebAudioDevice;
                            vite/: undotProjectPlugin (virtual modules, static project files), assetRegistry (scan), ini, project,
                            buildPlan (reference following / stripping), buildTargets + buildApi (build platforms)
packages/editor             the UE5-style editor:
  server/                     Vite dev server plugins: projectApi (/__undot/api), editorApi, projectBrowser (/__undot/browser), launcher
  src/main.tsx                editor entry (EditorApp);  src/browser/ = Project Browser app (UNDOT_BROWSER=1)
  src/editor/                 GEditor (EditorEngine.ts), Transactions, PlaySession (PIE / SIE / New Window), LiveCoding, ProjectSource
                              (HMR boundary of project Source), ActorFactories (Place Actors registry), DetailsHost, Shell (UI hooks),
                              EditorEvents, OutputLog, Autosave, LevelSnapshot
  src/layout/                 EditorApp, DockArea (dockview tabs), MainMenu, MainToolbar, StatusBar (+ drawers)
  src/panels/                 Outliner, Details, Place Actors, World Settings, Output Log, Undo History, Project Settings, Editor
                              Preferences, Content Browser panel, asset editor tab host, viewport panel, dialogs
  src/commands/               command registry (RegisterCommand + UE default chords), editor / actor commands
  src/viewport/               level viewport (camera, gizmos, overlays, toolbar, settings)
  src/content/                Content Browser / Drawer, AssetTypeRegistry, import, thumbnails, asset editors (incl. Blueprint), dialogs,
                              New TypeScript Class wizard, preview scenes
  src/curves/                 reusable Curve Editor, curve asset editors, Blueprint Timeline editor tab (§16)
  src/sequencer/              the Sequencer (panel docked under the level editor, preview evaluation, keying) (§16)
  src/ui/                     Slate-like widget kit (menus, inputs, trees, tiles, windows, notifications, drag & drop)
  src/details/                reflection-driven property grid (DetailsView, customization registries)
  src/server/client.ts        typed client of the server routes (the only place calling them)
  src/contracts.ts            integration contracts between the editor modules (bridges, drag payloads, asset type actions)
  src/dev/                    entry modules of the dev pages packages/editor/gallery.html (UI kit), viewport.html, content.html
  src/styles/theme.css        UE5 dark tokens (--ue-*)
templates/<Id>              project templates (Blank, FirstPerson, ThirdPerson, TopDown, SideScroller2D) — also the sample projects;
templates/.generator        run.mjs / make-templates.ts regenerate the templates' Content / Config from engine classes (stable GUIDs)
scripts/undot.mjs           CLI: editor | build | create | templates (see file header)
scripts/test.mjs            runs every packages/*/tests/*.test.ts in Node (esbuild bundle + node:test)
scripts/e2e                 headless-Chrome driver (editor.mjs) + suites (integration, viewport, editor, content, game)
scripts/gen-api-docs.mjs    docs/ai/api generator (npm run docs:api)
```

Per-area docs: [animation.md](animation.md), [server-api.md](server-api.md), [gameplay-framework.md](gameplay-framework.md), [physics.md](physics.md),
[render-backend.md](render-backend.md), [viewport.md](viewport.md), [content-browser.md](content-browser.md),
[testing.md](testing.md), API index [api/](api/README.md).

## 1. Coordinates and units **(contract)**

Everything in `@undot/core`, in files on disk, in the editor UI and in the scripting API is **UE space**:
left-handed, **X forward, Y right, Z up, centimetres**, `FRotator(Pitch, Yaw, Roll)` in degrees
(yaw turns X towards Y, pitch raises X towards Z, roll tilts Z towards Y), default cube = 100 units.

PlayCanvas is right-handed, Y up, −Z forward, metres. The conversion lives only in
`packages/render-playcanvas/src/coords.ts`:

```
pc.x =  ue.Y * 0.01      ue.X = -pc.z * 100
pc.y =  ue.Z * 0.01      ue.Y =  pc.x * 100
pc.z = -ue.X * 0.01      ue.Z =  pc.y * 100
quaternion (x,y,z,w) UE → PC:  (-q.Y, -q.Z, q.X, q.W)        scale (X,Y,Z) UE → PC: (s.Y, s.Z, s.X)
```
A UE camera looks along +X = PC −Z, so cameras need no extra rotation; PC lights shine along local −Y, so light
proxies append a +90° rotation about PC X. glTF files (Y up, metres) are imported like UE does
(UE.X = glTF.X, UE.Y = glTF.Z, UE.Z = glTF.Y, ×100): the mesh proxy holds the glTF root under a +90° yaw (PC Y) node.
Physics (Rapier) runs in UE axes scaled to metres (×0.01) — quaternion math is handedness-agnostic.

## 2. Project layout **(contract)**

```
<Project>/
  <Name>.uproject            JSON { FileVersion: 3, EngineAssociation, Category, Description, Modules: [{ Name, Type: "Runtime" }], Plugins: [{ Name, Enabled }] }
  Config/DefaultEngine.ini   real .ini files (sections + Key=Value; values that parse as JSON are JSON; "+Key=" appends to an array)
                               [/Script/EngineSettings.GameMapsSettings] GameDefaultMap, EditorStartupMap, GlobalDefaultGameMode, +MapsToCook
                               [/Script/Engine.PhysicsSettings] DefaultGravityZ ... [/Script/Engine.RendererSettings] ...
  Config/DefaultGame.ini       [/Script/EngineSettings.GeneralProjectSettings] ProjectName, ProjectVersion, CompanyName, Description
  Config/DefaultInput.ini      [/Script/Engine.InputSettings] +ActionMappings / +AxisMappings (legacy input), DefaultMappingContexts
  Config/DefaultEditor.ini     per-project editor settings
  Content/                   assets — virtual root /Game/
    Maps/Main.umap.json        a level ("umap" role)
    Meshes/SM_Rock.uasset.json an asset ("uasset" role) + optional payload file next to it (SM_Rock.glb, T_Wood.png, S_Hit.wav)
  Source/<Module>/*.ts       gameplay code (the "C++ side"); classes are found by @UCLASS; hot reloaded ("Live Coding")
  Plugins/<Name>/<Name>.uplugin (+ Source/, Content/ → virtual root /<Name>/)
  Saved/                     Logs/, Autosaves/, Config/ (per-user editor state), StagedBuilds/Web/ (default build output)
  Intermediate/              caches (thumbnails, compiled server modules) — safe to delete
  package.json, tsconfig.json  npm manifest for Source code (optional deps) and editor IntelliSense paths to the engine
```
A folder is an Undot project when it contains a `*.uproject` file.

### Asset files
`<Name>.uasset.json`:
```json
{ "FileVersion": 1, "Class": "StaticMesh", "Guid": "<32 hex>", "Payload": "SM_Rock.glb", "Properties": { ... } }
```
- `Class` = the asset's UClass name without prefix (`StaticMesh`, `Texture2D`, `Material`, `MaterialInstanceConstant`, `SoundWave`,
  `Blueprint`, `InputAction`, `InputMappingContext`, `PhysicalMaterial`, or a project `UDataAsset` subclass name).
- `Payload` (optional) = file name of the binary next to the asset file. Payload files are never listed as assets.
- `ImportData` (optional, imported assets) = `{ SourceFile, SourceFileTimestamp?, Options?, MeshName? }`: the source (FBX / OBJ /
  TGA / HDR...) kept next to the asset for Reimport (§8); editor-only, stripped from builds.
- `Properties` = UPROPERTY values that differ from the class defaults (see §4 for value encoding).
- Package path = file path under Content without extension: `Content/Meshes/SM_Rock.uasset.json` ↔ `/Game/Meshes/SM_Rock`
  (object path `/Game/Meshes/SM_Rock.SM_Rock` is accepted everywhere a package path is).

`<Name>.umap.json` (a level; asset class `World`):
```json
{ "FileVersion": 1, "Class": "World", "Guid": "<32 hex>", "Actors": [ FActorRecord, ... ] }
```
`FActorRecord = { Name, Label?, Class, Folder?, Parent?, ParentComponent?, ParentSocket?, Properties?, Components?: { [SubobjectName]: { Class?, AttachParent?, Properties? } } }`
(`Class` on a component record only for components added to this instance; default subobjects — native or Blueprint SCS
nodes — are found by name. Actor-to-actor references inside a level are `{ "$actor": Name }`, component references
`{ "$actor"?: Name, "$component": Name }`, instanced subobjects `{ "$class": Path, ...properties }`.) Records of actors whose
class cannot be resolved are kept verbatim and written back on save. Code: `core/src/Engine/LevelSerialization.ts`.
Optional keys: `Payloads` (binary sidecars next to the level: landscape / reflection / lightmap data) and, on a persistent level,
`StreamingLevels` (its sub-levels, §19).

Blueprint assets (`Class: "Blueprint"`) store `ParentClass` (class ref), `SimpleConstructionScript: { Name, Class, Parent?, Properties? }[]`,
`ClassDefaults` (delta vs the parent CDO) and `ComponentOverrides` (inherited component name → delta); the generated class is
`<AssetName>_C` (core/src/AssetRegistry/Blueprint.ts). FileVersion 2 adds `NewVariables`, `UbergraphPages`, `FunctionGraphs`
(incl. `UserConstructionScript`), `MacroGraphs` / `EventDispatchers` (reserved) — format in §9; version 1 files load unchanged
(an empty Event Graph and Construction Script are added in memory). A class may declare its own asset format version
(`static AssetFileVersion`, used by `SerializeAsset` / asset creation).

### References **(contract)**
A serialized reference to an asset is ONE string:
- a GUID (32 lowercase hex) — what the editor writes for project assets (survives rename / move), or
- a path: `/Game/Folder/Name`, `/<Plugin>/Folder/Name`, `/Engine/BasicShapes/Cube` (engine built-ins have no file).
Class references: `/Script/Engine.StaticMeshActor`, `/Script/<Module>.MyActor` (resolved by the name after the dot — class names
are unique engine-wide, like UE) or a Blueprint asset reference (GUID or `/Game/BP/BP_Door`, optional `.BP_Door_C` suffix).
The build decides what ships by following these strings (GUIDs and `/Game/...` paths found in levels, assets, Config and Source).

### Asset registry JSON **(contract)** — served by the dev server, emitted by builds as `AssetRegistry.json`
```ts
interface FAssetRegistryJson { Assets: FAssetDataJson[] }
interface FAssetDataJson {
  Guid: string;            // from the file
  PackagePath: string;     // "/Game/Meshes/SM_Rock"
  Class: string;           // "StaticMesh" | "World" | ...
  File: string;            // URL path relative to the site root: "Content/Meshes/SM_Rock.uasset.json"
  Payload?: string;        // URL path of the payload: "Content/Meshes/SM_Rock.glb"
  MTime?: number;          // editor only (asset file mtime, ms); PayloadMTime likewise
  PayloadMTime?: number;
  Json?: unknown;          // the full asset JSON — for every asset EXCEPT levels (levels are fetched on demand)
}
```
All non-level assets are therefore constructible synchronously (`LoadObject`), like UE; only payloads and levels are async.

## 3. Server, CLI, Vite plugin (`packages/editor/server`, `packages/runtime/vite`, `scripts/undot.mjs`)

- `node scripts/undot.mjs editor [project]` — no project: the **Project Browser**. Env: `UNDOT_PORT` (default **5270**),
  `UNDOT_NO_OPEN=1`, `UNDOT_HOME` (state dir, default `~/.undot`, holds `projects.json` = recent projects).
- `node scripts/undot.mjs build [project] [--target web] [--out dir] [--set k=v]` → `<Project>/Saved/StagedBuilds/Web`.
- `node scripts/undot.mjs create <path> [--template Blank|FirstPerson|ThirdPerson|TopDown|SideScroller2D]`.
- Project API routes under `/__undot/api/*`, Project Browser under `/__undot/browser/*`: see `docs/ai/server-api.md`.
  The typed client is `packages/editor/src/server/client.ts` (the React side never calls `fetch` on those routes directly).
- Dev server serves `/Content/*`, `/Plugins/*/Content/*`, `/Config/*`, `/<Name>.uproject` from the project (no-cache).
- Virtual modules (runtime/vite/undotProjectPlugin.ts):
  - `virtual:undot/project-source` — imports every `Source/**/*.ts(x)` and `Plugins/*/Source/**` file and registers it:
    ```js
    import { FSourceModules } from '@undot/core';
    import * as m0 from '<abs>/Source/MyGame/MyActor.ts';
    FSourceModules.Begin();
    FSourceModules.Register('MyGame', 'Source/MyGame/MyActor.ts', m0);   // (ModuleName, projectRelativeFile, exports)
    FSourceModules.End();
    export const SourceFiles = ['Source/MyGame/MyActor.ts'];
    if (import.meta.hot) import.meta.hot.accept();   // self-accepting: a changed file re-runs this module = Live Coding
    ```
  - `virtual:undot/project` — `export const Project = { Name, UProject, Config: { Engine, Game, Input, Editor } (parsed ini), Dev: boolean }`.
- `EDITOR` is a compile-time global (`define`): `true` in the editor, `false` in game builds (`WITH_EDITOR` role).
- Build targets: `runtime/vite/buildTargets.ts` registry (`web` built in; plugins add theirs via `.uplugin` `"BuildTargets": "Build/index.ts"`).
  `runtime/vite/buildPlan.ts` follows references from the maps to ship (GameDefaultMap + `+MapsToCook`, `+DirectoriesToAlwaysCook`,
  GUIDs / `/Game/...` literals in Source) and writes `<Project>/Saved/BuildReport.json` (never shipped). Builds embed the JSON of
  every non-level asset in `AssetRegistry.json`; only levels and payload files are copied as files.

## 4. Core runtime (`packages/core`) — full surface in [api/](api/README.md)

### Reflection
`@UCLASS(opts)` registers a class in `UClass` registry under its UE name (TS name minus the `A`/`U` prefix; unique engine-wide).
`@UPROPERTY(opts)` marks a field as reflected: only UPROPERTYs are serialized, shown in Details and exposed to Blueprints
(Get / Set nodes; §9). `@UFUNCTION({ BlueprintCallable | BlueprintPure, Params, Returns, ... })` exposes a method (or a static
method of a `UBlueprintFunctionLibrary`) as a Blueprint node — the signature is a string (§9).
The type comes from the default value (number → float, boolean, string, FVector, FRotator, FLinearColor, ...) or from `Type:`
(`'int'`, `TArray('float')`, `TObjectPtr(UStaticMesh)`, `TSubclassOf(APawn)`, `TSoftObjectPtr(UTexture2D)`, `TEnum(EMyEnum)`, a USTRUCT class...).
Every class has a **CDO** (`UClass.GetDefaultObject()`): values equal to the CDO's are not saved (delta serialization) and the
Details panel shows the reset arrow when a value differs from it.

### Objects
`UObject` (Name, Outer, GetClass, IsA) → `AActor` (owns `UActorComponent`s; `RootComponent: USceneComponent` gives its transform) /
`UActorComponent` → `USceneComponent` (attachment tree, relative TRS, cached `ComponentToWorld` with dirty flags) →
`UPrimitiveComponent` (rendering + collision) → `UMeshComponent` → `UStaticMeshComponent`, shapes, ...
Actor constructors are parameterless and create default subobjects (`CreateDefaultSubobject(Class, 'Name')`, `SetupAttachment`).

Lifecycle: constructor → (properties loaded) → `OnConstruction(Transform)` → `PreInitializeComponents` → components
`InitializeComponent` → `PostInitializeComponents` → `BeginPlay` (when the world plays) → `Tick(DeltaSeconds)` → `EndPlay(Reason)`.
Tick groups: `TG_PrePhysics` → physics step → `TG_PostPhysics` → timers → `TG_PostUpdateWork`. Ticking is opt-in
(`PrimaryActorTick.bCanEverTick = true`); the world keeps per-group lists (no world scans per frame).

### Rendering hook **(contract)** — `core/src/Engine/SceneInterface.ts`
```ts
interface FSceneInterface {            // implemented by the render backend, one per UWorld (UWorld.Scene)
  AddComponent(c: USceneComponent): void;      // on RegisterComponent
  RemoveComponent(c: USceneComponent): void;   // on UnregisterComponent
  MarkTransformDirty(c: USceneComponent): void;   // world transform changed (called once until the backend clears c._bRenderTransformDirty)
  MarkStateDirty(c: USceneComponent): void;       // properties changed (MarkRenderStateDirty)
}
```
The backend maps component classes to proxies through `RegisterSceneProxy(ComponentClass, factory)` (extension point).

### Materials and the material graph **(contract)** — `core/src/Assets/Material*.ts`, `render-playcanvas/src/MaterialShader.ts`
- **Asset format** (`Class: "Material"`): `MaterialGraphVersion` (int UPROPERTY, CDO 0) selects the kind. **0 / absent = phase-1
  parameter material** (files written before the graph, engine materials): `BaseColor`, `BaseColorTexture`, `Metallic`, `Roughness`,
  `ORMTexture`, `NormalTexture`, `EmissiveColor`… are rendered exactly as in phase 1 and each is a parameter of that name.
  **≥ 1 = graph material** (what the editor creates): `Expressions` = instanced `UMaterialExpression*` subobjects saved inline
  (`{ "$class": "/Script/Engine.MaterialExpressionMultiply", "MaterialExpressionGuid": "<32 hex>", "MaterialExpressionEditorX/Y", ...delta }`),
  `Connections` = `{ OutputExpression: guid, OutputIndex, InputExpression: guid | '' (main node), InputName: pin name }`, `EditorX/Y`
  = main node position; the phase-1 properties are hidden. Graph format changes bump `MATERIAL_GRAPH_VERSION` and migrate in
  `UMaterial.PostLoad`. `ConvertToMaterialGraph()` (Material Editor banner) rebuilds a phase-1 material as a graph whose parameters
  keep the old names (instances keep working). Instances add `StaticSwitchParameterValues` (`{ ParameterName, Value }`).
- **Expressions** (`MaterialExpressions.ts`, UE class / pin / property names): pins from `GetInputs()` (`{ Name, DisplayName?, ConstProperty? }`)
  and `GetOutputs()` (`{ Name, Mask? }` — e.g. TextureSample `RGB, R, G, B, A, RGBA`); `Compile(Compiler, OutputIndex)` returns a typed
  GLSL chunk; `static MenuCategories` / `Keywords` feed the palette. Editing an expression's property calls its material's `_MarkChanged`.
- **Compiler** (`MaterialCompiler.ts`, pure TS, Node-testable): `CompileMaterialGraph({ Expressions, Connections, BlendMode, ShadingModel },
  StaticSwitches, Key) → FMaterialCompileResult { Key, CodeHash, bSuccess, Errors: { ExpressionGuid | null, Input?, Message }[],
  Parameters: { Name, Kind: Scalar | Vector | Texture | StaticSwitch, Group, SortPriority, Default, ExpressionGuid, SliderMin/Max }[]
  (every parameter expression of the graph), Uniforms: { Name: ud_P<n> | ud_T<n>, Type: float | vec4 | sampler2D, Parameter? | Texture? }[],
  UniformCode, DeclarationCode, PixelCode (void ud_EvaluatePixel()), OpacityCode (void ud_EvaluateOpacity()), VertexCode (vec3
  ud_EvaluateWPO(), UE cm), ConnectedInputs, Usage, Stats }`. Types are float1–4 with UE's rules (float broadcasts, wider values are
  truncated into narrower inputs, other mismatches are errors), constants fold, a cycle / missing input / sampler type mismatch is an
  error on the node. Inputs disabled by the blend mode / shading model (`IsMaterialInputEnabled`, UE's greyed pins) are not compiled.
  The generated GLSL only calls the **platform interface**, in UE space: `ud_UV0/1()`, `ud_Time` / `ud_RealTime` (uniforms),
  `ud_WorldPosition()` (cm), `ud_VertexNormalWS()`, `ud_CameraVector()` (orthographic views: the view direction for every pixel, like UE — uniform `ud_OrthoViewDir` set in Backend.ConfigureCamera), `ud_VertexColor()`, `ud_PixelDepth()` (cm).
  (+ the object / view / tangent / screen / scene depth built-ins below)
  `ud_PerInstanceCustomData(Index, Default)` (Per Instance Custom Data expressions: per-instance floats of Instanced Static Mesh draws —
  instance attributes ATTR9 / ATTR10 declared only by materials that use them, `ud_NumCustomData` per mesh instance; render-backend.md
  "Instancing"). ISM / HISM instances serialize as `PerInstanceSMData: [{ Transform }]` + `NumCustomDataFloats` + flat
  `PerInstanceSMCustomData` (component properties, delta like any UPROPERTY).
- **Resolve** (renderer contract): `FResolvedMaterial.Graph = { Compiled, Values (parameter name → number | FLinearColor | UTexture),
  StaticSwitches } | null`. `UMaterial.GetCompiledMaterial(Switches, Blend, Shading)` caches results by **key = hash(Expressions +
  Connections JSON) | blend | shading | overridden static switches**: instances with the same switches share one result object (and one
  GPU program); value overrides never recompile. `GetParameterInfos()`, `Get*ParameterValue`, `GetStaticSwitchParameterValue` work on both kinds.
- **Renderer** (`MaterialShader.ts`): a successful graph becomes chunk overrides of the material's `pc.StandardMaterial` (see the file header
  for the list: frontend getters + `udMaterialPS` prepended to `stdFrontEndPS`, WPO inserted after `modelMatrix * localPos` in
  `transformVS` so skinning / instancing stay PlayCanvas' own, own varyings `ud_vUv0/1`, `ud_vNormalW`, `ud_vColor`). Chunk sets are cached
  per compiled result + blend / shading; PlayCanvas caches programs by chunk content. `FMaterialCache` sets the parameter / texture
  uniforms (1×1 placeholders while textures load), `ud_Time` = world time in game worlds and real time in editor / preview worlds, and
  draws `DefaultMaterial` when compilation failed (like UE). Builds ship the graph in the asset JSON and compile it at load (≈ 1 ms per
  material; the compiler is part of `@undot/core`), so editor, PIE and builds run the same code path.
- **No build-time "cooking"** (measured 2026-11): compiling the 9 graph materials of a template to GLSL costs 10 ms cold / 2.7 ms warm in
  Node (0.3 ms per material), while the first draw of 6 new graph materials costs ≈ 730 ms of WebGL program compile / link (SwiftShader and
  D3D11 alike; cached draws 8 ms). WebGL has no program binaries, so a GLSL cache in the build would save < 1 % of the warm-up and grow every
  material file; the browser's own shader cache already hits on repeat visits (the generated GLSL is deterministic). What would help is
  warming programs during the loading screen — not done yet.
- **Material functions** (`MaterialFunction.ts`, asset `Class: "MaterialFunction"`): `Description`, `bExposeToLibrary`,
  `LibraryCategoriesText`, and a graph in the same format as a graph material (`Expressions` + `Connections`, no main node — every wire has
  an `InputExpression`). `UMaterialExpressionFunctionInput` (`InputName` = the call node's pin name, `InputType` FunctionInput_Scalar /
  Vector2–4 / Texture2D, `PreviewValue`, Preview pin, `bUsePreviewValueAsDefault`, `SortPriority`), `UMaterialExpressionFunctionOutput`
  (`OutputName`, `SortPriority`; pins ordered by Sort Priority then Y). Call node: `UMaterialExpressionMaterialFunctionCall.MaterialFunction`
  (GUID / engine path); its pins are computed from the function (never stored), links name input pins by Input Name and outputs by index —
  renaming an input / reordering outputs breaks callers' wires (UE keeps ids; documented limitation). **Compilation inlines** the function at
  every call site: `FMaterialCompiler.CallFunction` pushes a scope (own `ByGuid` / `Incoming`, memo prefix `<call guid>/`) and compiles the
  Function Output's input there; a Function Input compiles the caller's wire into the call node in the parent scope (or its preview when
  `bUsePreviewValueAsDefault`, else "Missing function input"), cast to its type. Errors inside a function are reported on the material's call
  node as `(Function MF_A > MF_B) message`; a function already on the scope chain = "Material function recursion". Parameters inside
  functions are material parameters (instances override them). Engine library (`MaterialFunctionLibrary.ts`, `/Engine/Functions/...`):
  CheapContrast, FlattenNormal, BlendAngleCorrectedNormals, WorldAlignedTexture (triplanar via Custom nodes), NormalFromHeightmap.
- **Function edits reach materials like UE's Apply**: materials compile `GetCompileGraph()` — the live graph, or while a Material Function
  editor is open (`_BeginEditing`) a frozen copy (`_Applied`) until `ApplyChanges()` (Apply button, `PreSave` on Save). Material graph
  hashes include `GetCompileDependencyKey()` of every node (function compile hash incl. nested functions, collection layout); dependency
  changes bump `GMaterialDependencyEpoch`, which `UMaterial.GetRenderVersion()` checks (one integer compare per material per frame). Undo in
  the function editor restores the live graph via `PostLoad` without applying. Function previews (`SyncFunctionPreviewMaterial`) and UE's
  "Start Previewing Node" (`SyncNodePreviewMaterial`) are transient unlit materials (`_bFunctionPreview`: top-level Function Inputs read
  their preview values) whose Expressions are the edited graph's own objects + a hidden `UMaterialExpressionFunctionPreview` cast node.
- **Material Parameter Collections** (`MaterialParameterCollection.ts`, asset `Class: "MaterialParameterCollection"`): `ScalarParameters` /
  `VectorParameters` = `{ ParameterName, Id (32 hex, stable across renames), DefaultValue }`. GPU layout like UE: scalars packed 4 per vec4
  slot in order, then one slot per vector; slot uniforms `ud_MPC_<hash of the asset GUID / path>_<slot>` are declared by materials
  (`FMaterialUniform.Collection`) and set per rendered world by the renderer from `GetInstance(World)` (UE's per-world
  `UMaterialParameterCollectionInstance`; PIE starts from the defaults). `UMaterialExpressionCollectionParameter` (`Collection`,
  `ParameterName`, `ParameterId`). Runtime: `UKismetMaterialLibrary.Set/GetScalarParameterValue`, `Set/GetVectorParameterValue`
  (Blueprint nodes; world from the context object) — values never recompile; adding / removing / reordering parameters changes the layout
  (materials recompile, instances reset to defaults).
- **Custom node** (`MaterialCustomExpression.ts`): `Code`, `OutputType` (CMOT_Float1–4), `Inputs: [{ InputName }]` (all must be wired;
  texture objects become `sampler2D` parameters). The code becomes a helper function `ud_Custom_<hash>(inputs)` (deduplicated); code without
  `return` is an expression (`return Type(<code>);`). HLSL-ish code is translated: float/half/int/uint/bool2–4 → vec types, `1.0f` → `1.0`,
  `static const` → `const`, lerp → mix, frac → fract, atan2 → atan, rsqrt → inversesqrt, ddx / ddy → dFdx / dFdy, saturate / fmod (HLSL
  truncation) / log10 → `ud_` helpers, `sincos(x, s, c)`, `Texture2DSample(T, TSampler, UV)` / `T.Sample(S, UV)` → `texture(T, UV)`
  (`SampleLevel` → textureLod). Not translated: matrices / `mul`, implicit int → float, scalar-to-vector initialisation, UE's View /
  Parameters structs. Helpers (`FMaterialCompiler.Helper`) are pure GLSL emitted before both the pixel and the vertex (WPO) code.
- **Texture objects**: chunk type `MCT_Texture2D` (`Code` = sampler uniform); Texture Object / Texture Object Parameter produce them, Texture
  Sample's `TextureObject` pin ("Tex") and Texture2D function inputs consume them; any arithmetic on them is an error.
- **More platform built-ins** (only when used, `FMaterialUsage` flags): `ud_ObjectPositionWS()`, `ud_ObjectRadius()`,
  `ud_LocalToWorldVector` / `ud_WorldToLocalVector`, `ud_WorldToViewVector` / `ud_ViewToWorldVector` (UE view space: X right, Y up, Z
  forward), `ud_TangentToWorldVector` / `ud_WorldToTangentVector` (UV0 tangent frame, pixel only), `ud_ScreenUV()` (0, 0 = top left),
  `ud_PixelPosition()`, `ud_ViewSize()`, `ud_SceneDepth(uv)` and `ud_PixelViewDepth()` (cm along the view axis; translucent / additive
  materials only — UE's rule). Node-level semantics: Noise = UE's MaterialExpressionNoise loop (Simplex / Gradient / Value / Voronoi bases,
  ALU only, no tiling); Depth Fade = Opacity × saturate((SceneDepth − PixelViewDepth) / FadeDistance); Fmod = HLSL fmod (sign of A);
  Round = half away from zero; Actor Position = the drawn component's pivot (lite).

### Physics hook **(contract)** — `core/src/Physics/PhysicsInterface.ts`
`UWorld.PhysicsScene: FPhysicsSceneInterface | null`, created from the registered `FPhysicsProvider` when a world starts playing
(or simulating). Core owns the UE-facing API (collision channels / responses / profiles, `FHitResult`, `FCollisionShape`,
`UWorld.LineTraceSingleByChannel`, sweeps, overlaps, `SetSimulatePhysics`, `AddImpulse`, overlap / hit delegates,
`UCharacterMovementComponent`); the provider only implements bodies, queries and the character sweep. Optional parts of the
contract: constraints (`AddConstraint / RemoveConstraint / MarkConstraintDirty`, the provider installs an `FConstraintAdapter` on
`UPhysicsConstraintComponent._Joint` and breaks joints through `_OnBrokenByPhysics()`), sweep overlaps
(`UpdateOverlaps(Component, SweepFrom, SweepTo)` → `bFromSweep` + SweepResult). Physical materials: component
`PhysMaterialOverride` → body setup `PhysMaterial` → first material's `UMaterial.PhysMaterial` → engine default
(`UPrimitiveComponent.GetPhysicalMaterial`); surface names come from `[/Script/Engine.PhysicsSettings] +PhysicalSurfaces=(Type=SurfaceTypeN,Name="...")`.
Details in [physics.md](physics.md) ("Constraints", "Physical materials", "Characters and physics").

### Source modules / Live Coding
`FSourceModules.Register(Module, File, Exports)` assigns `/Script/<Module>` + the source file to every `@UCLASS` class exported by
the file. Re-registering a class name replaces the class (`UClass.RegistryVersion++`); `FSourceModules.OnReloaded` fires after
`End()` — the editor then re-instances the level (serialize → rebuild with the new classes). A class exported without
`@UCLASS` is registered with default options and a warning, unless a `FSourceModules.ClassRegistrars` hook returns options for
it (plugins with their own base classes: UnityStyle's MonoBehaviour, §15). Engine re-exports are recognised by class identity;
an undecorated project class named like an engine class is renamed by its registrar, else skipped with a warning.
`UClass.Module` / `SourceFile` (forms: `Source/<Module>/…`, `Plugins/<P>/Source/…`, `Engine/Plugins/<P>/Source/…`) are what the
Content Browser's TypeScript Classes view and "Open X.ts" read (§5).

### Gameplay framework, input, audio
Importing core installs `UWorld.GameFramework` hooks: `World.StartPlay({ GameInstance, bSpawnPlayer })` → game mode class
(World Settings override → `GlobalDefaultGameMode` → `AGameModeBase`) → `InitGame` → game state → login (controller,
player state, HUD, camera manager, default pawn at a PlayerStart or an auto-possessed placed pawn) → `StartPlay` → BeginPlay.
Hosts feed input to the first player controller and render `PlayerCameraManager.GetCameraCacheView()` — the full host
contract is in [gameplay-framework.md](gameplay-framework.md) §2–4 (implemented once in `runtime/src/GameViewportClient.ts`).

### Input pipeline: devices → FKey → mappings / Enhanced Input; touch interface
```
keyboard / mouse (DOM) ─┐
gamepads (Gamepad API) ─┼─ runtime/src/Input/WebGamepads.ts → core FGamepadInputRouter (ids, send-on-change, stick buttons)
fingers (pointer events)┤   runtime/src/Input/ViewportTouchInput.ts → PC.VirtualJoystick first (UTouchInterface controls)
                        │                                          └ else PC.InputTouch(Finger, Began|Moved|Ended, px)
virtual joysticks ──────┘   FVirtualJoystick.Tick → InputAxis(Gamepad_LeftX…) / InputKey(Gamepad_FaceButton_Bottom…)
          ▼ APlayerController.InputKey / InputAxis / InputTouch (buffered)
UPlayerInput.ProcessInputStack (controller tick, TG_PrePhysics): BeginFrame (pending → frame, Axis Config dead zone /
sensitivity per 1D key, paired 2D keys, pinch delta) → click / touch actor events (trace) → Enhanced Input (contexts by
priority, mapping modifiers / triggers, action modifiers / triggers) → input stack bindings (Enhanced, legacy, BindTouch)
```
- Keys are interned `FKey`s (`Input/Keys.ts`): keyboard by `KeyboardEvent.code`, mouse, gamepad (W3C standard mapping), `Touch1..10`,
  `Gesture_Pinch`. Analog keys are absolute (sticks, triggers) or per-frame deltas (`EKeyFlags.Delta`: mouse, wheel, pinch).
- **Touch interface** (`Input/TouchInterface.ts`, contract: asset class `TouchInterface`, `Controls: FTouchInputControl[]` with
  `Image1` / `Image2` (Texture2D refs; engine `/Engine/MobileResources/HUD/VirtualJoystick_Thumb | _Background | _Button` are
  procedural — the DOM layer generates them), `Center` / `VisualSize` / `ThumbSize` / `InteractionSize` / `InputScale` (FVector2D, UE
  units: ≤ 1 relative to the safe area, > 1 = px of a 1024-wide screen × longest side / 1024, negative = from right / bottom),
  `MainInputKey` / `AltInputKey` (key names), and the opacity / timer fields). A digital MainInputKey = a button. The controller owns
  one `FVirtualJoystick` (`PC.VirtualJoystick`, UE's SVirtualJoystick state machine); hosts lay it out, feed it touches, tick it and
  draw it (`runtime/src/Input/TouchInterfaceLayer.ts`: DOM over the canvas, below the UMG layer, `pointer-events: none`).
- Settings (`DefaultInput.ini [/Script/Engine.InputSettings]`): `DefaultTouchInterface` (default UE's
  `/Engine/MobileResources/HUD/DefaultVirtualJoysticks.DefaultVirtualJoysticks`, `None`), `bAlwaysShowTouchInterface`,
  `bUseMouseForTouch`, `+AxisConfig=(AxisKeyName=…,AxisProperties=(DeadZone,Sensitivity,Exponent,bInvert))`. The touch UI shows
  when a setting asks, on touch-first devices (`(pointer: coarse)`), after the first real touch, or in the editor's Mobile Preview
  (`FGameViewportClient` options `bUseMouseForTouch` / `bShowTouchInterface`; `PlaySession` target `MobilePreview`, devices in
  `editor/MobilePreview.ts`). Editor: Project Settings ▸ Input (`panels/InputSettings.tsx`), asset type "Touch Interface Setup".

### Splines (`core/src/Components/SplineComponent.ts`, editor `viewport/SplineVisualizer.ts`) **(contract)**
UE's `USplineComponent`: `SplineCurves` (`FSplineCurves`) = three `FInterpCurve*` keyed by the input key (0..n-1, renumbered on
add / remove): `Position` (FVector, local cm), `Rotation` (FQuat, local; up = Q × `DefaultUpVector`), `Scale`; each key
`{ InVal, OutVal, ArriveTangent, LeaveTangent, InterpMode: 'CIM_CurveAuto' | 'CIM_CurveAutoClamped' | 'CIM_CurveUser' |
'CIM_CurveBreak' | 'CIM_Linear' | 'CIM_Constant' }` (users see `ESplinePointType` Curve / CurveClamped / CurveCustomTangent / Linear /
Constant). Saved as a normal UPROPERTY delta (a default 2-point spline saves nothing); `bClosedLoop`, `ReparamStepsPerSegment`
(10), `Duration`, `bStationaryEndpoints`, `DefaultUpVector`, editor colours. Segments are cubic Hermite with tangents × key span;
`UpdateSpline()` (OnRegister / PostLoad / PostEditChangeProperty / every API edit with `bUpdateSpline`) = loop key (last + 1),
UE `AutoSetTangents(0)` (Catmull-Rom, open ends `Next − This`, zero with stationary endpoints, clamped keys flat at extremes) and
the transient reparam table (distance → key, `ReparamStepsPerSegment` samples / segment, lengths by 5-point Gauss-Legendre ×
component scale at that time). Queries rebuild lazily when the points arrays were replaced (undo / load): code mutating keys in
place must call `UpdateSpline()`. API = UE names with `ESplineCoordinateSpace` Local / World: `Get{Location,Tangent,Direction,
Rotation,Quaternion,UpVector,RightVector,Roll,Scale,Transform}At{SplineInputKey,DistanceAlongSpline,SplinePoint,Time}`,
`GetSplineLength`, `GetInputKeyValueAtDistanceAlongSpline`, `GetDistanceAlongSplineAt{SplinePoint,SplineInputKey,Location}`,
`Find*ClosestToWorldLocation` (coarse samples + Newton per segment), `AddSplinePoint[AtIndex]`, `AddPoint(FSplinePoint)`,
`RemoveSplinePoint`, `SetSplinePoints`, `Set{Location,Tangent(s),Rotation,Scale}AtSplinePoint`, `SetSplinePointType`,
`SetClosedLoop`. Rotation keys are slerped (UE uses Squad). Exact Bezier import: Hermite tangent = 3 × Bezier handle offset
(`SetTangentsAtSplinePoint`, mode CurveCustomTangent). `bDrawDebug` is stored but game views don't draw it (no debug proxy yet).
Editor: the spline component visualizer draws every spline (selected colour on selected actors, points + tangent handles of
the selected key, `SPLINE_TANGENT_SCALE` 0.5 like UE) and edits through the component visualizer *editing* extension
(`RegisterComponentVisualizerEditing`, `GComponentVisManager`, §5 / viewport.md).

## 5. Editor (`packages/editor/src`)
Singleton `GEditor` (`editor/EditorEngine.ts`, also `window.GEditor`) implements both bridges of `contracts.ts`
(`FViewportBridge` for the viewport, `FContentBridge` for the content module): editor world (`EWorldType.Editor`, no physics
scene), level open / new / save / save-as, selection (actors + one component), transactions (`Transactions.ts`: per-actor JSON
records before / after, restored incrementally; asset transactions snapshot asset properties; nothing recorded while playing),
actor ops, PIE / Simulate / New Window (`PlaySession.tsx`: `DuplicateWorld` → `FPhysicsModule.EnsureReady()` → `StartPlay`; the
editor's frame loop ticks the play world; possessed PIE renders through `FGameViewportClient` created by the viewport),
Live Coding (`LiveCoding.ts`: `FSourceModules.OnReloaded` → re-instance actors of replaced classes; `UBlueprint.OnCompiled` →
re-instance Blueprint actors), dirty tracking and Save All.
- The shell (layout/) asks for tabs / drawers / windows through `editor/Shell.ts` hooks, so engine code never imports React panels.
- Commands (`commands/`) have ids, labels, icons and UE default chords; one window keydown listener dispatches them, skipping
  text inputs, open popups and keys the viewport already handled.
- Registries: actor factories (`editor/ActorFactories.ts`), asset types (`content/AssetTypeRegistry.ts`), details customizations
  (`details/registry.ts`), scene proxies (render backend), commands.
- Look: `styles/theme.css` (UE5 Slate dark tokens `--ue-*`); every widget uses those tokens (`ue-*` classes in ui/, `dt-*` in details/).
- The Project Browser is a separate app (`src/browser`, `UNDOT_BROWSER=1`); `launcher.ts` restarts the dev server on the same port
  to switch between it and a project.
- **Groups** (UE's AGroupActor, core `Engine/GroupActor.ts`, editor ops `editor/GroupActors.ts`): a group actor stores its members
  as `$actor` references (`GroupActors`, nested groups in `SubGroups`, `bLocked`); members are never attached to it. It sits at
  the centre of its members' bounds (`CenterGroupLocation`, re-run from `NotifyActorsMoved` inside the drag's transaction).
  `GEditor.SelectActors` expands picks with `ExpandSelectionForGroups` (outermost locked group → all members + the group actor
  last, so the gizmo pivots on it; child actors resolve to their parent) — only when the world has a group or a child actor
  was picked. Ctrl+G / Shift+G / Groups ▸ Lock, Unlock, Add to / Remove from Group are transactions; deletions prune empty groups.
  Brackets are drawn by `RegisterActorVisualizer` (viewport/ComponentVisualizers.ts, actor-level visualizers; `bHideBillboard`).
  In game worlds group actors do nothing.
- **Convert Actors to Blueprint** (`editor/ConvertToBlueprint.ts` = pure data, `panels/ConvertToBlueprintDialog.tsx` = UE's
  "Create Blueprint From Selection" window): Harvest Components (component deltas from their class defaults; one actor = its
  root becomes the Blueprint root; several = a `DefaultSceneRoot` at the last selected actor's location, actor roots under it
  with pivot-relative transforms, named after the actor labels), Subclass (parent = the actor's class, actor / native component
  deltas → `ClassDefaults` / `ComponentOverrides`, instance components → SCS nodes) and Child Actors (`UChildActorComponent` per
  actor with `ChildActorClass` + `ChildActorTemplate` = the actor's level record minus the root transform). Level references are
  dropped, asset references kept. The asset is written + compiled, the actors replaced by one instance in one transaction, the
  Blueprint editor opens. `UChildActorComponent` (core `Components/ChildActorComponent.ts`) spawns its transient child at register
  and destroys it at unregister; children are never saved (`GetChildActorParentComponent`).
- **TypeScript Classes in the Content Browser** (UE's "C++ Classes", `content/SourceClasses.ts`, details in
  [content-browser.md](content-browser.md) "TypeScript Classes"): virtual roots `/Classes_Game` / `/Classes_<Plugin>` built from
  `UClass.Module` / `SourceFile` (set by `FSourceModules.Register`; no parser, no server listing) and refreshed on
  `FSourceModules.OnReloaded`. Open Source File = `/open-in-editor?file=&symbol=` (the server finds the `class <Name>` line;
  engine plugin files are `Engine/Plugins/<P>/…` paths) with Editor Preferences ▸ General ▸ Source Code ▸ Source Code Editor
  (`client.setSourceCodeEditor`, a fixed list; `UNDOT_CODE_EDITOR` wins). Class tiles drag as `{ type: 'class', data: { ClassRef } }`
  — viewport (concrete actors), `TSubclassOf` slots and Blueprint pin type selectors accept it. Works unchanged in the hosted editor
  (the agent runs the same route on the project's machine). `@USTRUCT`s / `UENUM`s of Source files are listed too
  (`UScriptStruct` / `UEnum` `Module` + `SourceFile`), and folders of the server's Source tree without classes.
- **Reference Viewer** (`content/ReferenceGraph.ts` + `ReferenceViewer.tsx`, content-browser.md): one-level referencers /
  dependencies of an asset or a TypeScript class / struct / enum — asset JSON / level files / ini mentions (GUID, package path,
  `/Script/<M>.<N>`, pin-type short names) plus reflection (parents, own UPROPERTY types). A nomad tab with the new `Placement:
  'Center'` (a tab in the viewport's group).

### 5.1 Node graph component **(contract)** — `editor/src/graph/` (import from `'../graph'`)
UE's SGraphEditor + UEdGraphSchema, shared by the Blueprint, Material, Niagara and Anim Blueprint editors.
- **Data** (`types.ts`, stored by the owner, treated as immutable): `FGraphData = { Nodes: FGraphNodeData[]; Links: FGraphLinkData[] }`,
  `FGraphNodeData = { Id (32 hex), Type (schema key), X, Y (graph units = px at 1:1), Data? (type-specific JSON), Defaults? (input pin
  id → JSON value), Comment? (node bubble), bAdvancedExpanded? }`, `FGraphLinkData = { FromNode, FromPin, ToNode, ToPin }` (output →
  input). Pins are NOT stored: the schema computes them per node; links name pins by their stable `Id`. Built-in node types handled
  by the canvas: `Comment` (`Data: { Text, Width, Height, Color?: [r,g,b,a] linear, FontSize? }`) and `Knot` (reroute; pins
  `InputPin` / `OutputPin`, type = the first typed pin upstream, else downstream, else wildcard).
- **Schema** (`FGraphSchema`): `Id` (clipboard tag), `Watermark`, `GetNodeInfo(Node, Graph) → { Title, Subtitle?, Kind ('Event' red,
  'Function' blue, 'Pure' green, 'Macro' / 'FlowControl' grey, 'Cast' teal, 'Entry' / 'Result' purple, 'Struct', 'Spawn', 'Timeline' or
  any string with TitleColor), Icon?, Shape? ('default' | 'compact' (CompactTitle, math operators) | 'variable' (getter pill)), Pins:
  FGraphPinInfo[], bLatent?, bCanDelete? / bCanDuplicate?, bCanAddPin? }`, `GetPinColor(FPinType)`, `CanConnect(Graph, A, B) →
  { Response: 'Allow' | 'Disallow' | 'BreakOthersA' | 'BreakOthersB' | 'BreakOthersAB' | 'Conversion', Message }` (A = drag source;
  same-node / same-direction pairs are refused before), optional `Connect(Graph, Out, In)` (e.g. insert conversion nodes),
  `GetActions({ Graph, FromPin, bContextSensitive, SelectedNodes }) → FGraphAction[]` (`{ Id, Category: 'A|B', Name, Keywords?, Icon?,
  Create(At) → FGraphNodeData[] }`; the first created node is auto-wired to the drag-source pin), optional `GetPinEditor(Node, Pin)
  → FPinEditorSpec` (`bool | float | int | text | vector | rotator | vector2d | color | select | custom`; values: vectors `[x,y,z]`,
  rotators `[Pitch,Yaw,Roll]` shown X=Roll Y=Pitch Z=Yaw, colours `[r,g,b,a]`), `GetNodeMenu` / `GetPinMenu`, `AddPin`,
  `OnNodeDoubleClick`, `OnPaste` (fix-ups of pasted nodes).
- **FPinType** = UE's FEdGraphPinType: `{ Category, SubCategory?, SubCategoryObject?, Container?: 'Array' | 'Set' | 'Map', bIsReference? }`;
  `Category: 'exec'` = execution pin (white arrow, thick white wire), `'wildcard'` adapts, `'delegate'` = square pin.
- **Component**: `<GraphEditor Graph Schema onChange(Next, Description) ViewId? ReadOnly? onSelectionChange? Messages? (node id →
  { Severity, Text } badge) ActiveLinks? / ActiveNodes? (debug highlight, LinkKey) MenuTitle? DropTarget? EmptyText? handleRef />`.
  `onChange` fires once per committed edit (drags commit on release) — the owner records one undo step and stores Next.
  Handle: `FocusNode(Id)`, `FrameAll()`, `Get/SetSelection`, `GetViewCenter()`, `ClientToGraph(x, y)`, `OpenActionMenu(x, y)`, `GetElement()`.
- **Input** (UE defaults): RMB / MMB drag pan, wheel zoom to cursor (UE's 19 zoom levels, max 1:1 unless Ctrl), LMB marquee
  (Shift add, Ctrl remove), node drag (16-unit grid snap; comments carry the nodes inside), pin drag → wire (drop on empty space =
  context-sensitive action menu), Ctrl+drag a linked pin moves its wires, Alt+click breaks links, double-click a wire = reroute,
  RMB click = action menu / node menu / pin menu, Delete, Ctrl+C / X / V (clipboard text = JSON tagged with the schema Id),
  Ctrl+D, Ctrl+A, C = comment around the selection, Shift+W/A/S/D align, Home = zoom to fit.
- **Pure helpers** (`ops.ts`, Node-testable): `TryConnect`, `CanConnectPins`, `FindAutoWirePin`, `RemoveNodes`, `MoveNodes`,
  `CopyNodes` / `PasteNodes` / `ClipboardToText` / `ClipboardFromText`, `InsertKnot`, `MakeCommentNode`, `GetNodeInfo` (schema +
  built-ins, cached), `ResolvePin`, `FindOrphanLinks`, `SetPinDefault`, `UpdateNode`, `NewNodeId`.
- Dev page: `packages/editor/graph.html` (demo schema in `src/dev/graph-dev.tsx`); e2e `node scripts/e2e/graph/component.mjs
  http://localhost:<port>/graph.html <outDir>`; unit tests `packages/editor/tests/graph.test.ts`.

## 6. Game player (`packages/runtime/src`)
`main.ts` → `UGameEngine.Start({ Project, Canvas })`: `GConfig.SetConfig(Project.Config)` → asset registry (`./AssetRegistry.json`
in builds, the API route in dev) → project Source (`virtual:undot/project-source`) → `FPlayCanvasBackend` on `#GameViewport` →
physics → `GameDefaultMap` (`LoadLevel`) → wait for payloads (loading screen) → `StartPlay` → RAF loop (delta clamped to 0.1 s)
through `FGameViewportClient`. Travel (`OpenLevel`) and quit handlers installed on the game instance; WebAudio device unlocked on
the first gesture; `window.__undot` = `{ Engine, World(), PC(), Pawn() }` for tests.

## 7. Templates
`templates/<Id>/` = a complete project (`Template.json` = `{ Id, Name, Description, Category, SortKey, Icon }`, `Thumbnail.png`).
`create` copies it, renames the `.uproject` / primary module (`Source/<Template>` → `Source/<Name>`, `/Script/<Template>.` refs)
and writes `tsconfig.json` with paths to the engine. Content / Config are generated by `templates/.generator/run.mjs`.

## 8. Import conversion (FBX / OBJ / TGA / HDR) — `packages/runtime/vite/import`
The runtime loads only glTF (meshes), browser-decodable images and Radiance `.hdr`. Everything else is converted at import
time in Node by the editor server (`editor/server/importApi.ts`, routes in server-api.md) or the CLI (`undot convert`):
- `ModelConvert.ts` — three.js' `FBXLoader` / `OBJLoader` + `MTLLoader` run in Node with the stubs PiaEngine uses
  (`window` / `self` = globalThis, `ProgressEvent`, `FileReader` for `GLTFExporter`'s GLB output; `TextureLoader.load` only
  records the URL in `texture.userData.__src`). Conversions are serialized (the globals are shared). Materials become
  `MeshStandardMaterial` (Phong shininess → roughness, colours back to the file's linear values), textures are stripped
  before `GLTFExporter` (it needs a canvas) and injected into the GLB afterwards (`InjectImages`: data / blob URLs or sidecar
  files; TGA / BMP decoded to PNG); UVs are flipped to glTF's top-left origin since the image bytes are not flipped.
- **Axes / units**: `FbxHeader.ts` reads GlobalSettings (Up / Front / Coord axis + sign, UnitScaleFactor = cm per unit) from
  binary or ASCII FBX and patches `UpAxis` to 1 so FBXLoader's own partial Z-up fix stays off. A root node `RootNode` gets
  `rows(coord, up, front)` (file → glTF convention: Y up, models face +Z) × unit / 100 (→ metres); then the usual glTF → UE
  mapping (§1) applies, so a model faces UE +Y like UE's FBX import. Convert Scene off = the file is taken in UE's own FBX
  system (Z up, front −Y); Force Front X Axis = +90° about glTF Y (faces UE +X); Convert Scene Unit off = values are cm.
  OBJ: Y up, cm. Left-handed systems give a mirrored root (warning).
- Skins: FBXLoader makes one Bone per skin for the same joint — `MergeDuplicateBones` re-points skeletons to the outer copy;
  takes without curves are dropped; a file whose takes FBXLoader cannot parse is re-read with `AnimationCurve` renamed
  (no animations, warning). Static import of a skinned file freezes meshes at their bind matrix.
- Combine Meshes off → one GLB per mesh (world transform kept). Normals: `mergeVertices` (indexed), recomputed on
  ComputeNormals or when missing; tangents on ImportNormalsAndTangents.
- `TextureConvert.ts` + `core/Assets/ImageCodecs.ts` (pure: TGA, BMP, RGBE read / write, half floats, tonemap) + `Png.ts`
  (zlib): TGA / BMP → PNG, HDR → normalised `.hdr`, EXR (three's `EXRLoader`) → `.hdr`, tonemapped previews.
- Sources stay next to their assets (`ImportData` of the asset file, §2 / content-browser.md); builds never ship them
  (they are not payloads), strip `ImportData` from the shipped registry and warn when a source is newer than its import.

## 9. Blueprint visual scripting **(contract)** — `core/src/Kismet`, `editor/src/content/blueprint`
Blueprint graphs are data in the Blueprint asset; core compiles them to closures installed on the generated class (no
`eval`: editor, Node tests and game builds run the same code). Builds ship the Blueprint JSON in `AssetRegistry.json` and
compile it at load; references inside graphs (pin defaults, input actions, cast targets) are GUID / path strings, so
`buildPlan` follows them like any other.

### Asset format (UBlueprint, FileVersion 3; 2 and 1 load unchanged)
- `NewVariables: FBPVariableDescription[]` — `{ VarName, VarGuid, VarType: FEdGraphPinType, DefaultValue?, Category?, ToolTip?,
  bInstanceEditable?, bBlueprintReadOnly?, bExposeOnSpawn?, bPrivate? }`. They become UPROPERTYs of the generated class
  (`EditAnywhere` when instance editable, else `EditDefaultsOnly`; `ExposeOnSpawn`), initialised in `_ConstructInstance`
  before `ClassDefaults`; placed instances save them as deltas like any property.
- `UbergraphPages: FEdGraphJson[]` — `{ Name, Nodes, Links }`, the graph component's `FGraphData` shape (§5.1); the first
  page is `EventGraph`. `FunctionGraphs: FBPFunctionGraph[]` — the same plus `Inputs? / Outputs?: { Name, Type, DefaultValue? }[]`,
  `LocalVariables?`, `bPure?`, `Category?`, `ToolTip?`, `bCallInEditor?`, `InterfaceRef?` (implements that interface's function);
  `UserConstructionScript` is the Construction Script.
- FileVersion 3 (v2 reserved them; old files load with empty lists): `MacroGraphs: FBPMacroGraph[]` = graph + `Inputs? / Outputs?`
  (`FBPParamDescription`, `Type.Category: 'exec'` = execution pins, any number) + `Category?` / `ToolTip?`;
  `EventDispatchers: FBPDelegateDescription[]` = `{ Name, Guid?, Inputs?, Category?, ToolTip? }`; `ImplementedInterfaces:
  { Interface }[]` (a Blueprint Interface asset ref or a native interface name). `UAnimBlueprint` / Widget Blueprints share it (3).
- Class-less Blueprint assets (Kismet/BlueprintAssets.ts, same format): `BlueprintInterface` (function signatures = `FunctionGraphs`
  with an entry node each; Compile only validates, no class) and `BlueprintMacroLibrary` (`ParentClass` = context class, `MacroGraphs`).
- Pin types (`FEdGraphPinType`, UE's): `Category` exec | bool | byte | int | float | string | name | text | enum | struct | object |
  class | softobject | delegate | wildcard; `SubCategoryObject` = struct / enum / class name (a Blueprint class by its generated
  name `BP_X_C`); `Container: 'Array'`. Values (node `Defaults`, `DefaultValue`) use PropertyIO's JSON of
  `PinTypeToPropertyType(t)`: vectors `[x,y,z]`, rotators `[Pitch,Yaw,Roll]`, colours `[r,g,b,a]`, enums by entry name,
  objects / classes by reference string.
- Node `Type` + `Data` (core `K2Nodes.ts`; pins are computed, links name pin ids):
  `Event { EventName }` (native: ReceiveBeginPlay / ReceiveTick / ReceiveEndPlay / ReceiveDestroyed / ReceiveActorBeginOverlap /
  ReceiveActorEndOverlap / ReceiveHit / ReceiveAnyDamage / ReceivePossessed — table `NativeEvents` in `K2Members.ts`; or a
  BlueprintImplementable / NativeEvent UFUNCTION name of the parent), `CustomEvent { CustomFunctionName, Inputs? }` (red delegate
  pin `OutputDelegate`), `InputAction { InputAction: ref }` (exec pins Triggered / Started / Ongoing / Canceled / Completed),
  `FunctionEntry`, `FunctionResult`, `CallFunction { FunctionReference: { MemberParent?, MemberName, bSelfContext? }, WildcardType? }`,
  `VariableGet` / `VariableSet { VariableReference: { MemberName, MemberParent?, MemberGuid?, bSelfContext? }, bLocal? }` (pin id =
  variable name; Set has `Output_Get`), `Self`, `Branch`, `Sequence { NumOutputs }` (`then_<i>`), `ForLoop`, `ForLoopWithBreak`,
  `ForEachLoop` / `ForEachLoopWithBreak { WildcardType }`, `WhileLoop`, `DoOnce`, `DoN`, `FlipFlop`, `Gate`, `IsValidMacro`,
  `Select { IndexType, WildcardType, NumOptions }`, `Delay`, `RetriggerableDelay`, `DynamicCast { TargetType: class ref, bIsPureCast? }`,
  `SpawnActorFromClass` (class in `Defaults.Class`; ExposeOnSpawn properties become pins), `MakeStruct` / `BreakStruct { StructType }`
  (USTRUCTs with UPROPERTYs; math types use the library's Make / Break functions), plus the canvas's `Comment` / `Knot`.
  Exec pins are `execute` / `then` (`else` on Branch), `self` = Target, `ReturnValue` = return value.
- Item 1 "Next" nodes: dispatchers `CallDelegate` / `AddDelegate` (Bind Event to) / `RemoveDelegate` / `ClearDelegate`
  `{ DelegateReference: FMemberReference }` (event pin `Delegate`), `CreateDelegate` (`Defaults.FunctionName`; output `OutputDelegate`),
  `ComponentBoundEvent { ComponentPropertyName, DelegatePropertyName, DelegateOwnerClass? }` (widgets and actor components);
  macros `MacroInstance { MacroGraphReference: { MacroGraph, BlueprintRef? } }`, tunnels `MacroInputs` / `MacroOutputs`,
  `TemporaryVariable { VariableType }` (Local Integer...), `AssignmentStatement { WildcardType }`; interfaces `InterfaceMessage
  { FunctionReference: { MemberParent: interface ref, MemberName } }`, `DoesImplementInterface` (`Defaults.Interface`), and `Event`
  nodes named after an implemented interface function; `SwitchInteger { StartIndex, NumOutputs, bHasDefaultPin }` (pins = numbers),
  `SwitchString` / `SwitchName { PinNames, bIsCaseSensitive?, bHasDefaultPin }` (pins `Case_<i>`), `SwitchEnum { Enum, bHasDefaultPin }`
  (pins = entry names), `MakeArray` / `MakeSet { NumInputs, WildcardType }` (`Item_<i>`), `MakeMap { NumPairs, KeyType, ValueType }`
  (`Key_<i>` / `Value_<i>`), `MapFunction` / `SetFunction { Function, KeyType?, ValueType? }` (tables `MapFunctions` / `SetFunctions`),
  `FormatText` (argument pins from `Defaults.Format` `{Name}`), `GetClassDefaults` (`Defaults.Class`), `DelayUntilNextTick`.
  Any node: `Data.SplitPins: string[]` (Split Struct Pin: members `<Pin>_<Field>`, rotators `_Roll/_Pitch/_Yaw`), CallFunction
  `Data.NumAdditionalInputs` (extra pins C, D... of `CommutativeAssociativeBinaryOperator` UFUNCTIONs: Append, +, *, AND, OR).
  Pin types: `Container: 'Set' | 'Map'` (+ `ValueType` for maps; values are JS `Set` / `Map`, JSON = arrays / `[key, value]` pairs;
  Set / Map variables are Transient), `Category: 'interface'` (`SubCategoryObject` = interface ref).

### Node library from reflection
`@UFUNCTION({ BlueprintCallable | BlueprintPure, Category, Params, Returns, WorldContext, DefaultToSelf, AdvancedDisplay, HidePin,
CompactNodeTitle, Keywords, BlueprintAutocast, DeterminesOutputType })`. `Params` = `'Name: Type = JsonDefault, &OutName: Type'`
(types: bool, int, float, string, name, text, byte, struct names, enum names, class names / `Object`, `class<Actor>`, `Actor[]`,
`delegate`, `*`; resolved lazily by name), `&` = out parameter (a fresh value is passed and read back), `Returns` = `'Type'`
(→ `ReturnValue`) or `'A: float, B: float'` (fields of a returned object). Static methods of `UBlueprintFunctionLibrary`
subclasses (`UKismetSystemLibrary`, `UGameplayStatics`, `UKismetMathLibrary`, `UKismetStringLibrary`, `UKismetArrayLibrary`) have no
Target; member functions get a Target pin defaulting to self when the Blueprint derives from the owner. When the TS method's
parameters are not Blueprint-friendly, add a `K2_` wrapper (`K2_SetActorLocation(NewLocation, bSweep, &SweepHitResult, bTeleport)`;
display names drop `K2_`). Get / Set nodes: UPROPERTYs with BlueprintReadWrite / ReadOnly, plus Details-visible ones (read-only
unless editable). `BlueprintAutocast` functions are the automatic conversion nodes (`Conv_IntToDouble`, `Conv_DoubleToString`…).

### Compiler + VM (`KismetCompiler.ts`)
`UBlueprint.Compile()` registers the class (variables as properties), then `CompileBlueprintGraphs` → `FCompiledBlueprint`
(`Messages`, `Status`, native event overrides, methods, Construction Script, input bindings) → `InstallCompiledBlueprint`:
native events override the engine method (parent first, then the graph), custom events / functions / implementable events become
methods (`Actor.MyFunction(a, b)` works from TypeScript; several outputs return an object), `OnConstruction` runs the
Construction Script, input events bind in `SetupPlayerInputComponent` (pawns) / `SetupInputComponent` (controllers). Each node
compiles to a step returning its continuation; a trampoline runs chains (Sequence / loops run sub-chains; 1,000,000-step and
loop guards). Pure nodes are evaluated on each pull; impure outputs are frame values. The Event Graph keeps one frame per
instance (latent Delay = a timer per node and instance, resumed in that frame); functions get a frame per call. Event Tick
enables ticking only when something is wired to it. Errors carry `{ Severity, Text, Graph, NodeId }`; nodes with errors are not
compiled (the rest runs); runtime errors (Accessed None…) are logged once per node and execution continues.
`UBlueprint.MarkDirtyForCompile()` / `GetStatus()` ('Dirty' until compiled) / `CompileDirtyBlueprints()` (PIE calls it, then
re-instances the editor world). `FBlueprintDebugger.OnExec(BP, Graph, NodeId, LinkKey, Self)` reports execution (the editor
flashes wires). Add a node type: `RegisterK2Node({ Type, GetInfo, Compile, AdoptType?, EventKey?, AllowedIn? })` + an action in
`editor/src/content/blueprint/BlueprintActions.ts` (or a `RegisterBlueprintActionProvider`, like content/blueprint/BlueprintContent.ts).
- **VM** (Kismet/BlueprintVM.ts): `RunChain` = trampoline + per-chain flow stack (`F.Flow`; Sequence / loops push their remaining
  outputs instead of running sub-chains), so a chain can stop between two nodes and continue later. Chains are suspendable only when
  outermost and started by an event / latent resume / timer (`bSuspendable`; function calls never: their caller waits for the result).
- **Macros** (K2Macros.ts): `FGraphCompiler` first expands every `MacroInstance` (`ExpandMacroInstances`): the macro's nodes are copied
  with ids `<instance>:<node>` (nested again inside), tunnels get `Data._Macro / _Instance`, the instance `Data._Entry / _Exit`; exec into
  the instance continues at the Inputs tunnel's output, the Outputs tunnel's exec inputs continue at the instance's outputs, data is
  pulled through the tunnels (`InOf` / `OutOf` of the compile context). Copies have their own `F.State` (per-instance DoOnce / locals).
  Messages / debug flashes of copies point at the instance (`[Macro X] ...`). Library macros resolve nested macros in their library.
  StandardMacros (ForLoop, DoOnce, Gate...) stay native node types (saved assets keep working; the debugger steps over them as one node).
- **Dispatchers / bindable delegates** (BlueprintDelegates.ts): instances get an `FMulticastDelegate` per `EventDispatchers` entry
  (`_ConstructInstance`); engine / TS delegates are exposed with `RegisterBlueprintAssignable(Class | name, [{ Name, Params }])` or the
  `@BlueprintAssignable({ Params })` field decorator (`GetAssignableDelegates(Class)` = dispatchers of Blueprint classes + registered
  + providers such as UMG's widget events). Delegate values are `{ Object, FunctionName }`; Bind is unique per (object, function)
  (`GetDelegateFunction`). Component bound events are bound by the generated class's constructor (`BindComponentBoundEvents`,
  actors) or `UUserWidget.Initialize` (widgets).
- **Interfaces** (BlueprintInterfaces.ts): `ResolveInterface(ref)` (asset GUID / path, or a native name from
  `DeclareBlueprintInterface`), `GetImplementedInterfaces(Class)` (Blueprint chain + `ImplementInterface` / `@UIMPLEMENTS`),
  `ImplementsInterface(obj, ref)`. A message calls `Target[Function]` only when the class implements the interface (outputs = defaults
  otherwise). Interface functions without outputs are `Event` nodes (methods like custom events), with outputs function graphs.
- **Debugger**: `FBlueprintDebugger.bEnabled` (the editor; games leave it off) → `_EnterNode` before each node entered through a wire:
  breakpoints (`SetBreakpoint(BP, Graph, Node, true | false | null)`), Step Into / Over / Out, `CanBreak(Self)` (editor: play world
  only), `OnBreak` / `OnContinue`, `Current` (`{ NodeId, bSuspended, Reason, CallStack }`), `GetPinValue(BP, Graph, Node, Pin)` (last
  frame that ran the graph: stored outputs, evaluated pure outputs / inputs), `FormatDebugValue`. A breakpoint in a non-suspendable
  chain is reported (`bSuspended: false`) and execution continues. Editor glue: editor/BlueprintDebugger.ts (pauses PIE, opens the
  asset, commands Blueprint.Resume / StepInto F11 / StepOver F10 / StepOut Alt+Shift+F11) + content/blueprint/DebugState.ts (watches).

### Editor
`content/editors/BlueprintEditor.tsx` (layout, tabs, edits as asset transactions, compile, results, find, debugging),
`content/blueprint/K2Schema.ts` (`MakeK2Schema` — the FGraphSchema: K2 node infos, UE pin colours, connection rules, conversion
nodes, wildcard adoption, pin editors `GetK2PinEditor`, Promote to Variable), `BlueprintActions.ts` (`GetBlueprintActions`: the
action database + context filtering), `MyBlueprintPanel.tsx`, `BlueprintDetails.tsx`, `K2Types.ts` (pin colours, autocasts, type
picker list). New Blueprints get `UBlueprint.MakeDefaultGraphs` (BeginPlay / ActorBeginOverlap / Tick + Construction Script).
My Blueprint lists MACROS (tab `macro:<Name>`), EVENT DISPATCHERS (drag ▸ Call / Bind / Unbind / Unbind all / Event / Assign) and
INTERFACES (double-click = place the event / create the function graph); Details: dispatcher signature, macro tunnels (exec allowed),
Class Settings ▸ Implemented Interfaces, component ▸ Events "+" (also right-click component ▸ Add Event). Blueprint Interfaces and
Macro Libraries open in the same editor (`data-bp-mode` Interface / MacroLibrary). Schema extras: Add / Remove pin (`RemoveIndexedPin`),
Split / Recombine Struct Pin, Watch This Value, breakpoints (node menu, F9); `FBlueprintAction.Extra` places several linked nodes
(Assign = Bind + matching custom event; graph `FGraphAction.CreateLinks`). Graph component debug props: `Breakpoints`, `PausedNode`,
`WatchText`, `PinHoverText`; node comment bubbles are edited in place.
Tests: `packages/core/tests/blueprint-graph.test.ts` (compiler / VM per node kind), `packages/core/tests/blueprint-advanced.test.ts`
(dispatchers, component events, macros, interfaces, switch / container nodes, split pins, debugger, v2 assets),
`packages/editor/tests/blueprint-schema.test.ts`, e2e `scripts/e2e/graph/blueprint.mjs` (editor), `scripts/e2e/graph/blueprint-advanced.mjs`
(dispatchers / component event / macro / interface / switch / breakpoint in PIE) and `scripts/e2e/graph/sample.mjs` (template
samples in PIE and in a web build).

### Blueprint subclasses with more graphs (Animation Blueprints)
`UBlueprint.CompileExtraGraphs(Compiled, Class)` runs after the Event Graph / functions are installed; a subclass compiles its own
graphs there with `CreateGraphCompiler(Blueprint, Graph, Messages)` (the K2 graph compiler for any graph whose nodes are registered
K2 node types: `CompileNode`, `CompileInput`, `SourceOf`) and installs the result on `Class.Ctor.prototype`. `UAnimBlueprint`
(AnimGraph / state machines → `FAnimNode_*` builders, `My Blueprint` `ExtraSections`) is the user: [animation.md](animation.md)
"Animation Blueprint".

## 10. UMG widgets **(contract)** — `core/src/UMG`, `runtime/src/UMG`, `editor/src/content/umg`
UE's UMG on the DOM: widgets are UObjects with UPROPERTYs in core (Node-testable), drawn over the game view by a DOM
renderer in the runtime, designed in the Widget Blueprint Editor.

### Core (`core/src/UMG`)
- `SlateTypes.ts`: `ESlateVisibility`, `EHorizontal/VerticalAlignment`, `ESlateSizeRule`, `ETextJustify`, `ESlateBrushDrawType`… and the
  USTRUCTs `FMargin`, `FAnchors`, `FAnchorData`, `FSlateBrush` (+ outline settings), `FSlateFontInfo` (Size in points at 96 DPI,
  1 pt = 4/3 px, default Roboto 24), `FButtonStyle`, `FProgressBarStyle`, `FWidgetTransform`, `FSlateChildSize`, `FGeometry`;
  `LinearColorToCSS` (linear → sRGB like Slate).
- `Widget.ts`: `UVisual` → `UWidget` (Visibility, RenderOpacity, RenderTransform + Pivot, bIsEnabled, ToolTipText; `Slot`,
  `bIsVariable`; static `PaletteCategory`, `WidgetEvents` (delegate name + signature), `DefaultVisibility` — panels, text and
  user widgets are SelfHitTestInvisible like UE5), `UPanelSlot`, `UPanelWidget` (slots, `AddChild` / `InsertChildAt` /
  `RemoveChild…`, static `SlotClass`, `bCanHaveMultipleChildren`), `UContentWidget`. `Panels.ts`: Canvas Panel (+ `UCanvasPanelSlot`:
  `LayoutData` = anchors / offsets / alignment, `bAutoSize` = Size To Content, `ZOrder`), Horizontal / Vertical Box (+ slots: Padding,
  Size Auto | Fill, alignment), Overlay, Size Box (`bOverride_*`), Border, Scroll Box and the content slots. `CommonWidgets.ts`: Spacer,
  Text Block, Image, Button (OnClicked / Pressed / Released / Hovered / Unhovered; Normal / Hovered / Pressed / Disabled brushes),
  Progress Bar, Slider, Check Box, Editable Text Box. Events are `FMulticastDelegate`s; hosts call the `_Handle*` methods.
- `UserWidget.ts`: `UUserWidget` (WidgetTree, OwningPlayer; BlueprintImplementableEvents `OnInitialized`, `PreConstruct`, `Construct`,
  `Destruct`, `Tick(MyGeometry, InDeltaTime)`; `Native*` overridables; AddToViewport(ZOrder) / RemoveFromParent / SetPositionInViewport /
  SetDesiredSizeInViewport / SetAnchorsInViewport / SetAlignmentInViewport), `UWidgetTree`, `CreateWidget(OwningObject, Class)`,
  `FViewportWidgets` (per-world list, UE's UGameViewportSubsystem; the world's EndPlay removes them), `TickViewportWidgets(World, dt)`
  (host, once per frame, also while paused: bindings then Tick), DPI (`ReadDPISettings`, `ComputeDPIScale`, `ParseDPICurve` /
  `FormatDPICurve`, `GetViewportDPIScale`).
- Lifecycle (UE's): CreateWidget → `Initialize` (tree built from the class's Widget Blueprint, widget variables and
  `@UPROPERTY({ BindWidget })` members assigned, bound events connected, property bindings resolved) → OnInitialized;
  joining the screen (`_SetOnScreen(true)`: viewport, or a panel already on screen) → PreConstruct(false) → Construct (nested user
  widgets first); leaving → Destruct.
- `WidgetBlueprintLibrary.ts`: `UWidgetBlueprintLibrary` (Create, SetInputMode_GameOnly / UIOnlyEx / GameAndUIEx — they set the existing
  `APlayerController` input modes, GetAllWidgetsOfClass), `UWidgetLayoutLibrary` (GetViewportScale / Size, mouse position, slot casts).
- K2 nodes (`K2Nodes_UMG.ts`): `CreateWidget` (`Defaults.Class`, OwningPlayer, Expose on Spawn pins) and `ComponentBoundEvent`
  (`Data: { ComponentPropertyName, DelegatePropertyName, DelegateOwnerClass }`, title "On Clicked (Button_0)"). The compiler turns
  node types with `BindEvent` into `FCompiledBlueprint.ComponentBoundEvents`, installed as `_ComponentBoundEvents` on the generated
  class; `UUserWidget.Initialize` adds them to the widgets' delegates (`AddUObject`, dropped with the widget).
  `UBlueprint.GetImplicitVariables()` (Widget Blueprints: widgets marked Is Variable — read-only, category Widgets, Transient — and the
  animations, type `WidgetAnimation`, category Animations) are resolved by Get nodes like `NewVariables`; My Blueprint lists them.
- More widgets (UE names / defaults): `AdvancedPanels.ts` Grid Panel (`UGridSlot` Row / Column / spans / Layer / Nudge, `ColumnFill` /
  `RowFill`), Uniform Grid Panel, Wrap Box (Inner Slot Padding, Force New Line, Fill Empty Space), Scale Box (`ComputeScaleBoxScale`:
  Stretch / Stretch Direction like SScaleBox), Widget Switcher (only the active child is drawn / navigable), Named Slot, Background Blur
  (CSS `backdrop-filter`); `InputWidgets.ts` Combo Box (String), Spin Box, Editable Text, Text Box / Editable Text (Multi-Line), Throbber,
  Circular Throbber; `RichTextBlock.ts` (`ParseRichText`: `<Style>text</>` runs, `<img id="Row"/>` decorators, `&lt;` escapes; styles =
  rows of a Data Table of `RichTextStyleRow` (`FTextBlockStyle`), row "Default" for unmarked text; `URichTextBlockImageDecorator`
  (Blueprint subclass with an `ImageSet` table of `RichImageRow`) in Decorator Classes); `ListView.ts` (below).
- Named slots: a `UNamedSlot` in a user widget's design is filled by the tree that uses the widget (`FWidgetJson.NamedSlots`); the
  content widgets belong to the OUTER tree (its variables, bindings, `GetAllWidgets`), are kept as `_PendingNamedSlots` until the nested
  widget builds its tree (Initialize / DesignPreview), and `WidgetToJson` writes back only contents whose Outer is not the nested tree.
  API: `SetContentForSlot` / `GetContentForSlot` / `GetNamedSlots`.

### Focus, keys and navigation (`SlateNavigation.ts`, `SlateApplication.ts`) — UE's FSlateApplication-lite, DOM-free
- Types: `EUINavigation` (Up / Down / Left / Right / Next / Previous), `EUINavigationRule` (Escape / Explicit / Wrap / Stop / Custom /
  CustomBoundary), `FWidgetNavigation` (a `FWidgetNavigationData { Rule, WidgetToFocus, FunctionName }` per direction) = the `Navigation`
  UPROPERTY of every `UWidget` (saved as a delta; default all Escape), `FKeyEvent`, `FFocusEvent` (`EFocusCause`), `FEventReply`
  (`Handled` / `Unhandled`, `UWidgetBlueprintLibrary.Handled()`), `FNavigationConfig` (`GSlateNavigation.Config`: arrows, Tab /
  Shift+Tab, D-pad, left stick virtual buttons → directions; Enter / Space / Gamepad_FaceButton_Bottom = Accept; Escape /
  FaceButton_Right = Back; held gamepad navigation repeats after `RepeatDelay` 0.45 s every `RepeatInterval` 0.12 s).
- Focus = per UI (the world of the viewport widgets, or a standalone root) and user index: `FSlateApplication.SetUserFocus(W, User,
  Cause)` (a non-focusable widget passes focus to its first focusable descendant) → `_NativeFocusLost` / `_NativeFocusPathChanged` /
  `_NativeFocusReceived` (user widgets: OnFocusLost / OnRemovedFromFocusPath / OnAddedToFocusPath / OnFocusReceived), ancestors'
  `_OnDescendantFocused` (Scroll Box: `ScrollWidgetIntoView` on keyboard / gamepad focus, `NavigationDestination` /
  `NavigationScrollPadding`). Widgets leaving the screen drop the focus. `WidgetHooks.SetUserFocus` / `GetUserFocus` back the UWidget
  API (SetKeyboardFocus, SetUserFocus, SetFocus, HasKeyboardFocus, HasUserFocus, HasFocusedDescendants, SetNavigationRuleBase / Explicit /
  Custom / CustomBoundary). Focusable: `_IsFocusableWidget()` — Button `IsFocusable`, Check Box / Slider / Spin Box / Combo Box / text
  fields, `UUserWidget.bIsFocusable`, list entries (`_OwnerWidget._IsChildFocusable`).
- Keys (`ProcessKeyDown(UI, FKeyEvent, { bAutoFocus })` / `ProcessKeyUp`, true = handled, the host must not give it to the game):
  `_NativePreviewKeyDown` root → focused, then `_NativeKeyDown` focused → root (user widgets: OnPreviewKeyDown / OnKeyDown overrides
  returning Event Reply — Blueprint overrides with outputs are function graphs, the compiler allows a function named like a parent
  BlueprintImplementableEvent), then navigation. Widget key behaviour like Slate: Button Accept = press on down / click on up, Check Box
  toggles on up, Slider / Spin Box capture the controller on Accept (`RequiresControllerLock`) and step with Left / Right, Combo Box
  opens on Accept (Up / Down highlight, Accept selects, Back closes), list views click on Accept. Nothing focused: unhandled, except
  `bAutoFocus` (UI Only input mode) where a navigation / Accept key focuses the first focusable widget.
- Navigation (`FindNavigationTarget`): widgets of the focus path may handle a direction (`_NativeNavigate`: lists, tree expand /
  collapse); else the first non-Escape rule on the path decides — Explicit (runtime widget or name: owning user widget first), Custom
  (runtime delegate or a function of the owning user widget `(EUINavigation) → Widget`), Stop on the focused widget, Stop / Wrap /
  CustomBoundary on an ancestor = search limited to it (Wrap: search again from outside the opposite edge; CustomBoundary: the function
  when nothing is found). Search (`FindNearestInDirection`, Slate's sweep simplified): candidates ahead of the focused rect (centre beyond
  its far edge), those overlapping it on the other axis win by edge distance then centre offset, else nearest by distance + 2 × side gap.
  Next / Previous = tree order (wraps at the top level). Rects come from `WidgetHooks.GetScreenRect` (renderer: `getBoundingClientRect`;
  tests: fake rects). Handled = focus moved or a rule other than Escape consumed it; unhandled navigation keys reach the game.
- Focus visual: `ShouldRenderFocus(W)` follows Project Settings ▸ User Interface `RenderFocusRule` (Always / NonPointer /
  NavigationOnly = default / Never): the renderer draws UE's dashed focus rectangle (CSS outline); focused buttons use their Hovered
  brush (Common UI-like). `UWidgetBlueprintLibrary`: SetInputMode_UIOnlyEx / GameAndUIEx focus `InWidgetToFocus`, GameOnly and
  `SetFocusToGameViewport` clear it, `GetFocusedWidget`; `UKismetInputLibrary` (Get Key, Equal (Key), Get Navigation Action From Key...).

### Lists (`ListView.ts`) — List View / Tile View / Tree View, virtualized in core
`UListViewBase` → `UListView` (Orientation, Selection Mode None / Single / Single Toggle / Multi, Entry Spacing, Is Focusable) →
`UTileView` (EntryWidth / EntryHeight, items per line from the width), `UTreeView` (children from `OnGetItemChildren` = function /
Blueprint delegate `(Item) → Object[]`, else the item's `Children` / `GetChildren()`; `SetItemExpansion`, Indentation; Right expands,
Left collapses / goes to the parent). Items = UObjects (`SetListItems`, `AddItem`, `RemoveItem`, `ClearListItems`; transient). Entry
widgets = `EntryWidgetClass` instances implementing the native interface "UserObjectListEntry" (`OnListItemObjectSet`,
`BP_OnItemSelectionChanged`, `BP_OnItemExpansionChanged`, `BP_OnEntryReleased`, called by name); `UUserListEntryLibrary` (Get List Item
Object, Is List Item Selected / Expanded, Get Owning List View). Virtualization: the scroll offset is in items (UE), the renderer writes
`_ViewportExtent` / `_ViewportCross` / `_MeasuredEntrySize`, `_RegenerateEntries` keeps entries for the visible lines ± 1 and reuses
released ones (`_Pool`, `_NumEntriesCreated` counts creations); entries are slot-less (`_OwnerWidget` = the list) so focus paths, `ForAllWidgets`
(`_GetNavigableChildren`) and navigation see them. Navigation moves item by item (`ScrollIndexIntoView`, Single selection follows),
the ends let navigation leave the list. Events: OnEntryInitialized, OnItemClicked (also Accept), OnItemDoubleClicked,
OnItemIsHoveredChanged, OnItemSelectionChanged, OnItemScrolledIntoView, OnListViewScrolled. The Designer shows
`NumDesignerPreviewEntries` entries of the class (`FSlateDOMRenderer.ListPreviewFactory`, editor DesignPreview.ts).

### Widget animations (`WidgetAnimation.ts`) — UE's UWidgetAnimation / UUMGSequencePlayer
`UWidgetAnimation.FromJson` compiles a saved animation (FRichCurve channels); one object per class data, assigned at Initialize as a member
named like the animation (TS parents may declare it, UE's BindWidgetAnim). `UUserWidget`: PlayAnimation (StartAtTime, NumLoopsToPlay
0 = forever, `EUMGSequencePlayMode` Forward / Reverse / PingPong, PlaybackSpeed, bRestoreState), PlayAnimationTimeRange,
PlayAnimationForward / Reverse (turn a playing animation around), StopAnimation, StopAllAnimations, PauseAnimation, ReverseAnimation,
Get / SetAnimationCurrentTime, IsAnimationPlaying / IsAnyAnimationPlaying / IsAnimationPlayingForward, SetNumLoopsToPlay,
SetPlaybackSpeed, BindToAnimationStarted / Finished (delegates), events OnAnimationStarted / OnAnimationFinished. A
`UUMGSequencePlayer` per (widget, animation) evaluates at once on Play (no flash), skips its first tick (the start pose is drawn), then
advances in `_TickWidget` (real frame time, also while the game is paused); restore state = `FPreAnimatedState` (first-touch values) put
back at the end / Stop. Tracks write property paths in place (structs mutated: the renderer diffs styles).

### Asset format (`Class: "WidgetBlueprint"`, Blueprint FileVersion 3; 2 loads unchanged)
The Blueprint fields (§9; `ParentClass` defaults to `/Script/UMG.UserWidget` and is omitted then) plus:
```ts
WidgetTree: { RootWidget: FWidgetJson | null }
FWidgetJson = { Class: '/Script/UMG.Button' | <Widget Blueprint GUID or path>, Name, bIsVariable?, Properties? (delta vs the class CDO;
                e.g. Navigation: { Down: { Rule: 'Wrap' } }), Slot? (delta vs the slot class CDO, e.g. { LayoutData: { Offsets, Anchors,
                Alignment }, bAutoSize, ZOrder }), Children?, NamedSlots?: { [SlotName]: FWidgetJson } (nested user widgets only) }
Bindings: { ObjectName, PropertyName, FunctionName? | SourceProperty? }[]   // UE's FDelegateEditorBinding, evaluated every frame
Animations: FWidgetAnimationJson[]   // { Name, StartTime?, EndTime (s), Bindings: [{ WidgetName, Tracks: [FWidgetAnimationTrackJson] }] }
FWidgetAnimationTrackJson = { Type: 'Float', Property: 'RenderOpacity' | any float path ('Percent', 'Slot.Padding.Left'), Channels: { Value } }
                          | { Type: 'Transform2D', Property: 'RenderTransform', Channels: { 'Translation.X' | 'Translation.Y' | 'Scale.X' |
                              'Scale.Y' | 'Shear.X' | 'Shear.Y' | 'Angle' } } | { Type: 'Color', Property: 'ColorAndOpacity' | 'BrushColor'
                              | ..., Channels: { R | G | B | A } } | { Type: 'Visibility', Property: 'Visibility', Keys: [{ Time, Value }] }
                          // channels = FRichCurve JSON (compact keys); a missing channel leaves the value alone
```
New fields are optional, so FileVersion 2 / 3 files without them load unchanged (empty `Animations` were already saved). UMG classes live
in `/Script/UMG` (also `WidgetAnimation`, `UMGSequencePlayer`, rich text decorators, `UserListEntryLibrary`). `WidgetToJson` /
`ConstructWidgetFromJson` are the (de)serializers (structs are saved whole, so trees round-trip). The build follows GUID / `/Game`
strings inside the tree like everywhere else (list `EntryWidgetClass`, rich text tables).

### Runtime drawing and input routing (`runtime/src/UMG`)
- `FSlateDOMRenderer` mirrors widget trees into DOM elements each frame and writes only changed styles (per-element cache). Each panel
  child sits in a slot wrapper: canvas slots are absolutely positioned (`left: calc(min·100% + Left)`, `right` for stretched axes, size =
  Right / Bottom, alignment = `translate(-a·100%)`, `z-index` = ZOrder); boxes are flex rows / columns (Auto = `0 0 auto`, Fill =
  `<value> 1 0`); Overlay = one shared grid cell; Border / Button = a brush layer + one wrapper. Brushes: colours / rounded boxes, images
  (`background-image`, tint = multiply blend + self alpha mask), Box = 9-slice `border-image` (RGB tint = a `.umg-tint` child over the
  border box, `mix-blend-mode: multiply`, masked by the same 9-slice through `-webkit-mask-box-image-*`). Text: Slate size × 4/3 px,
  `pre` / `pre-wrap` (Auto Wrap Text), shadow / outline as `text-shadow`. `bDesignTime`: no input handlers, picking through
  `WidgetFromElement`. Grid / Uniform Grid / Widget Switcher = CSS grids, Wrap Box = `flex-wrap` (+ break elements for Force New
  Line), Scale Box = the child at its desired size scaled on its wrapper (layout sizes ignore transforms), list views = a scroll
  container with absolutely placed rows (selected row = UE's blue), combo boxes = a drop-down list closed by an outside press,
  throbbers = CSS animations. Focus: a pointer press focuses the deepest focusable widget (cause Mouse); the focused widget gets
  `data-focused="1"` and, by Render Focus Rule, the dashed outline; text fields hand Tab / Escape back to the UI.
- `FUMGViewportLayer` (created by `FGameViewportClient`: game player, PIE viewport and PIE window share it): a div over the canvas,
  `pointer-events: none`, scaled by the DPI curve (default UE shortest-side curve: 1080 → 1, 720 → 0.666). Viewport widgets are placed by
  their `FViewportWidgetSlot` (default: fill). Hit testing = `pointer-events` from ESlateVisibility (Visible → auto,
  SelfHitTestInvisible → none for itself, HitTestInvisible → none for the subtree), so empty and non-hit-testable areas let the mouse
  reach the game; mouse events on widgets stop at the layer (the game does not also get them). Keyboard: text boxes stop their key
  events and the game ignores keys coming from inputs. While the pointer is locked (game-only input) the DOM gets no mouse events, like UE.
  PIE Eject (F8) disposes the game client: widgets keep their state and are drawn again when possessed.
- `WidgetHooks.GetGeometry` reads element boxes (Tick's MyGeometry, GetCachedGeometry); `WidgetHooks.GetScreenRect` gives navigation
  the visual rects. The layer calls `FSlateApplication.Tick` with real time (held gamepad navigation repeats).
- Key routing (`FGameViewportClient.RouteKeyToUI`): every DOM key (after PIE's own Esc / F8 / Shift+F1) and every gamepad button
  (`FWebGamepads.Poll(World, CanReceive, ToUI)`: buttons to the UI first, axes only to a controller that wants game input) goes to
  `FSlateApplication.ProcessKeyDown` first; handled keys never reach the player controller and their release goes to the UI too. UI Only
  input mode passes `bAutoFocus`. A click on the game (not on a widget) in Game Only / Game and UI clears the widget focus.

### Pointer events and drag & drop (`core/src/UMG/DragDrop.ts`) — UE's FSlateApplication pointer routing, DOM-free
- Types: `FPointerEvent` (USTRUCT PointerEvent: ScreenSpacePosition = viewport px like FGeometry.AbsolutePosition, Last…, CursorDelta,
  EffectingButton, PressedButtons (names), PointerIndex, UserIndex, bIsTouchEvent, WheelDelta, modifiers), `EDragPivot`,
  `UDragDropOperation` (Tag, Payload, DefaultDragVisual, Pivot, Offset — Expose on Spawn; BlueprintAssignable OnDrop / OnDragCancelled /
  OnDragged; BlueprintNativeEvents Drop / DragCancelled / Dragged broadcast them). `FEventReply` carries `DetectDragWidget` /
  `DetectDragKey` (non-visible UPROPERTYs so Blueprint struct copies keep them); `UWidgetBlueprintLibrary.DetectDragIfPressed` /
  `DetectDrag` / `CreateDragDropOperation` / `CancelDragDrop` / `IsDragDropping` / `GetDragDroppingContent`; `UKismetInputLibrary`
  PointerEvent_*; `USlateBlueprintLibrary` (AbsoluteToLocal...).
- `FSlatePointerInput` (one global state, like Slate's single drag): the host calls `PointerDown / PointerMove / PointerUp /
  DoubleClick(Leaf, Ev)` with the deepest hit-testable widget (`GetWidgetPath` walks `_GetLogicalParent`). Down: Preview Mouse Button
  Down tunnels root → leaf, then leaf → root: a native press handler (`IsNativePointerHandler`: Button, Slider, Check Box, text boxes,
  Combo / Spin Box, list views) stops it (Slate's Handled), user widgets get On Touch Started (touch) then On Mouse Button Down
  (bTouchFallbackToMouse). A reply with Detect Drag arms detection; past `DragTriggerDistance` (5 px; `TouchDragTriggerDistance` 10)
  the widget's `NativeOnDragDetected` gets the event AT THE PRESS POSITION and returns the operation (a Blueprint override with the
  `Operation` output returns the value directly). While dragging: operation Dragged every move, On Drag Enter / Leave per user widget of
  the path (diffed), On Drag Over bubbling; release: On Drop bubbling until true, then On Drag Leave for the path, then the operation's
  Drop or Drag Cancelled (+ the source's On Drag Cancelled). The DefaultDragVisual is put on screen (`_SetOnScreen(true)`, Construct)
  for the drag when it was not already. Hover: On Mouse Enter / Leave diffed per user widget, On Mouse Move bubbling. Only widgets that
  override an event get it (geometry is read only for them: `Overrides(W, 'OnX')` compares with UUserWidget.prototype for the BP name
  and `NativeOnX`). Widgets leaving the screen are forgotten (`WidgetHooks.OnWidgetRemoved` chained).
- Host (`runtime/src/UMG/UMGViewportLayer.ts`): pointerdown on the layer root (target = the hit element), document pointermove /
  pointerup / pointercancel while tracking (`IsTracking`) or over the layer, leaf = `elementFromPoint` (buttons capture the pointer
  and fingers are captured implicitly, so `e.target` is not the widget under the pointer); fingers get Touch1… keys by pointer index.
  The drag visual is synced as an extra top-level element (`.umg-drag-decorator`, `pointer-events: none !important` for its subtree)
  at `ComputeDecoratorPosition` (Mouse Down pivot keeps the grab offset; else pivot fraction × size, + Offset × size). The layer root
  has `touch-action: none` (scroll containers still pan). Layer DOM order: [screen widgets layer, viewport widgets…, drag layer].

### Widget components (`core/src/UMG/WidgetComponent.ts`, `WidgetInteractionComponent.ts`, runtime `WidgetComponentHost.ts`, render `WidgetComponentProxy.ts`)
- `UWidgetComponent` (UMeshComponent, `/Script/UMG.WidgetComponent`, collision profile UI but no body: hits are analytic): UE's
  properties (Space, TimingPolicy, WidgetClass, DrawSize, bManuallyRedraw, RedrawTime, bDrawAtDesiredSize, Pivot,
  bReceiveHardwareInput, bWindowFocusable, BackgroundColor, TintColorAndOpacity, OpacityFromTexture, BlendMode (Masked default),
  bIsTwoSided, TickWhenOffscreen, LDMaxDrawDistance) + `bUseLitMaterial` (Undot: lit quad). Game worlds: `InitWidget` at BeginPlay
  (CreateWidget with the first player, `_SetOnScreen(true)` → Construct; idempotent — a sibling component's BeginPlay may call it
  first), ticked by the component (real or game time, skipped when a host drew it > 0.5 s ago unless TickWhenOffscreen), EndPlay
  destructs. Editor / preview worlds: the host builds `_DesignWidget` with `CreateDesignTimeWidget` (tree, nested Pre Construct only)
  and rebuilds it when `GetDesignTimeSignature` (class path + saved tree JSON, checked every 0.5 s) changes. `FWidgetComponents` =
  registered components per world.
- Geometry: the quad lies in the component's YZ plane facing +X; widget pixel (x, y) = local (0, −(x − Pivot.X·W), −(y − Pivot.Y·H)),
  1 px = 1 cm before scale — UE's `GetLocalHitLocation` inverse. `IntersectWidgetComponent` (one-sided = front only),
  `FindWidgetComponentHit`, `ComputeScreenWidgetPlacement` (projection with the player's camera cache view; hidden behind the camera,
  past LDMaxDrawDistance, hidden components / actors).
- Screen space: drawn by the viewport's UMG layer (`UpdateScreenWidgets`: wrapper per component in `.umg-screen-widgets`,
  `translate3d` to the projected pixel / DPI scale then `translate(-Pivot·100%)`, z-index by depth; culled wrappers stay hidden,
  their elements are dropped by EndFrame). The renderer hides Screen components in game views and draws them as World in editor views.
- World space: `WidgetComponentHooks.UpdateRenderTarget` (host) is pulled by the proxy every prepared view. The host keeps one surface
  per component: an off-screen DOM host (`.undot-world-widgets`, fixed at −100000 px, events stopped there) laid out by its own
  FSlateDOMRenderer at Draw Size (or max-content → CurrentDrawSize), a MutationObserver marking it dirty, and a canvas. Redraw =
  `_ShouldRedraw` (RequestRedraw, Manually Redraw, Redraw Time) → the subtree cloned (form values copied), serialized into an SVG
  `foreignObject` with the UMG style sheet, images inlined as data URLs (fetched once, the surface redraws when they arrive), decoded,
  drawn at 2× (≤ 2048 px) over BackgroundColor; `Version` bumps → the proxy re-uploads (`Texture.upload()`; SRGBA8, mipmaps,
  anisotropy 4). The proxy: one quad (winding checked against the front normal), StandardMaterial unlit (emissive) or lit (diffuse),
  opacity map unless Opaque, alpha test 1/3 for Masked, BLEND_NORMAL + no depth write for Transparent, cull per two-sided; unlit
  emission is divided by the exposure of the view about to render (`Backend.ExposureListeners`, called right after each view sets
  `scene.exposure`) so eye adaptation does not darken UI.
- Input on World widgets: `WidgetComponentHooks.SendPointer(C, 'move' | 'down' | 'up' | 'leave' | 'wheel', X, Y, Key, PointerId)`
  replays DOM events on the off-screen elements (`PickElement`: pointer-events, display, overflow clipping), with per-pointer hover
  chains (pointerenter / pointerleave per element) and capture (moves / release go to the pressed element; click on the common ancestor
  of press and release) — the renderer's own handlers (buttons, sliders, check boxes, text boxes, lists) do the rest. Replayed events
  are marked (`IsSyntheticWidgetEvent`): page listeners (viewport input, the UMG layer) ignore them. `HitTest` reports hit-test visible /
  interactable / focusable. Sources: `UWidgetInteractionComponent` (each tick: ray from World / Mouse / CenterScreen / Custom, nearest
  World widget, physics line trace on TraceChannel ignoring the owner — something closer occludes; hover enter / leave + 2D location;
  Press / ReleasePointerKey with capture; ScrollWheel; OnHoveredWidgetChanged), and `FGameViewportClient` for
  `bReceiveHardwareInput` (capture-phase pointerdown on the input element: a hit-test-visible spot of the nearest unoccluded widget
  takes the press — `stopImmediatePropagation` + `preventDefault`, so no game click, touch joystick or compatibility mouse events;
  moves hover, releases go to the pressing component; not while the pointer is locked). World widgets get native widget input only:
  user widget mouse events / drag & drop are routed for screen (layer) widgets.

### Editor (`editor/src/content/umg`, `content/UMGContent.ts`)
`WidgetBlueprintEditor.tsx` (Designer / Graph switch; Graph = `BlueprintEditor` with `ToolbarRight` / `FocusRequest`), `WidgetDesigner.tsx`
(canvas: zoom / pan, screen-size presets, DPI label, selection frame + resize handles + anchor medallion, move / resize canvas slots,
drops), `WidgetDetails.tsx` (name / Is Variable, slot section first, anchors preset menu, Events with "+"), `Bindings.tsx` (Bind menus = a
property type customization on the `BINDABLE` properties), `WidgetTreeOps.ts` (pure tree edits: add / move / remove / rename with
reference fix-ups; `Owner#Slot` parents address a Named Slot of a nested user widget, the Hierarchy lists them under it),
`DesignPreview.ts` (design-time widgets: only the Pre Construct of nested user widgets runs, Is Design Time = true — the edited
Blueprint's own code never runs; named slots filled; list preview entries), `WidgetAnimations.tsx` (Animations panel: list, track tree
binding → property track → channels, value fields + "◆" key at the playhead, key diamonds (drag = retime, Delete), ruler scrub, Play /
loop in the Designer, Length, shared `CurveEditor` view of a track; the preview evaluation records `FPreAnimatedState` and the
Designer's write-back of Details / slot edits puts those values back first, so animated values never leak into the saved tree),
`WidgetThumbnail.ts` (offscreen DOM rasterized into a 256 px PNG through `FThumbnailRenderer.RenderImage`). The anchor medallion and the
anchor points of stretched anchors drag the anchors (0.01 steps) and recompute the offsets so the widget stays in place. Designer edits
are asset transactions on the Widget Blueprint (undo restores the tree JSON); structural / animation edits mark it dirty for compile.
Play in an asset editor brings the level tab forward first (PIE draws there). Extension points used: `RegisterBlueprintActionProvider`
(BlueprintActions.ts: Create Widget, widget variables, "Add Event for <widget>"), `AssetTypeRegistry`, `RegisterPropertyTypeCustomization`,
Project Settings ▸ Engine ▸ User Interface (`panels/UserInterfaceSettings.tsx`).
Tests: `core/tests/umg.test.ts`, `core/tests/umg-navigation.test.ts`, `core/tests/umg-templates.test.ts` (incl. the ThirdPerson pause menu),
`core/tests/umg-dragdrop.test.ts`, `core/tests/umg-widget-component.test.ts`, `editor/tests/umg-tree-ops.test.ts`, e2e
`scripts/e2e/umg/designer.mjs`, `designer-next.mjs`, `pause-menu.mjs`, `showcase.mjs` (widget components + drag & drop in the ThirdPerson
template: PIE, web build, Playable, touch). Sample: ThirdPerson `Source/ThirdPerson/WidgetShowcase.ts` + `templates/.generator/UMGShowcaseSamples.ts`.

## 11. Audio **(contract)** — `core/src/Audio`, `runtime/src/AudioDevice.ts`, `editor/src/content/audio`

Layers: game code / components / statics → `PlaySoundOnDevice(Sound, Params, Extra)` → **`GAudioEngine`** (core
`Audio/AudioEngine.ts`, installed as `GAudio.Engine`) → `GAudio.Device` (`FWebAudioDevice`, or silent `FNullVoice`s in Node).
- An `FActiveSound` per played sound (it is the `FActiveSoundHandle` components hold): a wave = one device voice, a cue = an
  `FSoundCueInstance` walking the graph lazily (Random / Modulator / Delay pick when reached, Looping re-evaluates its input,
  Concatenator chains, Switch reads `SetIntParameter` values). Concurrency is resolved before a sound starts
  (`ResolveConcurrency`, pure). Randomness: `GAudioRandom` (seedable mulberry32 for tests).
- `GAudioEngine.Update()` runs at every world PostTick (FrameworkHooks also forwards the listener) and from a 30 Hz device timer
  while voices play (editor previews, paused games): finished voices / cues end (`OnFinished` once), fades and mixes advance,
  then each voice gets `volume = wave (inside cues) × cue context × sound × fade × class chain × mixes × attenuation × ducking`,
  pitch likewise, low-pass = min(class, air absorption), location for panning. Engine voices are created with
  `bEngineAttenuation` (the device's PannerNode only pans: `rolloffFactor 0`, HRTF or equal power) — the distance curve is UE's
  (`EvaluateAttenuation`, `AttenuationEval`, pure functions in SoundAttenuation.ts).
- Attenuation precedence: cue Attenuation node → component override / asset → sound's `AttenuationSettings` → the legacy
  `AttenuationRadius / FalloffDistance` linear sphere of `UAudioComponent` / `FSoundPlayParams`.

### Asset formats (FileVersion 1)
- `SoundAttenuation`: `{ Attenuation: FSoundAttenuationSettings }` (bAttenuate, DistanceAlgorithm, AttenuationShape,
  AttenuationShapeExtents, ConeOffset, FalloffDistance, dBAttenuationAtMax, bSpatialize, SpatializationAlgorithm,
  bAttenuateWithLPF + LPF radii / frequencies, listener focus fields). `SoundClass`: `{ Properties: { Volume, Pitch,
  LowPassFilterFrequency, AttenuationDistanceScale, bIsUISound, bIsMusic }, ParentClass }`. `SoundMix`:
  `{ SoundClassEffects: [{ SoundClassObject, VolumeAdjuster, PitchAdjuster, bApplyToChildren }], InitialDelay, FadeInTime,
  Duration (−1 = until popped), FadeOutTime }`. `SoundConcurrency`: `{ Concurrency: { MaxCount, bLimitToOwner,
  ResolutionRule, RetriggerTime, VolumeScale } }`. Sounds (`USoundBase`) add `SoundClassObject`, `AttenuationSettings`,
  `ConcurrencySet`, `Priority`.
- `SoundCue`: `{ FirstNode: NodeId, Nodes: [{ "$class": "/Script/Engine.SoundNodeRandom", NodeId, ChildNodes: [NodeId | "", …],
  EditorX, EditorY, …node properties (delta) }], EditorX, EditorY }` — nodes are instanced subobjects of the cue, wires are the
  ordered `ChildNodes` (input pins) of each node, `FirstNode` is wired to Output. NodeIds are short names (`Random_0`), never
  32-hex (the build follows 32-hex strings as asset references); the editor renames pasted nodes. Wave Players reference waves by
  GUID, so builds ship them (build plan follows the GUIDs in asset text).

### Submixes, effects, Audio Volumes, occlusion (core `Audio/SoundSubmix.ts`, `AudioVolume.ts`, `AudioSettings.ts`; runtime `src/AudioMixer/`)
- **Data in core, audio in the runtime mixer.** Core owns the UE classes (`USoundSubmix` + presets, `UReverbEffect`,
  `USoundEffectSourcePresetChain`, `AAudioVolume`, `UAudioMixerBlueprintLibrary`) and the per-sound engine logic; the WebAudio
  graph is `FWebAudioMixer` (runtime/src/AudioMixer), installed by importing `runtime/src/AudioMixer` (sets
  `FWebAudioDevice.MixerFactory`, `GAudioEngine.bSubmixRouting = true`, `GAudioEngine.MixerHook`). The editor imports it
  always; games through `virtual:undot/audio-mixer`, which builds ship only when buildPlan `AUDIO_MIXER_RE` matches shipped
  levels / assets / Config / Source (submix / preset / Reverb Effect / Audio Volume / ActivateReverbEffect / `bApplyEQ: true` /
  Project Settings ▸ Audio submix keys). Without it voices connect straight to the master gain (old path, zero routing work).
  The core part is split the same way (plain sounds pay ≈ 2.3 KB minified for all of it):
  - always shipped: the engine hooks only — `FAudioEngine.Extension` (`FAudioEngineExtension`: UpdateListener / UpdateSound /
    Activate / Deactivate reverb / StopAll), `FActiveSound.EnvVolume` / `EnvLowPass` / `Routing` / `Env`, `SetListenerWorld`,
    the device's mixer seam (`FWebAudioDevice.MixerFactory` / `_Mixer`, voices call their `FVoiceRoute`);
  - `AUDIO_ENVIRONMENT_CORE_MODULES` (shipped when `AUDIO_MIXER_RE` or `AUDIO_OCCLUSION_RE` match, or Source / Blueprint member
    references name one of `AUDIO_LATE_PROPERTIES`): `SoundSubmix.ts` (preset bases, USoundSubmixBase, sends, source chains, Sound
    Mix EQ struct, and the **late properties**: the submix / reverb-send / occlusion / zone / EQ UPROPERTYs of USoundBase,
    FSoundAttenuationSettings, FSoundClassProperties, USoundMix are registered there by `DeclareLateProperties` — the classes only
    `declare` them; defaults live on the prototype, object / array defaults are made per instance on first access; registered after
    the classes' own properties, so names, defaults and the saved key order are those of the old in-class fields), and
    `AudioEnvironment.ts` (the extension `GAudioEnvironment`: Audio Volume registry, zones, occlusion, routing, reverb / mix EQ
    state, `GSubmixRuntime`, send levels). Without them saved keys of those properties are ignored on load (nothing reads them);
  - `AUDIO_MIXER_CORE_MODULES` (shipped with the mixer): `SoundEffectPresets.ts` (USoundSubmix + stock presets + UReverbEffect,
    `GetSettingsHash`), `AudioVolume.ts` (the actor), `AudioSettings.ts`, `AudioMixerBlueprintLibrary.ts`.
  Builds mark the dropped sets side-effect free (undotProjectPlugin `transform`) so Rollup leaves them out — always-shipped code
  may only `import type` from them (the EQ submix is resolved by the mixer from `Routing.bEQ`, statics reach the reverb through
  `GAudioEngine.Extension`). Build report: `Audio mixer` and `Audio engine extras` lines with the reason.
- **Routing (engine, per sound, only while `bSubmixRouting`)**: `FActiveSound.Routing` (`FSoundSubmixRouting`: base `Submix` +
  `BaseLevel`, `bEQ`, reused `Sends[0..SendCount)`, `ReverbSend`, `Version`). Base = `Extra.Submix` (auditions) → sound
  `SoundSubmixObject` → Sound Class chain `DefaultSubmix` → `bEQ` (class `bApplyEffects`: the mixer uses the EQ submix) → null (= Base Default / Master).
  Sends: sound `SoundSubmixSends` (Manual / Linear) + attenuation `SubmixSendSettings`; reverb send = attenuation distance lerp
  (UE defaults 0.3 → 0.95 over 400 → 4000 cm) for spatialized sounds, class `Default2DReverbSendAmount` for 2D ones, 0 when a
  class in the chain has `bReverb` off. `Version` bumps on any change > 1e-3 → `ApplyVoice` calls `Handle.SetSubmixRouting`.
- **Mixer graph** (`WebAudioMixer.ts`): one `FSubmixInstance` per used submix (Input → [implicit] → chain effects → ChainWet
  (WetLevel) → Output (OutputVolume); Input → Dry (DryLevel) → Output; Output → parent Input, the Master → device master gain).
  Parent = `ParentSubmix`, else the Master (Project Settings), loops cut at the Master. Implicit effects: the **Reverb submix**
  has two convolver slots crossfaded on `GAudioEngine.ReverbState` changes (convolvers connected only while a reverb plays; voices
  get a reverb send only then, or when the Reverb submix has a chain); the **EQ submix** runs 4 biquads from `MixEQState`
  (highest EQ Priority active Sound Mix with `bApplyEQ`, gains lerped by the mix fade). Chains rebuild (crossfade: 50 ms after
  edits, `ChainFadeTime` for SetSubmixEffectChainOverride) when the preset list or a preset's `GetSettingsHash()` changes —
  checked at 10 Hz, so Details edits / undo apply live. Runtime Blueprint changes live in `GSubmixRuntime` (never the assets;
  `StopAll` resets them). Voice routes (`FVoiceRoute`): tail → base submix input (direct at level 1) + send gains + reverb gain;
  the device reroutes them when it inserts its low-pass filter later (`RerouteVoice`).
- **Effects** (`Effects.ts`, mapping in `EffectParams.ts`, pure): EQ bands → peaking biquads (Q from octave bandwidth), filters →
  biquads (UE FilterQ 0.707 = flat), Dynamics → gain → DynamicsCompressorNode → gain (Limiter = ratio 20 / knee 0;
  Expander / Gate / Upwards pass through; **WebAudio's automatic makeup gain is divided out** so only UE's Output Gain is
  makeup), Delay → DelayNode + feedback, Reverb → ConvolverNode (`normalize = false`) on an IR from `ReverbImpulse.ts`
  (deterministic: early taps + velvet / white noise late tail split at 2.5 kHz, lows decay over DecayTime, highs over
  DecayTime × DecayHFRatio, × GainHF and air absorption; each part unit energy × ReflectionsGain / LateGain × Gain; ≤ 8 s;
  cached per context by parameters). Source effect chains are built per voice at start (Gain → effects → [low-pass] → [panner]).
- **Audio Volumes**: `AAudioVolume` registers with the engine at BeginPlay (`AudioVolumeHooks`), so only game / PIE worlds have
  them. Each update: listener volume = highest-priority enabled volume containing the listener (`FindAudioVolumeAt`,
  allocation-free box test); reverb = its `Settings` (bApplyReverb + ReverbEffect) unless an `ActivateReverbEffect` tag has a
  higher priority → `ReverbState` (Effect, Volume, FadeTime, Version). Ambient zones apply to sounds whose class chain has
  `bApplyAmbientVolumes` (UE): `ComputeAmbientZoneTarget` (same zone = open; sound outside = listener volume's exterior
  volume / LPF; sound inside another = its interior × listener exterior) → `ZoneVolume` / `ZoneLowPass` (`FAudioFadeParam`,
  linear fades; a new sound starts at its target).
- **Occlusion**: attenuation `bEnableOcclusion` → `ListenerWorld.LineTraceTestByChannel(sound, listener, channel)` ignoring
  the sound's owner and the listener pawn (`SetListenerWorld(World, Pawn)` from FrameworkHooks), re-traced every ~0.1 s
  (jittered, own sequence — the seeded cue random stream is untouched), ≤ 16 traces per update, skipped while inaudible; the
  first trace happens at Play (an occluded sound starts muffled); `OcclusionLowPass` / `OcclusionVolume` fade over
  OcclusionInterpolationTime. Voice volume × zone × occlusion; low-pass = min(class, air absorption, zone, occlusion). Builds:
  `"bEnableOcclusion": true` ships physics (PHYSICS_USAGE_RE); without a physics scene traces never hit.
- **Settings** (`AudioSettings.ts`): `[/Script/Engine.AudioSettings]` MasterSubmix / BaseDefaultSubmix / ReverbSubmix / EQSubmix
  (asset refs); unset = transient engine defaults `MasterSubmixDefault` (root), `MasterReverbSubmixDefault`,
  `MasterEQSubmixDefault` (children of the Master). Cached by `GConfig.GetVersion()`.
- Asset formats (FileVersion 1): `SoundSubmix` `{ ParentSubmix, SubmixEffectChain: [preset refs], OutputVolume, WetLevel, DryLevel,
  bMuteWhenBackgrounded }` (no ChildSubmixes: children are found from their ParentSubmix); presets `{ Settings: { … } }` (UE field
  names; `FSubmixEffectDelaySettings.Feedback` is an Undot addition); `ReverbEffect` (UE's UReverbEffect fields);
  `SoundEffectSourcePresetChain` `{ Chain: [{ Preset, bBypass }], bPlayEffectChainTails }`. Sounds add `SourceEffectChain`,
  `SoundSubmixObject`, `bEnableBaseSubmix`, `bEnableSubmixSends`, `SoundSubmixSends`; `FSoundAttenuationSettings` adds the reverb
  send, submix send and occlusion fields; `FSoundClassProperties` adds `bApplyAmbientVolumes`, `bReverb`,
  `Default2DReverbSendAmount`, `bApplyEffects`, `DefaultSubmix`; `USoundMix` adds `bApplyEQ`, `EQPriority`, `EQSettings`
  (FAudioEQEffect). Struct properties are written whole, so re-saved attenuation / class assets gain the new keys (old files load
  with defaults). Level: `AudioVolume` actor records (`BrushComponent` box, `Priority`, `bEnabled`, `Settings`, `AmbientZoneSettings`).
- Not done: Custom Curve sends, Expander / Gate / Upwards Compressor, Ambisonics, submix analysis / envelope following, Audio
  Modulation, pre-attenuation send stage, multi-ray / thickness occlusion, live source-chain rebuilds (chains are read at voice
  start), MetaSounds.

### Editor (`editor/src/content/audio`)
`SubmixEditor.tsx`: Sound Submix editor (submix tree from every SoundSubmix asset + the engine defaults, roles marked; Details;
Audition) and `SoundEffectPresetEditor` (Details + Audition through a transient `Preview_<Preset>` submix / source chain; Reverb
Effect has no Audition). Audition sounds: project waves / cues or generated looping test signals (`FWebAudioDevice.SetBuffer`).
Project Settings ▸ Audio ▸ Mix edits the four submix keys. Details honour UE's `ShowOnlyInnerProperties` (preset `Settings`,
Audio Volume reverb / ambient zone shown inline).
`AudioContent.tsx` registers the asset types (category Sounds), Sound Wave ▸ Create Cue and the `UAudioComponent` visualizer
(inner shape blue, falloff orange). `SoundCueGraph.ts` = cue ↔ `FGraphData` + `FGraphSchema` (node pins from `ChildNodes`,
`Data.Pins` = input count for Add input, no cycles, one wire per input), `SoundCueEditor.tsx` = toolbar (Play Cue / Play Node /
Stop, playing voices from `FWebAudioDevice.GetDebugVoices()`), Details, graph, Palette. Edits are asset transactions.
Tests: `core/tests/audio.test.ts` (math, rules, cue evaluation, components, round trips), `core/tests/audio-mixer.test.ts` (routing,
Audio Volumes, zones, occlusion, mix EQ, library, round trips, build regexes), `runtime/tests/audio-mixer.test.ts` (parameter mapping,
IR decay / HF damping / density, graph + routes on a fake AudioContext, device path), e2e `scripts/e2e/audio/` (mixer-offline.js
measures audio with OfflineAudioContext).

## 12. AI: navigation, path following, Behavior Trees **(contract)** — `core/src/Navigation`, `core/src/AIModule`, `packages/navigation`, `editor/src/content/ai`

### Navigation (core `Navigation/` + `@undot/navigation`)
- **Provider split** (like physics): core owns the UE API and the geometry export; `FNavigationModule.Provider` (`FNavigationProvider`:
  `Init` / `IsReady` / `Build(FNavMeshBuildInput) → FNavMeshData`) is registered by `@undot/navigation` (Recast / Detour through
  recast-navigation-js, MIT, WASM embedded). Hosts await `FNavigationModule.EnsureReady()` (GameEngine, PIE). Everything crossing the
  interface is UE space (cm, Z up); the provider maps to Recast like UE's `Unreal2RecastPoint`: Recast (x, y, z) = UE (−X, Z, −Y), which
  mirrors, so input triangle winding is swapped (input triangles are outward in UE space: `(b − a) × (c − a)` points out of the solid).
- **Build input** (`UNavigationSystemV1.GatherBuildInput`): the AABBs of every `ANavMeshBoundsVolume` (several volumes = one solo nav
  mesh over their union; space outside every volume is marked Null in the compact heightfield), the build params of the level's
  `ARecastNavMesh` (spawned transient with defaults when absent), triangles of **navigation-relevant** primitives — registered, collision
  enabled, `bCanEverAffectNavigation`, blocking `ECC_Pawn`, not simulating physics, owner not a pawn — from their `FBodySetup`: simple
  elements become convex hulls (`NavGeometry.ts`), complex triangles are used when the setup is complex-as-simple or has no simple
  element; and modifiers (`ANavModifierVolume` footprints = 2D hull of the brush corners, `UNavModifierComponent` = owner collision boxes)
  with Recast area ids (`NavAreas.ts`: Null 0 = cut, Obstacle 1, custom 2..62, Default 63 → Detour area 0; Detour costs from
  `UNavArea.DefaultCost`). Recast pipeline: solo nav mesh, UE's defaults (CellSize 19, CellHeight 10, AgentRadius 34, AgentHeight 144,
  MaxSlope 44°, MaxStep 35), areas marked after erosion (borders are cut straight, like UE's bounds).
- **Storage**: the editor world builds lazily (first query / bounds volume BeginPlay / the editor's debounced update); builds are keyed
  by a hash of the whole input and kept in a small shared cache, so PIE reuses the editor world's nav mesh and an unchanged level
  never rebuilds. **Prebuilt nav data** (UE saves the nav mesh with the level): saving a level with a NavMeshBoundsVolume writes the
  editor world's nav mesh as `<Level>.<LevelGuid>.unavmesh` (core `Navigation/NavMeshPayload.ts`: `"UNAV"`, u32 version 1, u32 key
  length, the build key, then the provider's bytes = recast-navigation `exportNavMesh`; editor `NavigationEditor.ts` level save
  handler) and lists it in `FLevelJson.Payloads`, so web and Playable builds ship it. `UGameEngine.LoadMap` loads it before play
  (`LoadPrebuiltNavMesh` → `PrebuiltNavMeshes` by world); `UNavigationSystemV1.Build` gathers the input as usual and, when its
  hash equals the payload's key, deserializes it instead of running Recast ("Nav mesh loaded from prebuilt nav data"); another
  key (the level changed since it was saved, game code moved navigation-relevant geometry before the first query) logs a
  warning and builds. `ComputeBuildKey()` = the current input hash. Providers implement `Serialize` / `Deserialize`.
  Template / sample levels with nav volumes ship their `.unavmesh` (the template generator keeps it listed). `ARecastNavMesh.RuntimeGeneration = Dynamic` re-checks the input once per second in game
  worlds. Builds ship `@undot/navigation` only when a shipped level / asset / Source file names `NavMeshBoundsVolume` or `RecastNavMesh`
  (`runtime/vite/buildPlan.ts` `NAVIGATION_CLASS_RE` → `virtual:undot/navigation` is `import '@undot/navigation'` or empty).
- **Queries** (`UNavigationSystemV1`, per world via `GetCurrent(World)`; static UFUNCTIONs = Blueprint library nodes): FindPathSync /
  `FindPathToLocationSynchronously` (straight path, partial flag), `ProjectPointToNavigation` (DefaultQueryExtent 50 × 50 × 250),
  `GetRandomReachablePointInRadius` (disc samples projected and connected by a complete path), `GetRandomPointInNavigableRadius`,
  `GetPathLength`, `NavigationRaycast`.
- **Path smoothing** (`navigation/src/PathSmoothing.ts`, `FRecastNavMeshData.FindPath(..., bSmooth)`; Project Settings ▸
  Navigation System ▸ Path Smoothing = `[/Script/NavigationSystem.NavigationSystemV1] bEnablePathSmoothing`, default on,
  `UNavigationSystemV1.IsPathSmoothingEnabled()`, per query `FindPathSync(Start, End, bSmooth)`). Detour's A* positions nodes at
  polygon edge midpoints; on the one-tile nav mesh (polygons up to 12 m) the cheapest corridor can go round the far side of a prop
  although the straight line is walkable, and findStraightPath only string-pulls inside the corridor it gets. `FNavPathSmoother`
  mirrors the tile in JS (vertices XZ, polygon vertex / neighbour lists, areas, flags — built lazily per nav data, so editor-built
  and prebuilt `.unavmesh` data give identical paths) and runs **Theta\*** over polygons: one node per polygon, placed on its entry
  portal where the anchor → goal line crosses it (else the better portal end, 1 cm inside); a neighbour links to the current node's
  anchor when a JS port of `dtNavMeshQuery::raycast` (2D walk over polygon links, 0.05 cm tolerance, must end in the target polygon
  or across the portal) stays on allowed polygons, cost = Σ length inside each polygon × its area cost, else to the current node
  (segment inside the convex polygon); nodes compare by g + h (positions depend on the parent). The corridor = the polygons crossed
  by the anchor segments (loops cut), string-pulled by Detour. **Never worse than before**: Detour's own corridor is also pulled and
  kept when its cost is lower (both measured by `CorridorSegmentCost`: clip each straight segment against its corridor polygons),
  skipped when the smoothed path costs straight distance × the cheapest area cost (cannot be beaten). **Costs rule**: shortcuts
  cross a higher-cost area only when cheaper than the corridor around it (same costs as Detour's filter); excluded areas (costs
  ≥ 1e29) are impassable — stricter than Detour's filter, which only prices them at 1e30 (a Detour corridor through one has no
  measurable cost and never wins; with smoothing off such a corridor is still returned, as before). Partial paths: the node
  closest to the goal (like Detour's last best node), ending at the closest point of its polygon. Unsupported (falls back to
  Detour): several tiles, off-mesh connections, external links (none exist today). Cost: ~20–30 µs per query vs ~10 µs Detour-only
  (bench: `UNDOT_NAV_BENCH=1 node scripts/test.mjs path-smoothing`); search arrays are preallocated typed arrays (generation
  stamps), the provider wrapper still allocates its usual result objects. Path following needs no change: every path producer
  (AI MoveTo, BT Move To, SimpleMoveToLocation, Find Path nodes, re-paths) goes through `FindPathSync`.
- **Drawing**: `ARecastNavMesh.RenderingComp` (`UNavMeshRenderingComponent`) holds the provider's debug geometry (detail triangles with
  areas, polygon edges, border edges); `render-playcanvas/src/NavMeshProxy.ts` draws it DrawOffset above the surface when the view's
  `ShowFlags.Navigation` is on (viewport Show ▸ Navigation, P). Editor: `editor/NavigationEditor.ts` rebuilds 250 ms after
  'world' / 'properties' / 'level' notifications and polls every 2 s (payload collision arriving), Build ▸ Build Paths, Place Actors
  factories (the first bounds volume also places RecastNavMesh-Default).

### Path following and AI controllers (`AIModule/`)
- `UPathFollowingComponent` (on the controller; player controllers get one from `SimpleMoveToLocation`): corner points, segment
  advance (reached or passed), `MovementComponent.RequestDirectMove(Velocity)` (default implementation on `UPawnMovementComponent`: an
  input vector scaled by speed / max speed, bypassing SetIgnoreMoveInput), arrival = AcceptanceRadius (+ agent / goal radius) in 2D with a
  height check, block detection, re-path toward a moving goal actor, `OnRequestFinished(RequestID, EPathFollowingResult)`.
  `AController.StopMovement` aborts it (UE).
- `AAIController`: `MoveTo(FAIMoveRequest)` / `MoveToActor` / `MoveToLocation` (goal projected on the nav mesh, straight line without a
  nav mesh), `ReceiveMoveCompleted` + `OnMoveCompleted` (also for AlreadyAtGoal), focus priorities Default < Move < Gameplay
  (path following sets the Move focus unless strafing; the control rotation follows the focal point, the pawn `FaceRotation`s),
  `UseBlackboard` / `RunBehaviorTree` (components `BlackboardComponent` / `BTComponent` added on demand), `BehaviorTreeAsset` (Undot
  convenience: run on possession). `APawn.AutoPossessAI` (default PlacedInWorld) / `AIControllerClass` (default AIController):
  checked right before the pawn's BeginPlay; "placed" = not `_bTransient` (loaded with the level).
- Perception-lite: `UAIPerceptionComponent` + `UAISenseConfig_Sight` updates every `UpdateInterval` (0.15 s), targets = the world's pawns
  (registry fed by OnActorSpawned / OnActorDestroyed), radius / lose radius / peripheral half angle around the body's forward, a
  Visibility line trace from the eyes; affiliation: no teams → Neutral.

### Blackboard and Behavior Tree assets
- `UBlackboardData` (`Class: "BlackboardData"`, FileVersion 1): `Parent` (blackboard ref), `Keys: FBlackboardEntry[]` =
  `{ EntryName, EntryDescription?, EntryCategory?, KeyType: { "$class": "/Script/Engine.BlackboardKeyType_<Bool|Int|Float|String|Name|
  Vector|Rotator|Object|Class|Enum>", BaseClass? / EnumName? }, bInstanceSynced? }`. Parent keys come first (key ids). New blackboards
  get `SelfActor` (Object, Actor). Unset vectors / rotators are `null` at runtime (`GetValueAsVector` returns FAISystem::InvalidLocation).
- `UBehaviorTree` (`Class: "BehaviorTree"`, **FileVersion 1**): `BlackboardAsset`, `RootNode` = the root composite, an inline instanced
  node tree; every node `{ "$class", NodeGuid (32 hex, stable: selection / debugger), NodePosX / NodePosY (editor), NodeName?,
  ...UPROPERTY delta }`; composites have `Children`, composites and tasks have `Decorators` (guard entering the node) and `Services`;
  `EditorOrphans` = unconnected editor nodes (ignored at runtime); `RootPosX / RootPosY`. Children order = execution order (the editor
  sorts by X). Blueprint node classes are referenced by their Blueprint asset (`$class` = GUID / path), so builds follow them.
  `FBlackboardKeySelector` saves only `SelectedKeyName` (resolved by name against the tree's blackboard when instanced). Format
  changes bump `BEHAVIOR_TREE_FILE_VERSION` and migrate in `PostLoad`.
- **Execution** (`UBehaviorTreeComponent`): each node is instanced per component (properties copied from the asset node; composites share
  the asset's `Children` list), `NodeMemory` = a plain object per node. Contexts: the main tree + one per running Simple Parallel
  background branch. Search: composite `GetNextChildHandler(memory, prevChild, lastResult)` (or a child override set by Loop / aborts);
  a child whose decorators fail counts as Failed; entering activates decorators (OnNodeActivation, Self observers) and services
  (BecomeRelevant, optional tick on search start); tasks return Succeeded / Failed / InProgress (latent: `FinishLatentTask`); a finished
  node runs its decorators' OnNodeDeactivation / OnNodeProcessed (Force Success) and passes the result up. The root returning restarts
  the tree on the next tick. Observers: `GetObservedKeyIDs()` decorators register blackboard observers; Self while their node runs
  (condition false → abort the node, the parent continues as if it failed; ValueChange + still true → restart it), Lower Priority after
  the node was passed while its parent composite runs (condition becomes true → abort the running branch and restart at the decorated
  node). `CanAbortLowerPriority` is false for Sequence / Simple Parallel. Requests queue and run at the next tick, highest priority
  (lowest execution index) first; a task's `AbortTask` may return InProgress (latent abort, `FinishLatentAbort`). Time Limit / Cooldown /
  custom decorators use `RequestAbortDecoratedNode` / `RequestExecution`. Run Behavior instances its subtree inline.
  `UBehaviorTreeComponent.Running` + `GetActiveNodeGuids()` feed the editor's debugger.
- Blueprint nodes: `UBTTask_BlueprintBase` (ReceiveExecuteAI / ReceiveTickAI / ReceiveAbortAI, FinishExecute, FinishAbort; a task without
  ReceiveExecuteAI succeeds at once), `UBTDecorator_BlueprintBase` (PerformConditionCheckAI or `bConditionResult`, execution start /
  finish / tick events; observer aborts by ticking), `UBTService_BlueprintBase` (activation / tick / deactivation). They compile with
  the Kismet compiler like any Blueprint (implementable events of a UObject parent; the node's Outer is the component, so world-context
  functions and Delay work).

### Editor (`editor/src/content/ai`)
`AIContent.tsx` (asset types "Artificial Intelligence", the `BlackboardKeySelector` Details combo), `BehaviorTreeEditor.tsx` (model
from the asset, edits = asset transactions on the tree, New Task / Decorator / Service = `CreateBlueprintAsset` with the BP bases,
debugger dropdown over `UBehaviorTreeComponent.Running`, BLACKBOARD / BEHAVIOR TREE modes, Ctrl+S saves tree + blackboard),
`BTGraph.tsx` (dedicated top-down canvas — the left-to-right `graph/` component is not used: deterministic node sizes, wires from the
bottom pin to children's top pins, marquee, drag / connect / Alt+click break, searchable context menus, debug highlight),
`BlackboardEditor.tsx` (keys list + Blackboard Details, the BT editor's Blackboard panel with live values).
Tests: `core/tests/behavior-tree.test.ts`, `navigation/tests/navigation.test.ts`, `navigation/tests/ai-movement.test.ts`,
`core/tests/character-templates.test.ts` (TopDown click-to-move around a block, ThirdPerson patrol / chase); e2e `scripts/e2e/ai/*`.

## 13. Niagara particles **(contract)** — `core/src/Niagara`, `render-playcanvas/src/NiagaraProxy.ts`, `editor/src/content/niagara`
UE's Niagara, simulated on the CPU or on the GPU (Sim Target GPUCompute Sim, "GPU simulation" below). Systems are ordinary assets
(no compiled scripts): the modules are instanced UObjects whose `@UPROPERTY` inputs the simulation reads (CPU) or that are translated
to GLSL from the same objects (GPU), so editor, PIE, Node tests and game builds run the same stacks.

### Asset format (`Class: "NiagaraSystem"`)
- `NiagaraVersion` (int, CDO 0; every creator writes `NIAGARA_SYSTEM_VERSION` = 1; absent = 1 — migrations go in `UNiagaraSystem.PostLoad`),
  `Emitters` (instanced `UNiagaraEmitter`), `UserParameters` (`FNiagaraUserParameter { Name (no "User."), Type: Float | Int | Bool | Vector |
  LinearColor, FloatValue, BoolValue, VectorValue, ColorValue }`), system properties `WarmupTime` / `WarmupTickDelta`, `bFixedBounds` /
  `FixedBounds`, `ThumbnailTime` (simulated seconds of the Content Browser thumbnail).
- `UNiagaraEmitter` (`{ "$class": "/Script/Engine.NiagaraEmitter", ... }`): `EmitterGuid`, `EmitterName`, `bIsEnabled` (handle),
  `bLocalSpace`, `bDeterminism` / `RandomSeed`, `SimTarget` (CPUSim | GPUComputeSim), `CalculateBoundsMode` (Dynamic | Fixed) / `FixedBounds`,
  `MaxParticleCount` (hard cap ≤ 4 M; CPU memory grows up to it, GPU state textures hold that many slots), the stack groups `EmitterSpawnModules` / `EmitterUpdateModules` /
  `ParticleSpawnModules` / `ParticleUpdateModules` (instanced `UNiagaraModule*`, in execution order) and `Renderers`
  (instanced `UNiagaraRendererProperties*`).
- Every module: `ModuleGuid`, `bEnabled`, `InputBindings: { InputName, ParameterName }[]` (module input linked to a user parameter),
  plus its UE inputs as UPROPERTYs. Curves are `FRichCurve { Keys: FRichCurveKey { Time, Value, InterpMode: RCIM_Linear | RCIM_Constant |
  RCIM_Cubic (auto tangents) }[] }` (reusable by item 14) and colour gradients `FNiagaraColorCurve { ColorKeys: { Time, Color }[], Alpha: FRichCurve }`.
  Renderers: `RendererGuid`, `bIsEnabled`, `SortOrderHint`; sprite `Material`, `Alignment` (Unaligned | VelocityAligned), `FacingMode`
  (FaceCamera | FaceCameraPlane | CustomFacingVector), `PivotInUVSpace`, `SortMode` (None | ViewDepth | ViewDistance), `SubImageSize`
  (columns × rows); mesh `Meshes: { Mesh, Scale }[]`, `bOverrideMaterials` / `OverrideMaterials`, `FacingMode` (Default | Velocity |
  CameraPosition); ribbon `Material`, `FacingMode` (Screen | Custom), `UV0TilingDistance`. References are GUID strings, so the build ships
  systems with their materials / textures / meshes like any asset.
- Modules (class `NiagaraModule<Name>`, stack usages in `static Usages`): Emitter State (read by the simulation: loop behaviour Infinite |
  Multiple | Once, duration, count, delay, inactive response Complete | Kill), Spawn Rate, Spawn Burst Instantaneous, Initialize Particle,
  Shape Location (sphere / box / cylinder / cone / ring-disc / torus, surface or volume, offset, rotation), Add Velocity (linear + randomness
  / from point / in cone), Particle State, Gravity Force, Drag, Curl Noise Force (cheap analytic divergence-free field), Vortex Velocity,
  Solve Forces and Velocity, Collision (ground plane, or line traces against the physics scene capped per frame — falls back to the plane
  without a physics scene), Kill Particles in Volume, Color, Scale Color, Scale Sprite Size, Scale Mesh Size, Sprite Rotation Rate, SubUV
  Animation, Dynamic Material Parameters. Like UE, nothing moves without Solve Forces and Velocity and nothing dies without Particle State
  (`UNiagaraEmitter.GetIssues()` / the editor's Compile report them).

### Simulation (`NiagaraSimulation.ts`, `NiagaraDataSet.ts`)
- `FNiagaraSystemInstance` (one per component) → `FNiagaraEmitterInstance` per enabled emitter → `FNiagaraDataSet`: one `Float32Array` per
  attribute (position, velocity, colour, age / lifetime / normalized age, mass, sprite size, rotation, mesh scale, SubUV index, dynamic
  parameters, per-particle seed, initial colour / size / scale, per-frame force / drag / velocity additions) + `ID` / `Kill`. Capacity doubles
  up to `MaxParticleCount`; removal is a swap from the end, or stable when a ribbon renderer needs spawn order.
- Per step and emitter: lifecycle windows (`WindowStart / End` in loop time: bursts fire when `Start < SpawnTime <= End`, Spawn Rate
  integrates the overlap; a step crossing a loop end yields two windows) → Emitter Update modules (`SpawnCount`) → spawn (defaults, Particle
  Spawn modules in system-local space, then moved to world space for world-space emitters, initial values saved) → per-frame attributes reset
  to the initial values → Particle Update modules → compaction. Inactive + no particle = Complete; all emitters complete = system complete.
- **Fused Particle Update** (`NiagaraFusedUpdate.ts`, default; `GNiagaraFusedUpdate.bEnabled = false` = the per-module reference): when
  every enabled update module is an engine module with an op (all built-ins except Collision ▸ Scene Trace), the stack becomes op codes
  run block by block (1024 particles: reset of only the attributes an op touches, then each op as a tight loop — the block stays in cache);
  no eval / `new Function`. Peephole: without Curl Noise, ≤ 1 Gravity and ≤ 1 Drag before the single solver are read by it as constants
  (`Math.fround` keeps the stored-float32 results). Same results as the module loops (`tests/niagara-fused.test.ts`): a module's math
  changes in both places.
- No per-frame allocation: modules loop over typed arrays, curves are baked into 128-sample tables by `Prepare()` when the instance is
  (re)built, user-parameter bindings write into per-instance shadow objects (`Object.create(module)`), never into the asset.
- Edits bump `UNiagaraSystem._Version` (`PostEditChangeProperty` of the system, an emitter, a module or a renderer walks the Outer chain;
  undo calls `PostLoad`): running instances rebuild and restart (UE's reset on change). Random streams are seeded from `RandomSeed` with
  `bDeterminism`, else randomly.

### Component, actor, library
`UNiagaraComponent` (`Asset`, `OverrideParameters`, `bAutoActivate`; `Activate(bReset)`, `Deactivate` (stop spawning, finish),
`DeactivateImmediate`, `ResetSystem`, `ReinitializeSystem`, `SetAsset`, `SetPaused`, `AdvanceSimulation(TickCount, Dt)`,
`SetVariableFloat / Int / Bool / Vec3 / LinearColor` ("User." optional), `OnSystemFinished`, `bAutoDestroy`) ticks in TG_DuringPhysics
in game worlds. Editor / preview worlds never tick components: the render proxy calls `_TickFromRenderer()` (real time, auto-activated
systems loop) unless `bAutoTickInEditor` is off (Niagara editor preview, thumbnails). `CalcLocalBounds` follows the live particles
(thumbnails, framing, focus). `ANiagaraActor` = `NiagaraComponent0` (root) + editor billboard `Sprite`. `UNiagaraFunctionLibrary.
SpawnSystemAtLocation` (a transient holder actor destroyed with bAutoDestroy) / `SpawnSystemAttached`.

### Rendering (`NiagaraProxy.ts`)
`FNiagaraSceneProxy` is a `Scene.DynamicProxies` member: `UpdateDynamicData(View)` (the view being prepared) writes every enabled
renderer of every emitter into its own dynamic vertex buffer — 14 floats per vertex: position, normal, UV0, UV1, RGBA colour (float, HDR) —
with an index buffer prefilled per capacity, uploads only the used bytes and sets a custom AABB (or the fixed bounds) for culling. Geometry
is computed in UE space and written through coords.ts (`UEToPCPositionInto`). Vertex streams are the material contract: vertex colour =
Particles.Color (`Particle Color` expression = `ud_VertexColor()`), UV0 = the SubUV frame's UVs (`Particle SubUV` = a texture sample at UV0),
UV1 = Dynamic Material Parameters 1–2 (`Dynamic Parameter` Param1 / Param2; Param3 / 4 are the expression's defaults). Default materials
(no material set): unlit soft-round translucent sprite / ribbon materials, lit vertex-coloured mesh material.

### GPU simulation (`NiagaraGpuTranslator.ts`, `NiagaraGpuSimulation.ts`, render `NiagaraGpu.ts`)
- **When**: `SimTarget = GPUComputeSim` and `GNiagaraGpuSim.bAvailable` (set by the first Niagara proxy of a device: WebGL2 + float
  colour targets + 4 MRT, `InitNiagaraGpuSupport`). Otherwise — Node, old devices, WebGPU, a ribbon renderer, a module without a
  translation (`GetNiagaraEmitterGpuStatus(E).Fallback`) — the emitter runs the same modules on the CPU (logged once, `LogNiagara`).
  Instances built before the device was known are rebuilt once by the proxy (`ReinitializeSystem`).
- **CPU side** (`FNiagaraEmitterInstance.Gpu: FNiagaraGpuEmitterState`): life cycle + Emitter Spawn / Update modules stay on the CPU;
  each Tick queues a step record (17 floats: kind, dt, system age, spawn count, ring head, random-stream position, used slots, system
  transform). Allocation = a ring over MaxParticleCount slots; spawning is clamped so it never overwrites a live particle (the CPU keeps
  the spawn batches of the last MaxLifetime seconds — Initialize Particle's lifetime, ∞ without Particle State — = `LiveEstimate()`, what
  `GetNumParticles` reports). Reset / Kill queue a reset record. No consumer (unrendered world) → the queue restarts at 4096 records.
  GPU emitters always cull by their fixed bounds (`CalcWorldBounds`); `ComputeNiagaraEmitterBounds` / `SetNiagaraFixedBounds`
  (NiagaraFixedBounds.ts, editor "Set Fixed Bounds") measure them with a CPU run.
- **Translation** (`CompileNiagaraGpuEmitter(SpawnModules, UpdateModules, bLocalSpace)` → `FNiagaraGpuProgram { Code, Key, Uniforms,
  Curves, RandomCallsPerParticle, Modules, Issues, Unsupported }`): a translator per module class (`RegisterNiagaraGpuModule`; custom
  modules may implement `GetGpuCode(M, Ctx)`) returns Spawn / Restore / Update GLSL blocks over particle globals named like the data set
  (P, V, C, Age, Lifetime, NAge, Mass, SS, Rot, MS, SubUV, Dyn0/1, Seed, IC, IS, IMS, F, Drag, VA, bKill). Enums / structural bools are
  compile-time branches; numbers / vectors / colours are uniforms (`u<i>_<Prop>`) read every step from the instance's module shadows
  (user parameter bindings work); curve tables (`_Lut` baked by Prepare) are rows of a 128-wide RGBA32F texture sampled like `SampleLut`.
  Emitter modules translate to nothing (CPU). The program key is a hash of the code (PlayCanvas shader cache).
- **Random parity**: `FNiagaraRandom` is mulberry32 = counter-based: value n of the stream = hash(state0 + (n+1)·0x6d2b79f5). Each spawn
  module declares how many stream values it draws per particle (`RandomCalls`, tested against the CPU modules); the shader computes the
  index like the CPU's order (seeds of the batch, then module by module): `RandBase + Count·(1 + previous calls) + j·calls + k`, with
  IEEE round-to-nearest uint→float (`ng_U01`). A deterministic emitter spawns bit-identical particles; positions match the CPU to ~0.01
  cm after 20 frames (`scripts/e2e/niagara/demo-gpu.js` read-back). Not stream-exact: random Mass / Mesh Scale (seed hash, not stored),
  Add Velocity From Point at the origin itself (hash direction).
- **Texture layout** (W = min(1024, slots) per row): state ×2 ping-pong, RGBA32F — S0 Position.xyz + Age, S1 Velocity.xyz + Lifetime (< 0 =
  dead / free), S2 initial colour, S3 initial sprite size.xy + rotation + seed. Display (written once per frame by the last step), RGBA16F
  when renderable — D0 colour, D1 sprite size.xy + SubImageIndex + DynParam1, D2 DynParam2 + mesh scale.xyz. Mass, initial mesh scale and
  spawn-only SubUV / dynamic parameters are rebuilt each frame (`ng_Restore`); NAge from Age / Lifetime when Particle State runs.
- **Passes** (fragment shaders, `RenderPassShaderQuad` per target, viewport = the rows holding used slots): update (reads the current set,
  writes the other: spawn slots in [head, head + count) run Spawn blocks + to-world, live slots Restore, then all run the per-frame reset +
  Update blocks; killed → Lifetime −1) and, on the frame's last step, display (same code with `NG_DISPLAY_PASS`, 3 outputs). Why not
  transform feedback: no random access / free-slot spawning, one output stream; float targets + MRT give both (PlayCanvas' own GPU
  particles work the same way).
- **Rendering** (`FNiagaraGpuDraw`): one instanced draw per sprite / mesh renderer, no instance buffer (`setInstancing(true)`, count = used
  slots, `gl_InstanceID` = slot or sorted slot). The renderer's material (FMaterialCache) is copied into a "GPU particles" variant
  (`GetNiagaraGpuMaterial`, re-copied when render / texture versions change) whose `transformCoreVS` / `transformVS` / `normalCoreVS` /
  `uv0VS` / `uv1VS` chunks fetch the particle texels, build the camera-facing quad / oriented mesh exactly like the CPU writers, and
  `#define` `vertex_color` / `vertex_texCoord0/1` / `vertex_normal` to per-particle values after PlayCanvas declared the attributes — so
  material graphs (Particle Color / SubUV / Dynamic Parameter), fog, lighting, picking and exposure are unchanged (WPO is ignored on GPU
  particles). Dead slots leave the clip volume. Sort Mode ≠ None: bitonic sort of (key, slot) in RGBA32F per view (cached by state version
  + camera). Culling: the fixed bounds as custom AABB.

### Editor
`content/niagara/NiagaraContent.tsx` (asset type FX ▸ Niagara System + New system from template window, thumbnails, Place Actors ▸ Visual
Effects ▸ Niagara Actor, Details previews of curves), `NiagaraEditor.tsx` (the Niagara System Editor; every edit = one asset transaction),
`CurveEditors.tsx` (float curve + gradient editors). Templates: core `BuildNiagaraSystemFromTemplate(System, ENiagaraSystemTemplate, Materials)`
(GPUSparks = a GPU emitter). GPU emitters: "GPU" badge on their overview node (`.ne-node-gpu`, striped when running on the CPU), module
warnings from `GetNiagaraGpuModuleIssues`, toolbar Set Fixed Bounds (`#ne-set-fixed-bounds`).
Content Browser drops / Place in Level → `ANiagaraActor` (`ActorFactories.SpawnFromAsset`).

## 14. Data Tables, User Defined Structs / Enums, Save Games, Editor Utilities **(contract)** — `core/src/Data`, `core/src/Blutility`, `editor/src/content/data`, `editor/src/scripting`, `editor/src/api.ts`

### Data Tables (`core/src/Data/DataTable.ts`, `DataTableUtils.ts`)
- Asset format (`Class: "DataTable"` or `"CompositeDataTable"`, FileVersion 1):
  ```ts
  Properties: {
    RowStruct: 'PickupRow' | '<User Defined Struct GUID>' | '/Game/Data/S_Loot',   // native struct name (/Script/X.Name and FName accepted)
    Rows: { RowName: string; Values: Record<string, unknown> }[],                    // array keeps the order; Values = EVERY member (no delta)
    ImportKeyField?, bIgnoreExtraFields?, bIgnoreMissingFields?,                       // DataTable Options
    ParentTables?: string[]                                                            // composite tables only (no rows of their own)
  }
  ImportData?: { SourceFile: 'DT_X.csv', SourceFileTimestamp, Options }                // top-level, editor only (Reimport)
  ```
  Values use PropertyIO's JSON (asset refs = GUID strings, so builds follow them). `Rows` is a UPROPERTY accessor: reading serializes the
  live row objects, writing replaces the raw rows; row objects are parsed lazily per struct identity + User Defined Struct `_Version`
  (member changes re-read the raw rows: renames through `FormerlySerializedAs`, new members get defaults). Rows of an unresolved struct
  are kept verbatim. Editing API (FDataTableEditorUtils role): `AddRow`, `RemoveRow`, `RenameRow`, `DuplicateRow`, `MoveRow`, `SetRows`,
  `SetRowStruct` (re-reads rows by member name), `Changed()` after in-place edits (commits the raw rows, `UDataTable.OnDataTableChanged`).
- Reading: `FindRow<T>(RowName, ContextString, bWarnIfRowMissing = true)` (UE's warning text), `GetRowNames`, `GetAllRows`, `ForeachRow`,
  `GetRowMap`, `FDataTableRowHandle.GetRow`. Row structs: `@USTRUCT() class FMyRow extends FTableRowBase` (optional `OnPostDataImport`)
  or any User Defined Struct (`GetRowStructCandidates`). `UCompositeDataTable` merges `ParentTables` (later tables win).
- CSV / JSON (UE's formats): CSV header `---` + member names, values in UE text (`ExportPropertyText` / `ParseUEText`: `True` / `False`,
  enums by authored name — display names for User Defined Enums —, structs `(X=1,Y=2)`, arrays `(a,b)`, maps `((k,v),...)`, refs by
  `/Game/...` path or `Class'/Game/X.X'`, `None`), RFC 4180 quoting. JSON `[{ "Name": row, member: value }]` (math structs as named
  objects). Import (`ParseDataTableCSV` / `ParseDataTableJSON` → rows + problems; `CreateTableFromCSVString` / `...JSONString` apply)
  matches columns by name / former name / display name, reports UE-like problems (missing / extra columns, bad values, unknown
  enumerators, unresolved assets, duplicate / empty names) and stores resolved asset paths as GUIDs.
- Blueprint: `UDataTableFunctionLibrary` (Get Data Table Row Names, Does Data Table Row Exist, column helpers) and the K2 node
  `GetDataTableRow` (`Defaults.DataTable` literal → Out Row typed by its struct; a linked table → wildcard Out Row that adopts a struct =
  `Data.RowStructType`; pins `execute`, `RowFound`, `RowNotFound`, `DataTable`, `RowName` (with `Options` = the table's row names:
  `FK2Pin.Options` = a combo in the K2 schema), `OutRow` (a copy of the row)).
- Build: `buildPlan` follows the GUIDs / paths in rows like any asset JSON, and ships the User Defined Struct / Enum assets whose NAME
  appears as a JSON string in shipped assets (pin types / members name them by name).

### User Defined Structs / Enums (`UserDefinedStruct.ts`, `UserDefinedEnum.ts`, `UserDefinedTypes.ts`)
- `UserDefinedStruct` (FileVersion 1): `Properties: { Members: { VarName, VarGuid (stable), VarType (FEdGraphPinType), DefaultValue?
  (PropertyIO JSON), ToolTip?, FormerNames?, bMultiLine? }[], StructDescription? }`. Registers a `UScriptStruct` named like the asset
  (one generated value class per asset, kept across edits; members are `_OwnProperties` with lazy types from `PinTypeToPropertyType`).
  `RenameMember(Guid, Name)` records the old name in `FormerNames` (→ `FormerlySerializedAs`).
- `UserDefinedEnum` (FileVersion 1): `Properties: { Enumerators: { Name: 'NewEnumerator<N>', DisplayName, ToolTip? }[], EnumDescription? }`.
  Registers a `UEnum` named like the asset; value = N of the internal name (reordering keeps runtime values); saved values use the
  internal names, editors / CSV use display names (`UEnum.GetValueByName` accepts both).
- `FUserDefinedTypes.Sync()` runs on every `AssetRegistry.OnAssetsChanged` (and lazily from `FindRowStruct`): loads every enum, then every
  struct asset (they register themselves) and unregisters types whose asset is gone. A native struct / enum of the same name wins.
- `TMap<K, V>` property kind (`TMap('name', 'int')`, value = a JS `Map`): PropertyIO writes scalar-keyed maps as JSON objects, others as
  `[[k, v], ...]`; Details shows a read-only count; no Blueprint Map pins yet.

### Save games (`core/src/Data/SaveGame.ts`)
- `USaveGame` (TS subclass, or a Blueprint with variables); `UGameplayStatics.CreateSaveGameObject / SaveGameToSlot / LoadGameFromSlot /
  DoesSaveGameExist / DeleteGameInSlot / AsyncSaveGameToSlot / AsyncLoadGameFromSlot` forward to `SaveGameStatics`; K2 nodes
  `AsyncSaveGameToSlot` / `AsyncLoadGameFromSlot` (latent, Event Graph only: `then` + `Completed`, outputs `bSuccess` / `SaveGame`).
- `FSaveGameSystem`: an in-memory slot cache written through to an `FSaveGamePlatform` — `FIndexedDBSaveGamePlatform` (database
  `UndotSaveGames`, store `SaveGames`, key = slot key, value = slot text), `FLocalStorageSaveGamePlatform` (`UndotSaveGame:<key>`),
  `FMemorySaveGamePlatform` (Node). Slot key = `<ProjectName>/<Namespace>/<UserIndex>/<SlotName>`. Hosts `await Initialize({ ProjectName,
  Namespace })` before play (loads the namespace, so the UE-style synchronous API works): the game player uses `Game`
  (runtime/src/GameEngine.ts), PIE `Editor` (editor/PlaySession.tsx). `Flush()` waits for pending writes.
- Slot format (contract): `{ FileVersion: 1, SaveGameClass: '/Script/Module.MySave' | <Blueprint GUID>, SavedAt, Properties }` — complete
  values of every non-transient UPROPERTY; assets by package path, actors `{ $actor: Name }` (resolved in the WorldContext's world on load).

### Editor Utilities and the editor scripting API
- Core `Blutility/EditorUtilities.ts` (package `/Script/Blutility`): `UEditorUtilityObject` (`Run`), `UAssetActionUtility` /
  `UActorActionUtility` (`SupportedClasses`), `UEditorUtilityWidget` (`TabDisplayName`; `Run` after its tab opened), assets
  `EditorUtilityWidgetBlueprint` (a Widget Blueprint) and `EditorUtilityBlueprint`; `IsEditorUtilityClass` (static `bIsEditorUtility`).
- `@undot/editor` = `packages/editor/src/api.ts` (browser-only; aliased by the Vite plugin and project tsconfigs): the editor scripting
  libraries (`scripting/EditorScriptingLibraries.ts`: `UEditorUtilityLibrary`, `UEditorLevelLibrary`, `UEditorAssetLibrary` — UCLASS libraries
  with `static EditorOnly = true`: the Blueprint action menu offers them to editor utility Blueprints only; file operations start at once and
  complete asynchronously, `*Async` variants return promises), `RegisterMenuEntry(Menu, FToolMenuEntry)` (`scripting/ToolMenus.ts`,
  UToolMenus — menus `LevelEditor.MainMenu.Tools` / `.Window`, `LevelEditor.LevelEditorToolBar.User`, `LevelEditor.ActorContextMenu`,
  `ContentBrowser.AssetContextMenu`; hosts call `GetToolMenuEntries(Menu, Context)`), `RegisterNomadTabSpawner` +
  `EditorShell.OpenNomadTab(Id)` (`editor/NomadTabs.ts`; DockArea panel `nomad:<Id>` with `params.TabId`, kept in the saved layout),
  `RunEditorUtilityWidget`, `RunEditorUtilityBlueprint`, and re-exports of the existing registries.
- Editor Utility Widgets run in the nomad tab `EditorUtilityWidget:<guid>`: `CreateWidget(EditorWorld, GeneratedClass)`, `_SetOnScreen(true)`,
  `Run()`, then every frame `_TickWidget` + a non-design-time `FSlateDOMRenderer` (input works); `UBlueprint.OnCompiled` rebuilds it.
  Scripted actions: Call In Editor functions (TS `@UFUNCTION({ CallInEditor: true })`; Blueprint function graphs with `bCallInEditor` are
  `_OwnFunctions` of the generated class, which also makes them Details buttons) of utility classes (TS + Blueprints deriving from the
  base), filtered by `SupportedClasses`, run on a fresh instance inside one level transaction.
- Editor-only project code: modules declared `"Type": "Editor"` in the `.uproject` / `.uplugin` (`Source/<Name>Editor/`) are loaded by the
  editor (`virtual:undot/project-source`) and dropped from game builds (`listSourceFiles({ game: true })`); only they may import
  `@undot/editor`. ThirdPerson sample: `Source/ThirdPersonEditor` (ULevelStatsWidget ← `EUW_LevelStats`, Tools ▸ Level Stats,
  UThirdPersonAssetActions), generated by `templates/.generator/EditorUtilitySamples.ts`.

### Editor (`editor/src/content/data`)
`DataContent.tsx` (asset types Data Table / Composite Data Table (Miscellaneous), Structure / Enumeration (Blueprint), `RegisterImportHandler`
for `.csv` / `.json` (content/Import.ts extension point), Reimport / Export actions, auto reimport when the source changes, Blueprint
actions), `DataImport.tsx` (DataTable Options, Pick Row Structure, import / reimport / export), `DataTableEditor.tsx`, `UserTypeEditors.tsx`,
`StructProxy.ts` (struct values are edited through a proxy UObject class whose properties are the struct's: Row Editor, Default Values).
Tests: `core/tests/data-table.test.ts`, `core/tests/save-game.test.ts` (fake IndexedDB), `runtime/tests/data-table-build.test.ts`, e2e
`scripts/e2e/data/datatable.mjs`.

## 15. Platforms, plugins, playable ads, smaller builds, hosted editor **(contract)** — `plugins/`, `runtime/vite`, `editor/server/agent.ts`, `editor/src/platforms`, `editor/src/remote`

**Engine plugins** (UE's Engine/Plugins): `<Engine>/plugins/<Name>/<Name>.uplugin`. `listPlugins(projectRoot)` (runtime/vite/project.ts)
returns project plugins (`<Project>/Plugins`, enabled unless the `.uproject` says `Enabled: false`) then engine plugins (`bIsEngine`,
enabled only by a `.uproject` entry `{ "Name", "Enabled": true }` or `"EnabledByDefault": true`; a project plugin of the same name
wins). The engine folder is found by `findEngineRoot()` (`setEngineRoot`, `UNDOT_ENGINE_ROOT`, else walking up from the module / cwd).
Engine plugins are **code only**: their `Source/<Module>` joins `virtual:undot/project-source` (paths `Engine/Plugins/<Name>/Source/...`,
no machine path in builds); `contentRoots` skips them. Their modules are importable as `@undot/plugins/<Name>/...` (Vite alias +
tsconfig path). Descriptor fields shown by Edit ▸ Plugins (`/plugins`, `PluginInfo`): FriendlyName, Description, Category,
VersionName, CreatedBy, Icon (lucide), IsBetaVersion / IsExperimentalVersion, Modules, BuildTargets, DocsURL. `/plugins/enable`
writes the `.uproject` entry only when the state differs from the default (UE behaviour); the page reload applies it.
`"ShipUsagePattern": "<regex>"` (buildPlan `pluginShipPatterns`): an enabled plugin's Source ships only when the regex matches a
shipped level / asset, Config or Source outside the plugin (else `ℹ Plugin 'X' is enabled but nothing shipped uses it`) — the
npm code it imports is dropped with it (Spine plugin, §26). Physics / navigation notes found in its files are still counted.

**Build targets** (`@undot/build`, runtime/vite/buildApi.ts): a target may declare `presets` (`{ id, label, options?, group?, icon? }`):
the editor's Platforms menu shows one Package Project entry per preset; options are rendered as Project Settings ▸ Platforms ▸
<target> (groups from `option.group`) and saved in DefaultGame.ini `[BuildTarget.<id>]`. Plugin build modules run in Node, bundled
with `packages: 'external'` into `<Project>/Intermediate/BuildTargets` — they must not import npm packages (Node can't resolve them
from there); browser code they ship is bundled with `ctx.bundleScript` (resolves from the engine's node_modules).

**Playable Ads** (`plugins/PlayableAds`, README there): `ctx.buildGame({ singleFile: true })` → game.js (IIFE, every chunk inlined) +
cooked files; `Build/pack.ts` packs everything but index.html / Config / .uproject (compiled into game.js) into
`[solid raw DEFLATE section][stored section]` + manifest `{ f: [path, section, offset, size][], d, u, n, b }`; base64 literals ≥ 16 KB of
game.js (Rapier / Recast `-compat` WASM) become `#b64/<i>` binary files and `__undot_b64(i)` calls. The HTML: config script
(`window.__undot_playable_config`), `web/prelude.ts` (creates `window.__undot_playable` = host: Network, Config, bAudioEnabled,
bPaused, InstallApp / GameEnd / GameRetry / On, plus the `undot_*` helpers), the network adapter (`networks.ts`, defines
`window.__undot_channel = { install, ready, end?, retry?, hideCta? }`), the payload chunks (`window.__undot_pack` / `__undot_data`) and
`web/loader.ts` (decode → DecompressionStream('deflate-raw') or fflate → blob URLs; hooks fetch / XHR / media `src` for relative URLs
and its own blob URLs; `FileUrl(path)`; runs game.js once `ready(start)` allows). The runtime half (`Source/PlayableAds/PlayableAdsLibrary.ts`,
shipped because it is a Source module of an enabled plugin) sets `AssetRegistry.ResolveUrl` (core: an optional per-file URL override
of `GetPayloadUrl` / `GetFileUrl`) to the blob URLs, maps the host's pause to `UGameEngine.SetSuspended` (no tick / render, AudioContext
suspended) and mute to the master volume. Outputs per network: `.html`, `.zip` (index.html [+ js/*.js split scripts] [+ config.json]),
Mintegral's nested zip; size checked against `NetworkDef.maxSize` (or the Size Budget option), report `PlayableReport.json`.

**UnityStyle** (`plugins/UnityStyle`, README there; user import `@undot/plugins/UnityStyle/UnityEngine` = the barrel
`plugins/UnityStyle/UnityEngine.ts`, outside `Source/` so no class is registered twice): a Unity / PiaEngine-style API with
**no wrapper objects** — `Augment.ts` adds camelCase members to engine prototypes (`AActor` = GameObject: `transform`, `name` =
label, `tag` = Tags[0], `getComponent*`, `setActive`; `UActorComponent` = Component; `USceneComponent` = Transform: `position`,
`rotation`, `parent`, `translate`...; `UPrimitiveComponent` = Collider + Rigidbody: `isTrigger`, `velocity`, `addForce`), typed
by `declare module '@undot/core'` augmentation. UE's API is PascalCase, so names never collide; references stay engine objects
(a field typed GameObject is a `TObjectPtr(AActor)`). Contracts:
- **Space** (`Convert.ts`, the only conversion): PiaEngine / PlayCanvas space (m, Y up, right-handed, forward −Z) ↔ UE —
  same numbers as `render-playcanvas/src/coords.ts` (the unit test cross-checks them). Math types are PiaEngine's, registered
  as structs `UnityVector2/3/4`, `UnityQuaternion`, `UnityColor` (JSON arrays) — editor customizations key on these names.
- **Classes**: exported `MonoBehaviour` subclasses of Source files need no `@UCLASS`: core `FSourceModules.ClassRegistrars`
  (a hook: options for classes registered without the decorator) calls `RegisterMonoBehaviourClass` → reflected name = the TS
  name (no A / U stripping) or `<Name>Script` when an engine class owns the name (`PlayerController` → `PlayerControllerScript`,
  saved in levels as `/Script/<Module>.PlayerControllerScript`), `ClassGroup: 'Scripts'`, `BlueprintSpawnableComponent`, and
  public fields with plain defaults (number / string / bool / Unity math / arrays of those, not `_x`) become UPROPERTYs;
  `@field` / `@SerializeField` / `@HideInInspector` / `@NonSerialized` / `@Range` / `@Header` / `@Tooltip` map to UPROPERTY
  options (`'gameObject'` → TObjectPtr(AActor), `'prefab'` → TSubclassOf(AActor), `'int'`, enums from `options`).
- **Saved GameObject state**: two accessor UPROPERTYs added to `AActor` by the plugin, `bGameObjectActive` (default true) and
  `GameObjectLayer` (Details ▸ Game Object), plain data — the inactive look (bHidden, no collision, no ticks, scripts disabled)
  is applied when a world's player loop starts or by `setActive`; never rename them (level contract).
- **Player loop** (`PlayerLoop.ts`): one per playing world, created by the first MonoBehaviour BeginPlay (or by
  `FWorldDelegates.OnWorldBeginPlay`, a core hook, when DontDestroyOnLoad objects wait): three `FTickFunction`s — TG_PrePhysics
  priority 20 (Time / Input frame, pending Start, FixedUpdate × n with Time.fixedDeltaTime, trigger / collision Stay + Exit),
  TG_PostPhysics (Start, Update, coroutines), TG_PostUpdateWork priority 100 (LateUpdate, WaitForEndOfFrame, delayed destroys,
  PlayerPrefs write-back). Messages are looked up camelCase then PascalCase (`Messages.ts`). Enabled = UE Activate / Deactivate
  (`bAutoActivate` is the saved checkbox). Physics messages come from `OnComponentBeginOverlap / EndOverlap / Hit` bound once per
  actor; collision Stay / Exit compare bounds (2 cm).
- **Editor module** (`Source/UnityStyleEditor`, Type Editor): `RegisterSourceClassTemplate` (editor api: a wizard parent with its
  own template, no prefix) + `ContentBrowser.AddNewContextMenu` / `FolderContextMenu` entries opening
  `ShowNewSourceClassWizard({ ParentClass: 'MonoBehaviour' })`; Details editors via `MakeNumericStructEditor` /
  `MakeColorStructEditor` (editor api).
- **Builds**: the plugin's runtime module ships only for projects enabling it (plugin Source); `.uplugin`
  `"PhysicsUsagePattern"` / `"PhysicsFeaturePatterns"` (generic, `buildPlan.pluginPhysicsPatterns`) tell the build which Unity
  names in project files need physics (`onTriggerEnter`, `Physics.raycast`, `isKinematic = false`...), and the declaring plugin's
  own Source is not scanned for physics usage (its wrappers name every physics function).

**Physics stripping**: game entries import `virtual:undot/physics` (= `import '@undot/physics'` when `plan.physics`, else empty). `planBuild`
sets `physics` from DefaultEngine.ini `[/Script/Engine.PhysicsSettings] PackagedGamePhysics` = Always / Never / Auto (default): Auto =
`PHYSICS_USAGE_RE` matches a shipped level / asset JSON, Config value or Source file (simulated bodies, characters / pawn movement /
DefaultPawn / GameModeBase, traces / sweeps / overlaps / hit events, forces, constraints...). Without a provider worlds run with
`PhysicsScene = null` (traces find nothing) — the same path as the editor world. `plan.physicsReason` names the first match.
**Physics backend** (Project Settings ▸ Physics ▸ Physics Backend, `PhysicsBackend=Rapier|Builtin`, catalog core
`Physics/PhysicsBackends.ts`): when physics ships, `virtual:undot/physics` imports only the selected provider (`@undot/physics`
= Rapier ≈ 4.1 MB, `@undot/physics-builtin` = collision detection only ≈ 40 KB); the editor / dev server import both and worlds
pick by setting (`FPhysicsModule.GetActiveProvider`). `plan.physicsFeatures` (simulation / constraints found in shipped
content) → `⚠ Physics backend 'Builtin' lacks …` or, on Rapier, `ℹ Physics backend 'Builtin' would do (saves ~4.1 MB)`
(`plan.infos`). Details: physics.md "Physics backends".
**Size report**: `runtime/vite/sizeReport.ts` → `BuildReport.Breakdown` rows `{ Category, Kind: Code | Content, Bytes, GzipBytes, Files }`:
code chunks split by module origin (each category's rendered code minified once with esbuild to weigh it, scaled to the chunk),
content files by extension. `UNDOT_SIZE_MODULES=1` also writes `Saved/BuildModules.json` (minified bytes of every shipped module).

**Engine stripping** (game builds; `UNDOT_NO_ENGINE_SHAKE=1` = the old way, everything kept, to compare). Three layers:
1. *Pure class wrappers* (`runtime/vite/engineTreeShake.ts`): engine sources (`ENGINE_SOURCE_RE`: core, runtime, render-playcanvas,
   physics*, navigation, net) are excluded from Vite's esbuild and compiled by the plugin's `transform` (same options + keepNames).
   `wrapEnginePure` then wraps every top-level class / TS enum with the statements that only complete it — `__name`,
   `__publicField`, `__decorateClass`, `X = __decorateClass(...)`, `X.Member = …`, `let X = _X`, and calls taking it
   (`UENUM('E', E)`, `UClass.Get(X)…`, `RegisterK2Node(…, X)`) — in a `/* @__PURE__ */` IIFE: Rollup drops a class nothing uses
   and runs the group unchanged when it is used. `__name(fn)` of top-level functions is dropped (nothing reads a function's name;
   Vite's final transpile adds names back to what ships), `DEFINE_LOG_CATEGORY` / math constants are pure.
2. *Keep list*: types reached only by NAME. `planBuild` collects identifier-like `words` of everything shipped (levels / assets,
   Config, Source); `scanEngineExports` indexes exported engine classes / enums by their reflection names (`APointLight` under
   "PointLight", `FVector` under "Vector", `UENUM('E', X)` names) plus engine string lookups (`FindByName('Pawn')`,
   `'/Script/Engine.PhysicsSettings'`); `engineKeepImports` turns the matches into imports at the top of
   `virtual:undot/project-source` (`globalThis.__undotEngineKeep = [...]`), skipping modules of left-out feature areas.
3. *Feature areas* (`runtime/vite/engineFeatures.ts` `ENGINE_FEATURES`): Niagara, Paper2D, Landscape, Foliage, Sequencer,
   Skeletal Animation, Pose Search, Behavior Trees / Perception, Blueprints, UMG, Gameplay Tags, Timelines. Their modules register
   things at load (renderer scene proxies, Niagara GPU modules, K2 / Anim Graph node types, struct serializers) that named their
   classes and kept the whole area. `planBuild` searches each `Usage` regex like physics usage (shipped assets are prefixed with
   `"Class":"<class>"`, so Blueprints = a `*Blueprint*` asset ships) → `plan.features` (`Reason` or null). Modules of a left-out
   area get `moduleSideEffects: false`: they ship only if something really uses an export, then with their registrations (Rollup
   keeps a used module's side effects). `Stubs` replace modules that always run (UMG: `runtime/src/UMG/UMGViewportLayer.ts`,
   `ViewportUMGInput.ts` — the viewport talks to UMG only through those two). Safety net: `Markers` (runtime classes such as
   `UNiagaraComponent`) found as keepNames strings in a bundle that left the area out → `generateBundle` fails with
   `FEATURE_RETRY_TAG["Niagara"]` and `buildTargets` `buildGame` rebuilds with `forceFeatures` (report: "Rebuilding with engine
   features …"; `UNDOT_FORCE_FEATURES=A,B` forces by hand, `UNDOT_FEATURE_CHECK=0` skips the check for diagnostics).
4. *Weak references* (`runtime/vite/engineWeakRefs.ts`): `buildStart` compiles every engine module once (reused by `transform`)
   and analyzes them. Weak = `x instanceof UFoo`, the class argument of `CLASS_REGISTRIES` (`RegisterSceneProxy`,
   `RegisterNiagaraGpuModule`, `RegisterBlueprintAssignable`) and `CLASS_LIST_REGISTRIES` (`RegisterMaterialExpressionClasses`), the
   `Type` of `TYPE_REGISTRIES` (`RegisterK2Node`, `RegisterAnimNode`) / `TYPE_TABLES` keys (`ANIM_NODE_PROPERTY_SPECS.X = …`);
   `EDITOR_ONLY_LISTS` pushes (`ANIM_NODE_ACTIONS`) always go. Alive = named by the shipped words / engine lookups, or reached by a
   strong reference from alive code (references inside a class / registry statement count once that owner is alive; top-level
   code always; node types via any string literal of alive code). Dead `instanceof` → `instanceof __UndotDeadClass` (false), dead
   registrations removed; report line `ℹ Engine stripping: N of M … classes and K of L graph node types unused`;
   `UNDOT_SIZE_MODULES=1` writes `Saved/BuildWeakRefs.json`, `UNDOT_NO_WEAK_REFS=1` turns the layer off. A new registry keyed by
   a class or a node type string belongs in those sets (engineTreeShake.ts), or it keeps every class it names.
Rules: engine code must not reach an area from always-running code by value (put the seam in a stubbable module, like UMG);
module-level registrations listing classes of other areas keep those areas (WorldPartition's always-loaded classes now declare
`static bDefaultIsSpatiallyLoaded = false` themselves). To see why something ships: build unminified (`gameBuildConfig({ minify:
false })`) with `UNDOT_FEATURE_CHECK=0` and search the chunk for the class.

**Hosted editor**: `undot build-editor` = `packages/editor/vite.hosted.config.ts` (defines `__UNDOT_HOSTED__`, maps
`virtual:undot/project-source` to `src/remote/HostedSource.ts`, stubs the game-only virtual modules) → `packages/editor/dist`.
`client.ts` stays the single transport seam: in the hosted build `request()` goes through `server/agentConnection.ts`
(`Agent.Fetch` turns `/__undot/api/*` into WebSocket requests and returns real `Response`s), URL helpers (`projectFileUrl`,
`thumbnailUrl`, `texturePreviewUrl`, `lastWebBuildUrl`) point at the agent's `/t/<token>/` file server, `onAssetsChanged` listens to the
agent's event, `AssetRegistry.BaseUrl` = that file server. `undot agent` (`editor/server/agent.ts`, `wsServer.ts` = dependency-free
RFC 6455) listens on 127.0.0.1, token compared in constant time, WebSocket origins = its own + `--editor-url` + `--allow-origin`;
frames = u32 header length + header JSON + payload; requests run `createProjectApi().handle` (every dev-server route, scm included)
plus `/source/compile`; events `hello` (protocol, project, httpBase, source, sourceErrors), `assets-changed { files }`, `source`,
`source-error`. HTTP under `/t/<token>/`: project files (`resolveFile`), GET-only API routes used as URLs (`HTTP_GET_ROUTES`), the
compiled Source (`__undot/source/v<N>/source.js`); `/` serves `packages/editor/dist` when built. `scriptCompiler.ts` bundles
`listSourceFiles(project)` (Editor modules included) like the dev virtual module; `SHARED_MODULES` (`@undot/*`, playcanvas, react...)
read `globalThis.__undot_shared` filled by HostedSource.ts — keep both lists in sync. **Dev-server-only** (not through the agent): the
Project Browser (`/__undot/browser/*`), Vite HMR / `vite:error` (the agent's `source-error` replaces it), the dev pages (gallery /
viewport / content / graph). Anything a future feature adds as a Vite virtual module must also be served by HostedSource.ts / the
hosted config, and new project API routes work through the agent automatically (they live in projectApi.ts).

## 16. Curves, Timelines and Sequencer **(contract)** — `core/src/Curves`, `core/src/MovieScene`, `editor/src/curves`, `editor/src/sequencer`

### Curves (`core/src/Curves`)
- `FRichCurve` (UE's): `Keys: FRichCurveKey[]` (`InterpMode` RCIM_Constant / Linear / Cubic, `TangentMode` RCTM_Auto / User / Break,
  `TangentWeightMode` RCTWM_WeightedNone / Arrive / Leave / Both, `Time`, `Value`, `ArriveTangent` / `LeaveTangent` = value per second,
  `ArriveTangentWeight` / `LeaveTangentWeight`), `PreInfinityExtrap` / `PostInfinityExtrap` (RCCE_Constant, Linear = slope of the first /
  last segment, Cycle, CycleWithOffset, Oscillate), `DefaultValue` (3.402823466e38 = unset). **JSON contract**: a key always writes `Time`,
  `Value`, `InterpMode`, other fields only when not default; the curve writes `Keys` + non-default extrapolation / DefaultValue (old Niagara
  curve JSON reads unchanged). Evaluation = UE's `FRichCurve::Eval`: cubic segments are Beziers with control points `P0 + Leave·dt/3`,
  `P3 − Arrive·dt/3`; weighted segments solve the Bezier's x(t) first; Auto tangents are derived at evaluation like `AutoSetTangents`
  (inner cubic key: slope between its neighbours; first / last key flat; constant neighbours zero) — `AutoSetTangents()` also stores them.
- Curve assets (FileVersion 1): `CurveFloat { FloatCurve, bIsEventCurve }`, `CurveVector { FloatCurves: [X, Y, Z] }`, `CurveLinearColor
  { FloatCurves: [R, G, B, A], AdjustHue / Saturation / Brightness / BrightnessCurve / Vibrance / MinAlpha / MaxAlpha }` (UE's colour
  adjustments, applied by `GetLinearColorValue`; alpha without keys = 1). Blueprint: Get Float / Vector / Linear Color Value, Get Time /
  Value Range.

### Blueprint Timelines (`Curves/Timeline.ts`, `Curves/K2Node_Timeline.ts`)
- Node `{ Type: "Timeline", Data: { TimelineName, TimelineGuid, Timeline: FTimelineTemplate JSON } }` — the template lives in the node
  (copy / paste duplicates it): `TimelineLength`, `LengthMode` (TL_TimelineLength / TL_LastKeyFrame = Use Last Keyframe), `bAutoPlay`,
  `bLoop`, `bReplicated` (stored), `bIgnoreTimeDilation`, `FloatTracks` / `VectorTracks` / `LinearColorTracks` / `EventTracks`
  (`{ TrackName, bIsExternalCurve, CurveFloat | CurveVector | CurveLinearColor | CurveKeys }`: an internal curve is an inline instanced
  curve object `{ "$class": "/Script/Engine.CurveFloat", ... }`, an external one a curve asset GUID — the build follows it).
- Pins: exec in Play, PlayFromStart, Stop, Reverse, ReverseFromEnd, SetNewTime (+ NewTime); exec out Update, Finished, one per event track;
  Direction (ETimelineDirection); one data pin per float / vector / colour track. **Pin id = track name** (the Timeline editor renames links
  with the track).
- Runtime: each instance gets a `UTimelineComponent` named after the timeline (first exec, or at BeginPlay for every instance — Auto Play
  plays then) whose `FTimeline` follows UE's `TickTimeline` / `SetPlaybackPosition`: events fire in [old, new) forwards / (new, old]
  backwards (+ KINDA_SMALL at the ends; no event without movement), Update after every position change, Finished when a non-looping
  end is reached. The callbacks run the node's output chains in the instance's Event Graph frame. Generic compiler hook used:
  `FCompiledNode.BeginPlay(Frame)` (KismetCompiler adds it to the instance's BeginPlay).
- Editor: "Add Timeline..." (Blueprint action provider, actor Blueprints' Event Graph), double-click → Timeline tab (Blueprint editor
  document types, `content/blueprint/BlueprintDocuments.ts`), edits = asset transactions on the Blueprint rewriting the node data.

### Sequencer data (`core/src/MovieScene`)
- `ULevelSequence` (`Class: "LevelSequence"`, FileVersion 1): `MovieScene` (instanced `/Script/MovieScene.MovieScene`): `DisplayRate`
  (FFrameRate, 30/1), `PlaybackRange { Start, End }` and every time **in seconds**, `EditorData { ViewRange, WorkingRange }`,
  `Possessables [{ Guid, Name, PossessedObjectClass }]`, `Spawnables [{ Guid, Name, ObjectTemplate: FActorRecord, SpawnOwnership }]`,
  `ObjectBindings [{ ObjectGuid, BindingName, Tracks: instanced tracks }]`, `Tracks` (master: Event, Fade, Audio, Subsequences),
  `CameraCutTrack`; `BindingReferences [{ ObjectBindingId, ActorName }]` — possessables bind to the actor's **object Name** in the level
  (stable across Outliner label renames, like UE's soft object path); `DirectorClass` (Blueprint of `LevelSequenceDirector`).
- Tracks / sections (`/Script/MovieSceneTracks.*`, UE names): 3D Transform (Translation[3], Rotation[3] = Roll / Pitch / Yaw, Scale[3],
  relative transform of the root; channels without keys keep the initial value), Float / Bool / Color / Vector property tracks
  (`PropertyPath` = `[ComponentName.]Property[.Field]`; set through UE's setter `Set<Property>` when it exists, else assigned +
  PostEditChangeProperty + render state; FColor properties get sRGB), Visibility (bool keys, true = visible; also hides in the editor
  viewport), Camera Cut (`CameraBindingID`), Fade (amount curve + colour), Event (`EventKeys [{ Time, EventName }]`), Audio (Sound, offset,
  volume / pitch; game worlds only), Skeletal Animation (Animation, start offset, play rate, reverse, loop: the mesh is switched to Use
  Animation Asset and posed with SetPosition; restored after), Spawn (bool), Subsequence (SubSequence, offset, time scale). Sections:
  range (`bHasStartTime` / `bHasEndTime` false = infinite, the default of keyed sections), `bIsActive`, `CompletionMode` (Project Default
  = Keep State, except camera cut / fade / audio / animation = Restore State).
- "Expose to Cinematics" = `@UPROPERTY({ Interp: true })` (module augmentation in MovieSceneTypes.ts); engine properties are marked with
  `ExposeToCinematics(Class, ...Names)` (light Intensity / LightColor, camera FieldOfView / OrthoWidth, cine camera focal length / aperture).

### Evaluation and playback (`MovieSceneEvaluation.ts`, `LevelSequencePlayer.ts`)
`FMovieSceneEvaluator(Sequence, World, Host).Evaluate(Time, Method, Prev)`: spawnables first (spawned from their template as transient
actors, destroyed by `Finish` unless SpawnOwnership External), then binding tracks, master tracks, camera cuts. Pre-animated state: the
first write of an entity records a restore function; RestoreState sections restore when they stop being evaluated and when playback
stops; `Finish(bRestoreState)` / `RestoreAll()`. Events: Play / Scrub fire keys in (Prev, Time] forwards (Prev = null: only keys at Time —
the first frame of a playback) and [Time, Prev) backwards (`bFireEventsWhenForwards / Backwards`), never on Jump or in editor previews; a
binding track's key calls the bound actor's function, else the director's (bound actor passed); master keys call the director. Camera cuts
set the first player controller's view target (track `BlendTime`) and restore the previous one; fades drive
`PlayerCameraManager.SetManualCameraFade`. Editor previews (`Host.bEditorPreview`) report cuts / fades to callbacks instead.
`ULevelSequencePlayer` (Play / PlayReverse / PlayLooping / Pause / Stop / StopAtCurrentTime / GoToEndAndStop / SetPlaybackPosition /
GetCurrentTime in seconds / OnPlay / OnStop / OnPause / OnFinished; loops, play rate, start offset, pause at end, Restore State, cinematic
settings: disable movement / look input, hide player / HUD) is ticked by `ALevelSequenceActor` (Auto Play at BeginPlay; editor worlds
never play). Blueprint: Create Level Sequence Player (`ULevelSequencePlayerLibrary`, returns the player + the actor). `ACineCameraActor`
swaps its `CameraComponent` default subobject for a `UCineCameraComponent` (filmback 23.76 × 13.365 mm, focal length → horizontal FOV,
constrained aspect ratio, focus settings stored only).

### Editor (`editor/src/curves`, `editor/src/sequencer`)
- `CurveEditor` (reusable, canvas): props `Curves [{ Id, Name, Color, Curve, bHidden?, bReadOnly? }]`, `Edit { Begin(Description),
  Changed(bFinal) }` (the owner makes one transaction per gesture), `Version`, `CurrentTime` / `onScrub`, `TimeSnap`, `TimeRange`; the
  element `[data-curve-editor]` carries `__curveEditor` (handle: FrameAll / FrameSelection, CurveToClient / KeyToClient, selection) for
  tests. Used by the curve asset editors, Timeline tracks and the Sequencer's curve view; the Niagara editor keeps its own small editors.
- Sequencer: `SequencerState.ts` (`GSequencer`: open sequence, playhead, playback loop, keying, the preview evaluator on the editor world,
  camera-cut viewport lock, fade overlay) + `SequencerPanel.tsx` docked under the level editor (`SequencerDock` in EditorApp). Level
  sequences open there (`GEditor.OpenAsset` is wrapped for the LevelSequence class). The preview never dirties the level: GEditor's level
  saves and Play In Editor are wrapped to restore the pre-animated state first and re-apply it after; closing the Sequencer restores
  everything. Track ids in the UI: `<binding guid | master>:<index>` (`cuts` = the camera cut track), keys `<track id>@<time>`.

## 17. Landscape **(contract)** — `core/src/Landscape`, `render-playcanvas/src/LandscapeProxy.ts`, `editor/src/landscape`
UE's Landscape: `ALandscapeProxy` / `ALandscape` + transient `ULandscapeComponent`s, UE sizing, 16-bit heights, weight layers,
Landscape mode (Manage / Sculpt / Paint), landscape material expressions, heightfield collision, nav geometry.

### Data and files
- **Sizing** (`LandscapeTypes.ts`): section size 7 / 15 / 31 / 63 / 127 / 255 quads, 1×1 or 2×2 sections per component, 1…32
  components per side; `ComponentSizeQuads = QuadsPerSection × SectionsPerComponent`, overall resolution = count × size + 1
  (UE default 63 · 1×1 · 8×8 = 505²). `SizingForResolution` follows UE's recommended sizes table (import).
- **Heights**: 16-bit, 32768 = 0, local Z = (h − 32768) / 128; actor scale (default 100, 100, 100) → 1 m quads, ±256 m.
- **FLandscapeData**: ONE grid per landscape (`SizeX × SizeY` vertices, borders shared by components → no cracks), weight layers by
  name (`Weights: Uint8Array`, `bNoWeightBlend`), `Visibility` (holes, 0 visible … 255 hole; a quad is a hole when its corner average
  ≥ ½), `HeightVersion / WeightVersion / VisibilityVersion`, `OnChanged(Kind, X0, Y0, X1, Y1)`. Weight-blended layers always sum to 255
  (`PaintLayerWeight` / `NormalizeWeightsAt`).
- **Not a property**: the actor saves sizing, `LandscapeGuid`, material(s), LOD / collision settings and `EditorLayerSettings`
  (layer info refs). Data lives in `<Level>.<LandscapeGuid>.ulandscape` next to the level, listed in the level JSON's
  `Payloads` (level-relative names). Format (`LandscapePayload.ts`, little endian): `"ULND"`, u32 version (1), u32 flags (bit 0 =
  body zlib-deflated), u32 SizeX, SizeY; body: u32 layer count, heights as u16 deltas in scan order, per layer (u16 name length, UTF-8
  name, u8 flags bit 0 = no weight blend, u8 × N), u8 has-visibility (+ u8 × N). Newer versions are rejected.
- **Store** (`FLandscapePayloadLoader` / module store keyed by LandscapeGuid): editor undo snapshots, PIE duplicates and game worlds
  share one data object (game data never changes); a copy in the same world (duplicate / paste) gets a new GUID + cloned data; an
  editor world opening the level reloads from disk. Games load the payload at level load (`FLandscapePayloadLoader.Pending` is part of
  the loading screen wait); builds copy `Payloads` with the level (`buildPlan.ts`). The editor writes payloads from a level save hook
  (`editor/LevelSaveHooks.ts`).
- **Components** are `_bTransient` (never saved, not reset by undo; `SerializeActor` skips them), rebuilt by the actor from its sizing in
  `OnConstruction`; relative location = section base in grid units.
- **Queries**: `GetHeightAtLocation` (triangles split along (x, y)–(x+1, y+1), same as rendering / collision / nav), `RayCast` (ray
  march + bisection on the grid, editor brushes — the editor world has no physics).

### Tools (`LandscapeEdit.ts`, pure)
Circle brush (radius in grid units, falloff fraction, Smooth / Linear / Spherical / Tip curves); Sculpt (1000 cm/s at strength 1), Smooth
(kernel), Flatten (target, Raise / Lower / Both, slope flatten), Ramp (segment + width + side falloff), Erosion (thermal, mass
preserving), Noise (CC0 fractal value noise), Visibility, Paint. Tools notify `OnChanged`; rates scale with the frame time.

### Rendering (`LandscapeProxy.ts`)
CPU meshes: a full-resolution vertex buffer per component (position, normal from central differences, UV0 = landscape grid coords);
LOD k = every 2^k-th row / column plus the last one; index buffers shared per (size, LOD, 4 edge LODs) — an edge uses the coarser LOD of
both neighbours and the border ring is zipped, so neighbours share exactly the same edge vertices (tested). LOD per component from
screen size (`LOD0ScreenSize`, `LOD0DistributionSetting`, `LODDistributionSetting`, `MaxLODLevel`), computed once per view and landscape.
Weightmaps: RGBA8 landscape-sized textures in the material's `LandscapeLayers` order + R8 visibility, bound per mesh instance with
`ud_LandscapeParams` (1 / size, flag). Local custom AABB per component (frustum culling), shadows, PickMap, hole material for
components with holes. Directional lights of a world with a landscape get `normalOffsetBias ≥ 0.3` (terrain shadow acne).

### Materials
Compiler interface (`MaterialCompiler.ts`): `LandscapeLayerWeight(Name, PreviewWeight)` (layer k → channel k % 4 of
`ud_LandscapeWeightmap<k / 4>`, max 8 layers, pixel shader only), `LandscapeVisibility()`; result `LandscapeLayers`. Expressions
(`LandscapeMaterialExpressions.ts`, registered with `RegisterMaterialExpressionClasses`): Landscape Layer Blend (`Layers:
FLayerBlendInput[]`, pins `Layer <Name>` / `Height <Name>`, LB_WeightBlend normalized — where nothing is painted the first layer shows —,
LB_HeightBlend, LB_AlphaBlend), Layer Coords (UV0 / scale / rotation / pan, XZ / YZ from world position), Layer Weight (Base + Layer × W),
Layer Sample, Visibility Mask (→ Opacity Mask, Masked). Non-landscape meshes read the preview weights.

### Collision / navigation
`FBodySetup.HeightFieldElems` (`FKHeightFieldElem`: NumX × NumY local heights, spacing) → Rapier `Heightfield` rotated +90° about X,
rows reversed (same split diagonal as rendering), nudged 1 mm off round coordinates (rays exactly on a grid line of the rotated field slip
through). Components with holes use a triangle mesh without the hole quads (complex as simple). Collision profile `CollisionProfileName`
(BlockAll), `DefaultPhysMaterial`, per-layer `PhysMaterial` of layer infos (the dominant layer of each component). The editor rebuilds
collision at the end of a stroke (`RecreateCollisionComponents`). Nav geometry triangulates height fields (`NavGeometry.AddHeightField`).

### Editor (`editor/src/landscape`, `editor/EditorModes.ts`)
`RegisterEditorMode({ Id, Label, Icon, Panel, GetTool })` (Selection / Landscape / Foliage…); the Modes combo lists the modes; the active
mode's panel is a nomad tab docked left (`Placement: 'Left'`); its `FViewportModeTool` (contracts.ts) gets LMB drags (Alt keeps camera
navigation), hover, keys, `Tick`, overlay drawing. Landscape mode: Manage (New / Import from File: 16-bit PNG or RAW r16, Export
Heightmap), Sculpt (Sculpt, Smooth, Flatten, Ramp = drag start → end, Erosion, Noise, Visibility), Paint (Paint, Smooth; Target Layers from
the material, "+" creates `<Layer>_LayerInfo` in `<Map>_sharedAssets`). Settings = `ULandscapeEditorObject` in a DetailsView. One undo
entry per stroke (`GEditor.RecordCustomTransaction` with the changed rect before / after). Strokes and their undo also re-snap painted
foliage on the landscape (`ResnapFoliageToLandscape`, §22).

### Edit Layers (`LandscapeEditLayers.ts`) — UE 5's non-destructive layers
- Settings are UPROPERTYs of the landscape: `bCanHaveLayersContent` ("Enable Edit Layers") + `LandscapeLayers: FLandscapeLayer[]` (bottom →
  top: `Guid`, `Name`, `bVisible`, `bLocked`, `HeightmapAlpha` −1…1, `WeightmapAlpha`, `bReservedForSplines`) — undo goes through the actor
  record. Data: `FLandscapeData.EditLayers: Map<Guid, { Heights: Uint16Array (32768 = no change), Weights: Map<LayerName, Uint8Array> }>`.
- The final arrays (`Heights` / `Layers`) that renderers, physics, navigation, grass and foliage read are the blend
  (`ComposeLandscapeEditLayers`): heights 32768 + Σ visible alpha × (layer − 32768); weights composited bottom → top "over" (a layer's paint
  with sum s covers what is below by min(1, s / 255) × alpha with its own normalized weights; erasing in an upper layer reveals the lower ones),
  non weight-blended layers add up, weight-blended ones renormalized to 255. Visibility (holes) is not layered.
- Tools keep editing the final data during a stroke (what the user sees); `CommitStrokeToEditLayer` then moves the stroke into the selected
  layer (heights: Δ ÷ alpha, weights: the touched vertices' final weights) and recomposites the rect. The stroke's undo entry restores the
  final region AND the layer region (`CopyEditLayerRegion` / `RestoreEditLayerRegion`). Locked / spline-reserved layers refuse strokes.
- `SyncEditLayers` (construction, property edits, undo, payload loaded) recomposites only when the layer settings' signature changed; the first
  sync after a load trusts the payload (no composition at game load). Code writing `FLandscapeData` arrays directly on a layered landscape must
  also write the layer (Paint's first-use Fill writes the base layer) — else the next composition drops it.
- Payload **version 2** appends the edit layers after the version 1 body: u32 count; per layer u16 + UTF-8 Guid, heights as u16 deltas, u32
  weight count, per weight u16 + UTF-8 name + u8 × N. Version 1 files load without edit layers. Saves write only the listed layers.
- New landscapes enable edit layers (New Landscape ▸ Enable Edit Layers, UE 5's default); old ones get "Enable Edit Layers" in the list.

### Landscape splines (`LandscapeSplines.ts`, render `SplineMeshProxy.ts`, editor `LandscapeSplinesTool.ts`)
- `ALandscapeProxy.SplineComponent` = default subobject `LandscapeSplinesComponent` (`ULandscapeSplinesComponent`): `ControlPoints`
  (`FLandscapeSplineControlPoint`: Location in the landscape's **unscaled** space — world = landscape location + rotation × Location, cm —,
  Rotation, Width (half width), LayerWidthRatio, SideFalloff, EndFalloff, HeightOffset) and `Segments` (`FLandscapeSplineSegment`: Start / End
  `FLandscapeSplineConnection` = control point index + TangentLen (0 = segment length), LayerName, bRaiseTerrain / bLowerTerrain,
  `SplineMeshes: FLandscapeSplineMeshEntry[]` (Mesh, Scale, bScaleToWidth, ForwardAxis, Offset)). Saved with the level; deleting a point
  re-indexes the segments.
- Curves: cubic Hermite between the points, tangents = each point's forward × TangentLen (`EvalHermite`, `GetSegmentCurve`).
- `ComputeLandscapeSplineInfluence` (pure): per vertex the closest point of the sampled curve, alpha 1 within Width, smoothstep over SideFalloff,
  EndFalloff at open ends, target height = curve Z − HeightOffset, paint alpha within Width × LayerWidthRatio. `ApplyLandscapeSplinesToData`:
  with a layer **Reserved for Splines** the layer is regenerated (relative to the blend of the layers below, non-destructive) and the landscape
  recomposited; without edit layers the final data is edited once (UE's destructive "Apply Splines to Landscape").
- `SyncSplines` (construction / undo): spline meshes follow the data; in editor worlds a changed signature re-applies the reserved layer (the
  first sync only records it: payloads are up to date). Spline meshes = transient `USplineMeshComponent`s (UE's StartPos / StartTangent /
  EndPos / EndTangent / StartScale / EndScale / Roll / ForwardAxis, world space, unattached); `SplineMeshDeformPoint` bends mesh X over its
  bounds along the curve; the proxy bends the template mesh on the CPU once per change (no collision on spline meshes yet).
- Editor: Landscape ▸ Manage ▸ Splines — Ctrl+click adds a point joined to the selected one (new segments inherit the previous segment's layer
  / meshes), click selects a point (Shift adds) or a segment, drag moves (one transaction at release, neighbours auto-rotate), Delete removes;
  the panel shows the selection through `ULandscapeSplineSelectionProxy` (DetailsView, written back in one transaction), Apply Splines to
  Landscape (non-layered) / Create Splines Layer.
## 18. Static lighting (Lightmass-lite) **(contract)** — `core/src/Lightmass`, `render-playcanvas/src/Lightmaps.ts` + `LightmassExport.ts`, `editor/src/editor/lightmass`
UE's Build Lighting: lightmaps for Static primitives, baked Static lights, baked bounces / sky, a volumetric lightmap for movable objects.

### Rules (`StaticLighting.ts`)
- Receivers = `UStaticMeshComponent` with Mobility **Static**, visible, with a mesh — including ISM / HISM (UE's per-instance lightmaps: one
  entry `<Key>#<i>` per instance, resolution = the mesh's capped so a component's instances fit one page) — and **landscape components**
  (`IsLandscapeLightingReceiver`, duck-typed; transient components of a saved landscape; `GetLandscapeLightmapResolution` = (N + 1) ×
  `ALandscapeProxy.StaticLightingResolution`, UVs `LandscapeLightmapUV` on texel centres; signature = heights of the block + transform +
  material + resolution). Foliage / grass components are transient → dynamic (volumetric lightmap). Occluders: Static primitives with
  `CastShadow && bCastStaticShadow`. Stationary / Movable primitives are not in the build. `ComputeReceiverLightingSignature` dispatches.
- Lights: **Static** → everything baked (lightmaps + probes), switched off at runtime once built; **Stationary** → realtime direct, bounce
  baked; the first shadow-casting Stationary directional light gets **shadow channel 0** (its static shadow, R of the shadow map page);
  **Movable** → realtime only. Sky light Static / Stationary → baked (lightmaps hold ambient: `SHADERDEF_LMAMBIENT`).
- Keys: `<ActorName>.<ComponentName>` (`#<i>` for instances). Signatures (`ComputePrimitiveLightingSignature`, `ComputeLightLightingSignature`,
  `ComputeEnvironmentSignature`) feed `GetLightingBuildStatus` ("LIGHTING NEEDS TO BE REBUILT (n unbuilt objects)"; nothing shown for a
  level without build data — unbuilt levels are fully realtime).
- Settings: `AWorldSettings.LightmassSettings` (`FLightmassWorldSettings`, UE names) + `bForceNoPrecomputedLighting`; `UStaticMesh`
  LightMapResolution (64) / LightMapCoordinateIndex (1) / bGenerateLightmapUVs / MinLightmapResolution / Src / DstLightmapIndex;
  `UStaticMeshComponent` bOverrideLightMapRes / OverriddenLightMapRes; `UPrimitiveComponent` bCastStaticShadow / LightmassSettings;
  `ULightComponent` CastStaticShadows, `ULightComponentBase` bAffectGlobalIllumination; directional DynamicShadowDistanceStationaryLight (0).
  `ALightmassImportanceVolume` bounds the probe grid.

### Lightmap UVs (`LightmapUVs.ts`, `LightmapGlb.ts`)
Charts grow from the largest triangles over manifold edges (≤ 60° from the seed, no 2D overlap — SAT against the chart in a spatial
hash), rotate to their smallest box, shelf-pack into the unit square with 2 texels of padding at MinLightmapResolution; vertices split on
seams (`Remap`). Deterministic (+ − × ÷ √ only). `AddLightmapUVsToGlb` writes TEXCOORD_1 for every triangle primitive with ONE layout
(node transforms applied, meshes drawn by several nodes duplicated), all attributes gathered into new accessors. The editor runs it at Build
Lighting for receivers whose mesh lacks UV1 and writes the payload back (same GUID). Engine shapes use PlayCanvas' uv1.

### Baker (`LightmassRaytracer.ts`, `LightmassBaker.ts`)
Input `FLightmassSceneDesc` (structured-cloneable): meshes in UE world cm (positions, normals, UV1, indices, per-triangle material albedo /
emissive, resolution), lights in renderer units (directional lux × 0.25, local cd × 0.25 with PlayCanvas' `16 / (d² + 1)` window falloff, rect
lights as sampled form factors × 16), sky as a 64 × 32 lat-long radiance table (UE directions), settings, probe grid. Binned-SAH BVH, ordered
traversal; triangles are flipped so their front follows the vertex normals (the UE ↔ PlayCanvas axis change mirrors windings).
Passes per mesh: raster (texel centres + conservative edge texels; samples kept ≥ 0.5 cm inside triangles), direct (soft shadows from source
angle / radius, jittered texel footprint), sky (cosine rays, backface-heavy texels invalid), N bounce gathers of
`Exitant = albedo × (DirectBounce + Sky + B) + emissive`, finalize (edge-aware denoise of the indirect part, dilation), probes (uniform sphere
rays → L1 SH pre-convolved as `D(n) = max(A + B·n, 0)`, Static lights as clamped-cosine lobes, sun visibility, invalid probes filled).
Quality table `LIGHTMASS_QUALITY` (Preview 32 / Medium 64 / High 128 / Production 256 rays). Units are what the lit shader adds to its
diffuse light, so baked == realtime (e2e: 229 vs 228 on a lit floor). Editor: `LightingBuild.ts` (worker pool `LightmassWorker.ts`, ≤ 6 workers,
meshes balanced by texels and kept per worker; progress / cancel), `LightingBuildEditor.ts` (commands, quality per user, save hook, viewport
message).

### Map build data (`LightmapPayload.ts`) — `<Level>.<LevelGuid>.ulightmap` next to the level, in `FLevelJson.Payloads`
"ULMB", u32 version (1), u32 flags (bit 0 = deflated body), u32 JSON length, JSON header `{ Quality, Range, Pages: [{ Width, Height, bShadow }],
Entries: [{ Key, Page, ScaleBias, Resolution, Signature }], Lights: [{ Key, Mobility, ShadowChannel, Signature }], bSkyBaked,
EnvironmentSignature, Volume: { Origin, CellSize, Dims } | null, Stats }`, body: per page RGBM8 texels (+ RGBA8 shadow), rows "Sub"-filtered,
then probes as half floats (16 per probe: A.rgb + sun visibility, Bx.rgb + valid, By, Bz). RGBM decode: `(rgb·a)² · Range`. Atlas: skyline packing
into `PackedLightAndShadowMapTextureSize` pages, shrunk to the used size; entries of one group (`LightmapGroupOf`: `<Key>#<i>` → `<Key>`, the
instances of one ISM) are packed into one block first (`PackGroupedRects`) so they share a page (a group larger than a page is packed item
by item and drawn without lightmaps). Runtime store: `MapBuildDataStore` keyed by
`GetMapBuildDataKey(World)` (MapName, `/Temp/<Name>` for unsaved levels): editor / PIE / game worlds of a level share it.

## 19. Levels and level streaming **(contract)** — `core/src/Engine/World.ts`, `core/src/Streaming`, `editor/src/editor/{SubLevels,LevelsEditor}.ts`, `editor/src/panels/LevelsPanel.tsx`

### World / level model
- `UWorld.PersistentLevel` + `UWorld.Levels` (= UE's `GetLevels()`: the persistent level first, then the **visible** streaming levels) +
  `UWorld.StreamingLevels` (`ULevelStreaming` objects, saved with the persistent level) + `CurrentLevel` (where `SpawnActor` puts actors
  without `OverrideLevel` / an owner; editor ▸ Make Current). `ULevel`: `Actors`, `_ActorsByName` (names are unique **per level**),
  `PackageName` (map of a sub-level; '' for the persistent level → `GetPackageName()` = `World.MapName`), `LevelTransform`, `bIsVisible`,
  `_OwningStreaming`. `Actor.GetLevel()` = its Outer.
- `GetActors()` / `GetAllActorsOfClass` / `FindActorByName` see the visible levels only (loaded-but-hidden levels are outside the world,
  like UE). With one level `GetActors()` is the persistent level's array (zero cost); with several it is a cached concatenation rebuilt on
  spawn / destroy / level add / remove (`_MarkActorListDirty` after reordering a level's array). `GetActorKey(Actor)` = the name in the
  persistent level, `<LevelName>:<Name>` in a sub-level; `World.FindActorByKey` (editor selection, Outliner ids, drag payloads, undo records).
- `SpawnActor` level: `OverrideLevel` → the owner's level → `CurrentLevel` (UE). `DuplicateActors` keeps the originals' level; paste /
  placement use the current level; child actors spawn in their owner's level.
- `OnLevelAdded` / `OnLevelRemoved` (UE's LevelAddedToWorld / RemovedFromWorld): navigation rebuilds, the lightmap manager re-combines.

### Level files
`FLevelJson.StreamingLevels?: { Class, Properties }[]` on the persistent level (optional: old maps load unchanged; FileVersion stays 1).
`Class` = `/Script/Engine.LevelStreamingAlwaysLoaded` ("Always Loaded") or `/Script/Engine.LevelStreamingDynamic` ("Blueprint");
`Properties` = UPROPERTY deltas: `WorldAsset` (map GUID / path — the build follows it), `LevelTransform`, `LevelColor`,
`bShouldBeVisibleInEditor`, `bLocked`, `bShouldBlockOnLoad`, `bShouldBlockOnUnload`, `bDisableDistanceStreaming`,
`MinTimeBetweenVolumeUnloadRequests`, `bInitiallyLoaded` / `bInitiallyVisible` (Dynamic). Sub-levels are ordinary maps (own Guid, own
`Payloads`, own WorldSettings record kept but unused). `SerializeLevel(World, Guid, Level = Persistent)` writes one level; a level loaded
with a transform is saved back in level space. Runtime instances (`LoadLevelInstance`, `CreateInstance`) are `_bTransientStreaming`: never
saved. `FLevelSerializationHooks` (LevelSerialization.ts) are filled by Streaming/LevelStreaming.ts (keeps World / serialization free of it).

### Streaming states (`ULevelStreaming._UpdateStreamingState`, called from `UWorld.Tick` through `UWorld.LevelStreamingHooks`)
`Unloaded → Loading` (source read: `FLevelStreaming.GetSource(World)` = per-world source or `DefaultSource` = asset registry file URL;
a source returning JSON synchronously completes in the same update) → actors constructed deferred (`SpawnActorsFromRecords(..., { Level,
bDeferFinish })`, level transform applied) → `FLevelStreaming.Preloader` (render-playcanvas `InstallLevelStreamingPreloader`: meshes /
textures followed through asset JSON, the sub-level's `.ulightmap`) → `LoadedNotVisible` (OnLevelLoaded) → `MakingVisible`:
`World._AddLevelActor` per actor under `FLevelStreamingSettings.ActorsUpdateTimeLimitMs` per frame (≥ 1 actor; unlimited for blocking loads
and flushes) → `_AddLevelToWorld` (BeginPlay of the whole level at once, OnActorSpawned, OnLevelAdded) → `LoadedVisible` (OnLevelShown).
Hide: `_RemoveLevelFromWorld` (EndPlay `RemovedFromWorld`, components unregistered, timers cleared; actors keep their state) →
`LoadedNotVisible` (OnLevelHidden); showing again re-registers + BeginPlay. Unload: actors destroyed → `Unloaded` (OnLevelUnloaded);
`SetIsRequestingUnloadAndRemoval` → `Removed` (dropped from the list). Missing file → `FailedToLoad` (retried after the request is withdrawn
and made again). A level always finishes MakingVisible before a newer request applies. `bShouldBlockOnLoad`: `World._bBlockingOnLoad` while
the level loads — the world advances only streaming (no game time), then the level joins in one frame (one-shot when set by Load Stream Level).
- Requests: `SetShouldBeLoaded` / `SetShouldBeVisible` (set `_bRequested`: the start-of-play defaults no longer apply), Always Loaded
  (forced), Dynamic `bInitiallyLoaded` / `bInitiallyVisible` (`InitializeLevelStreamingForPlay`, also done on the first playing update).
- Volumes (`ProcessLevelStreamingVolumes`, playing worlds; the volume list is cached per world until actors / levels change): view points =
  `GetPlayerViewPoint` of `World.PlayerControllerList` (none → volumes do nothing); a volume containing a view point (grown by
  `UnloadHysteresisDistance` for levels already loaded) requests its `StreamingLevelNames` per `StreamingUsage`; levels named by volumes and
  no longer requested unload after `MinTimeBetweenVolumeUnloadRequests` s of game time outside (re-entering cancels).
- Latent actions (`LoadStreamLevel` / `UnloadStreamLevel`; K2 nodes `LoadStreamLevel[BySoftObjectPtr]`, `UnloadStreamLevel[BySoftObjectPtr]`):
  a pending list checked after each world update; done = loaded (+ visible when asked) / unloaded / failed / unknown name (at once). One action
  per node and object at a time (re-triggers ignored). Name matching (`FindStreamingLevel`): level object name, short map name, package path,
  GUID, instance name.
- Hosts: game player — `InitializeLevelStreamingForPlay` + `await FLevelStreaming.FlushLevelStreaming(World)` before `StartPlay` (also after
  OpenLevel travel), preloader on its backend; PIE — `InstallPieLevelSource` (editor in-memory sub-levels serialized on demand, unsaved edits
  included; levels the editor did not load come from their files) + synchronous flush before StartPlay; editor — `LoadSubLevelsForEditor` loads
  every sub-level when a map opens (`ULevelStreaming._LoadNow`, visible per `bShouldBeVisibleInEditor`; `_SetVisibleNow` for the eye).

### Payloads per level
Payload URLs come from the actor's level package (`Actor.GetLevel().GetPackageName()`): landscape (`Landscape.ts` PayloadUrlFor), reflection
captures (`ReflectionCaptures.ts`), lightmaps. Static lighting keys of sub-level actors are `<SubLevelShortName>/<Actor>.<Component>`
(`GetStaticLightingKey`): a bake of the persistent level with visible sub-levels stores them in the persistent `.ulightmap`; a sub-level's own
`.ulightmap` (`MapBuildDataStore` keyed by its package) is combined while it is visible (`FLightmapManager.CombineSubLevels`: pages appended,
keys qualified, per-page RGBM range / sky flag; the persistent level's volumetric lightmap wins). Editor save handlers get `Ctx.Level` and
write the payloads of that level's actors only; `WriteSubLevel` keeps listing payload files the editor never loaded (hidden level).

### Editor
- Dirty state: `GEditor.bLevelDirty` (persistent) + `DirtySubLevels`; transactions report the levels whose records changed (`ChangedLevels`
  of the before / after snapshots) → `MarkLevelDirty(Level)`; `MarkLevelDirty()` without argument = the levels of the selected actors, else
  the current level; lighting / reflection builds mark every loaded level. Ctrl+S = current level, Save All = every dirty level + assets.
- Undo snapshots (`LevelSnapshot.ts`) are keyed by `GetActorKey` and spawn records back into their level (`RecreateActors` groups by level,
  `ReorderLevel` per level): one transaction can span levels (Move Selected Actors to Level). Actors of locked levels are not selectable.
- Levels window operations (`LevelsEditor.ts`): Make Current, eye (`bShouldBeVisibleInEditor`, persistent dirty), lock, Add Existing / Create
  New (`CreateEmptyLevelFile` + `AddStreamingLevel` + load), Remove (prompts to save), Change Streaming Method (class swap keeping properties
  and the loaded level), Level Color, Move Selected Actors to Level (records re-created in the target, names kept when free, references inside
  the moved set remapped, attachments to actors left behind dropped keeping the world transform), Level Streaming Volume associations, Level
  Details (`MakeStreamingLevelDetailsHost`: one custom undo entry per edit; LevelTransform edits move the loaded actors).
- The Levels window is a nomad tab (`LevelEditor.Levels`, Window ▸ Levels); the Outliner shows a Level column when the world has several
  levels; actor context menu ▸ Level ▸ Move to Level / Move Selected Actors to Current Level (ToolMenus `LevelEditor.ActorContextMenu`).

### Builds
`buildPlan.ts` needs nothing special: `StreamingLevels[].Properties.WorldAsset` strings are GUIDs / paths, so sub-levels ship (as level files
with their `Payloads`) with everything they reference; Playable builds pack them like any other file. Source / Blueprints naming maps by short
name only (`Load Stream Level 'Annex'`) rely on the persistent level listing them.

### Next
World Partition is §23. Not implemented yet: Level Instance actors / Packed Level Actors, lighting scenarios, client-side level visibility.
Hooks used by World Partition: `ULevelStreaming._ReadLevel` (where a level's JSON comes from), `_IsWorldPartitionCell`,
`FLevelStreaming.UpdateHooks` (request providers run every update of a world initialized for play, `bUnlimited` during flushes).

## 20. Paper2D (UE's 2D framework) **(contract)** — `core/src/Paper2D`, `render-playcanvas/src/Paper2D.ts`, `editor/src/paper2d`

### Spaces
Texture space = pixels of the source texture (X right, **Y down**). Pivot space = texture space relative to the sprite's pivot with Y up,
÷ `PixelsPerUnrealUnit` (UE5 default **1**: 1 px = 1 cm). In a component, pivot X = component +X, pivot Y = component +Z, the sprite faces
**+Y** (UE's PaperAxisX / Y / Z); a side-view camera sits at +Y looking −Y (yaw −90). Sprites have no thickness; collision is extruded
± `CollisionThickness / 2` along Y.

### Asset formats
- `PaperSprite`: `SourceTexture`, `SourceUV` / `SourceDimension` (px), `PixelsPerUnrealUnit`, `PivotMode` (`Top_Left` … `Custom`) +
  `CustomPivotPoint` + `bSnapPivotToPixelGrid`, `Sockets` (`{ LocalTransform (translation in pivot-space px, X / Z), SocketName }`),
  `DefaultMaterial` (default `/Paper2D/DefaultSpriteMaterial`), `SpriteCollisionDomain`, `CollisionThickness`, and two
  `FSpriteGeometryCollection`s `RenderGeometry` / `CollisionGeometry` = `{ Shapes: FSpriteGeometryShape[], GeometryType, PixelsPerSubdivisionX/Y,
  AlphaThreshold, DetailAmount, SimplifyEpsilon }`; a shape = `{ ShapeType Box | Circle | Polygon, BoxPosition (centre, texture px), BoxSize,
  Rotation (deg), Vertices (polygon, relative to BoxPosition), bNegativeWinding }`. **The editor computes the shapes from the pixels**
  (Tight Bounding Box, Shrink Wrapped = convex hull of the opaque pixels, Diced = trimmed cells); runtime only reads shapes (empty =
  the source rectangle), so builds need no pixel analysis. Baked triangles are NOT saved: `GetBakedRenderData()` derives them from the
  shapes + the texture's `ImportedSizeX/Y` (cached per `_Version`; call `MarkChanged()` after editing fields in code).
- `PaperFlipbook`: `FramesPerSecond` (15), `KeyFrames: { Sprite, FrameRun }[]`, `DefaultMaterial`, `CollisionSource`. Timing = UE's
  `GetKeyFrameIndexAtTime`: a key frame covers (start, end] (`Time <= SumTime`), past the end = the last key frame.
- `PaperTileSet`: `TileSheet`, `TileSize`, `BorderMargin` (`FIntMargin`), `PerTileSpacing`, `DrawingOffset`, `PerTileData:
  { UserDataName, CollisionData }[]` (tile-local px).
- `PaperTileMap`: `MapWidth/Height`, `TileWidth/Height`, `PixelsPerUnrealUnit`, `SeparationPerLayer`, `ProjectionMode`, `SelectedTileSet`,
  `Material`, `CollisionThickness`, `TileLayers` = instanced `PaperTileLayer` (`LayerName`, `LayerWidth/Height`, `bHiddenInGame`,
  `bLayerCollides`, collision overrides, `LayerColor`, **`TileSets`** (palette of tile set refs) and **`AllocatedCells`** (one int per cell,
  row-major: −1 empty, else `TileIndex + PaletteSlot × 65536 + Flags × 16777216`, flags bit 0 flip H, 1 flip V, 2 diagonal)). The map origin
  is the top-left of cell (0, 0), rows go down −Z, layer i sits `i × SeparationPerLayer` behind layer 0 (−Y). The UE API (`GetTile` /
  `SetTile` with `FPaperTileInfo { TileSet, PackedTileIndex }` + `EPaperTileFlags`) hides the encoding.

### Components, actors
`UPaperSpriteComponent`, `UPaperFlipbookComponent` (ticks; `OnFinishedPlaying` only for non-looping playback), `UPaperTileMapComponent`
(Static, BlockAll), `UPaperGroupedSpriteComponent` (`PerInstanceSpriteData`), actors with a `RenderComponent` default subobject and
`APaperCharacter` (`Sprite0` flipbook, CharacterMesh profile; ACharacter's `Mesh` is removed from its components — never registered or
saved). Material slot 0 defaults to the sprite / flipbook / tile map material.

### Rendering (render-backend.md "Paper2D")
Instanced sprite batches per scene + tile map chunk meshes; sprite materials = material cache copies with sprite chunks (texture: phase-1
materials without a Base Color Texture get the sprite's in emissive / diffuse + opacity maps; graph materials read the
`SpriteTexture` TextureSampleParameter2D; colour = vertex colour).

### Collision
`AddShapesToBodySetup` (boxes → box elements, rotated boxes / polygons → convex prisms (concave polygons: one per triangle), circles →
spheres). Tile maps merge full-tile boxes of orthogonal layers into rectangles (`MergeGridRects`, best of row-first / column-first) and
add other tile shapes per tile; bodies are cached per content version. Both Rapier and Builtin read only FBodySetup, so 2D games run on
Builtin. Characters stay on the X–Z plane through the movement component's plane constraint (`bConstrainToPlane`,
`PlaneConstraintNormal (0, −1, 0)`); simulated bodies have no translation lock yet.

### Editor
`editor/src/paper2d`: asset types + editors (Sprite / Flipbook / Tile Set / Tile Map), `Paper2DAssets.ts` (pixels of a texture,
geometry rebuild, Create Sprite / Extract Sprites / Create Flipbook / Tile Set / Tile Map, Apply Paper2D Texture Settings), 2D views
(`Paper2DView`), Modes ▸ Tile Map (`TileEditors.tsx`, brush store `TileBrush`, one asset transaction per stroke), level drops through
`RegisterAssetActorFactory` (editor/ActorFactories.ts).

## 21. Gameplay Tags + Gameplay Ability System (GAS-lite) **(contract)** — `core/src/GameplayTags`, `plugins/GameplayAbilities`, `editor/src/gameplaytags`

### Gameplay Tags (core, always available)
- `FGameplayTag` / `FGameplayTagContainer` / `FGameplayTagQuery` match **by name**: runtime matching never needs the dictionary
  (`HasTag(A)` = an explicit tag is A or a child of A; `HasTagExact`; parents are implicit). Saved data: a tag = its name string, a
  container = an array of names, a query = `{ RootExpression: { ExprType, TagSet, ExprSet }, UserDescription }` (UE's expression
  types). Never change these shapes — levels, Blueprints, effects and Data Tables store them.
- `UGameplayTagsManager` (UE's dictionary) is rebuilt lazily when `GConfig.GetVersion()` or the asset registry changes. Sources:
  GConfig file `GameplayTags` = `Config/DefaultGameplayTags.ini` section `/Script/GameplayTags.GameplayTagsSettings`
  (`ImportTagsFromConfig`, `+GameplayTagList=(Tag="…",DevComment="…")`, `+GameplayTagTableList=<package path>`,
  `+GameplayTagRedirects=(OldTagName=…,NewTagName=…)`); GConfig file `GameplayTagLists` = `Config/Tags/*.ini`, one section per file
  (read by runtime/vite/project.ts `readTagListFiles`); Data Tables of `GameplayTagTableRow`; native tags (`UE_DEFINE_GAMEPLAY_TAG`).
  `FGameplayTagHooks.Redirect` applies redirects when data is read (renaming a tag in the Tag Manager adds a redirect, so old data loads).
- IGameplayTagAssetInterface: an object's `GetOwnedGameplayTags(Container)`, else `FGameplayTagAssetInterfaceHooks.Resolvers`
  (GameplayAbilities registers actor → ASC tags). `UBlueprintGameplayTagLibrary` = the Blueprint nodes; `AddGameplayTag` /
  `RemoveGameplayTag` take a **`ref`** container (FunctionSignature `Params: 'ref TagContainer: GameplayTagContainer'`: the K2
  CallFunction passes the uncloned variable for self / local Variable Get pins — use it for any by-ref struct parameter).
- Builds: `DefaultGameplayTags.ini` is part of the game config (`planBuild().config.GameplayTags`) and its `GameplayTagTableList`
  tables ship; it never counts as physics usage.

### Editor (`editor/src/gameplaytags`)
- `GameplayTagsIni.ts` is the only writer of tag ini files (add / delete / rename with redirect / comment / settings) — through the
  project API, then a `GConfig` reload; widgets re-render on `GameplayTagsIniVersion`. Only DefaultGameplayTags.ini tags are
  editable; Config/Tags, Data Table and native tags are read-only sources (shown with their source).
- `GameplayTagWidgets.tsx`: `GameplayTagPicker` (tree + search + inline Add New Gameplay Tag), `GameplayTagCombo` (one tag),
  `GameplayTagContainerEditor`, the Tag Query Editor window. Registered (index.ts) as property type customizations for
  `GameplayTag` / `GameplayTagContainer` / `GameplayTagQuery` and as K2 struct pin editors (`RegisterK2StructPinEditor`, K2Schema.ts).
  Tools ▸ Gameplay Tag Manager (`GameplayTagManager.tsx`); Project Settings ▸ Project ▸ GameplayTags section.

### GameplayAbilities plugin (`plugins/GameplayAbilities`: runtime module `GameplayAbilities`, editor module `GameplayAbilitiesEditor`; off by default)
- Classes are UE's (table in the plugin README). The ASC is an actor component (`UAbilitySystemComponent`): owner / avatar actor
  info, attribute set instances (`DefaultStartingData` = `FAttributeDefaults { Attributes, DefaultStartingTable }`, rows named
  `<SetClass>.<Attribute>`), `FGameplayTagCountContainer` (explicit + parent counts; loose tags and effect-granted tags share it),
  abilities (`FGameplayAbilitySpec`), active effects (`ActiveGameplayEffects.ts`).
- **Attributes**: `FGameplayAttributeData { BaseValue, CurrentValue }` members of `UAttributeSet` subclasses (TS UPROPERTYs or
  Blueprint variables of the struct; Blueprint sets override the `K2_` hooks). `FGameplayAttribute` is saved as
  `{ AttributeName, AttributeOwner }` (owner = `/Script/<Module>.<Set>` or a Blueprint GUID). Aggregation = UE 5.5
  (`EvaluateModsWithBase`, formula at the top of ActiveGameplayEffects.ts); `EGameplayModOp` keeps UE 5.5 names (`AddBase`,
  `MultiplyAdditive`, `DivideAdditive`, `MultiplyCompound`, `AddFinal`, `Override`) with hidden aliases for the older names. Stacked
  magnitude = (mag − bias) × stacks + bias.
- **Gameplay Effects** are Blueprint classes (`ParentClass` GameplayEffect, data in `ClassDefaults`; child Blueprints inherit and
  override) or TS subclasses. Durations / periods use the world's timer manager (paused world = paused effects); periodic effects
  execute like instants (Pre/PostGameplayEffectExecute on BaseValue). Executions: `UGameplayEffectExecutionCalculation` with custom
  params / output UObjects; `UGameplayModMagnitudeCalculation` for Custom Calculation magnitudes. Non-snapshot captures are
  evaluated when the effect is (re)aggregated only.
- **Abilities**: `UGameplayAbility` (TS `ActivateAbility` override, or Blueprint `K2_ActivateAbility`; new Blueprint graphs start with
  Event ActivateAbility + Event OnEndAbility through `UBlueprint.DefaultEventNodes`). Tag rules, cost / cooldown effects, instancing
  (`NonInstanced` = CDO), triggers. Failure reasons = tags of `[/Script/GameplayAbilities.AbilitySystemGlobals]` in DefaultGame.ini.
  Enhanced Input binding: `FGameplayAbilityStartupInfo.InputAction`, bound when `APawn.OnPlayerInputComponentSetup` fires
  (PawnClientRestart) — Started → pressed / activate, Completed → released.
- **Ability tasks** (`AbilityTasks.ts`): static factories (`@UFUNCTION({ Params, Returns })`, not BlueprintCallable) registered with
  `RegisterAbilityTaskFactory`; the K2 nodes `LatentAbilityCall` / `AsyncAction` (K2Node_LatentAbilityCall.ts) save
  `{ ProxyFactoryClass, ProxyFactoryFunctionName }` and get one exec output per delegate of the task. Tasks end with their ability;
  `PlayMontageAndWait` unbinds its delegates before stopping the montage (cancelling reports On Cancelled, not On Interrupted).
- **Cues** (`GameplayCues.ts`): routed by `GameplayCue.*` tags (exact, else nearest parent); notify classes = native + Blueprint
  notifies found by `GameplayCueTag` in their Class Defaults under `GameplayCueNotifyPaths`. Blueprint notifies are referenced by
  nothing: projects list their folder in `+DirectoriesToAlwaysCook` or builds strip them.
- **Debug**: `showdebug abilitysystem` (AHUD `ShowDebug` + `AHUD.OnShowDebugInfo`, lines from `GetDebugLines`), console
  `AbilitySystem.Debug.NextTarget` / `PrevTarget`. Camera shakes for cues: `UCameraShakeBase` (lite) + PlayerCameraManager
  `StartCameraShake`.
- **Decorator class references**: plugin files reference each other's classes in `@UPROPERTY` types through `ClassRef('Name')`
  (a lazy name thunk, GameplayEffectTypes.ts) — a value import inside a decorator argument would hit the ESM cycle (TDZ).
- **Build**: the runtime module ships only when the project enables the plugin; the editor module never. The `.uplugin`
  `PhysicsUsagePattern` names what needs physics (Wait Target Data line traces): the plugin's own Source never forces Rapier.
  Plugin Source must not contain `/Game/...` literals (even in comments: the build follows them and warns).
- **Editor module** (`Source/GameplayAbilitiesEditor`): + Add ▸ GAMEPLAY ABILITIES entries, Pick Parent Class roots
  (`RegisterBlueprintParentClassRoot`), the attribute picker (property customization + K2 pin editor), GE / GA Class Defaults
  category order, a Blueprint action provider for task / async factories (Ability|Tasks only in Gameplay Ability Blueprints).
- **Sample** (`Samples/GASSample`, installed by `install.mjs` into a ThirdPerson copy): its Content is generated by
  `Samples/make-sample.mjs` (never hand-edit the `.uasset.json`); tests `Tests/gas-sample.test.ts` (headless GASArena fight on
  Builtin) and `Tests/gas-build.test.ts`.

### Next
Networking (replication, prediction keys, net execution policies), Curve Tables for Scalable Floats, `FInheritedTagContainer`
add / remove semantics, continuous non-snapshot captures, Wait Target Data reticles / Ground Trace target actor, UE 5.3 Gameplay
Effect Components layout, a Gameplay Debugger category.

## 22. Foliage, landscape grass, procedural foliage **(contract)** — `core/src/Foliage`, `core/src/Landscape/LandscapeGrass.ts`, `render-playcanvas/src/FoliageProxy.ts`, `editor/src/foliage`
UE's Foliage mode / AInstancedFoliageActor / UFoliageType, Landscape Grass Types and Procedural Foliage (lite).

### Assets
- `UFoliageType` (abstract) / `UFoliageType_InstancedStaticMesh` (`Class: "FoliageType_InstancedStaticMesh"`): UE names and categories —
  Painting (Density per 1000 × 1000 cm, DensityAdjustmentFactor, Radius, Scaling Uniform / Free / LockXY / LockXZ / LockYZ + ScaleX/Y/Z
  `FFloatInterval`), Placement (ZOffset, AlignToNormal + AlignMaxAngle, RandomYaw, RandomPitchAngle, GroundSlopeAngle, Height,
  LandscapeLayers + MinimumLayerWeight, ExclusionLandscapeLayers, CollisionWithWorld + CollisionScale), Instance Settings (CullDistance
  `FInt32Interval` start / end, Mobility, CastShadow, ShadowCullDistance, bEnableDensityScaling, CollisionProfileName,
  bCanEverAffectNavigation), Procedural (CollisionRadius, ShadeRadius, NumSteps, InitialSeedDensity, AverageSpreadDistance, SpreadVariance,
  SeedsPerStep, DistributionSeed, MaxInitialAge, MaxAge, OverlapPriority, ProceduralScale, bCanGrowInShade, bSpawnsInShade). Edits broadcast
  `UFoliageType.OnFoliageTypeChanged` (foliage actors re-apply their component settings).
- `ULandscapeGrassType` (`Class: "LandscapeGrassType"`): `GrassVarieties: FGrassVariety[]` (GrassMesh, GrassDensity per 10 m × 10 m, bUseGrid +
  PlacementJitter, Start / EndCullDistance, Scaling + ScaleX/Y/Z, RandomRotation, AlignToSurface, bCastDynamicShadow), bEnableDensityScaling.
- `UProceduralFoliageSpawner` (`Class: "ProceduralFoliageSpawner"`): RandomSeed, TileSize, `FoliageTypes: FFoliageTypeObject[]`.

### Instances and the payload
- `AInstancedFoliageActor` — one per level (`GetInstancedFoliageActorForLevel(Level, bCreate)`), saves `FoliageGuid` + `FoliageTypes` (asset refs:
  builds follow them). Instances are NOT properties: `FFoliageData` (shared through a store keyed by FoliageGuid, like landscape data: undo
  snapshots, PIE duplicates and game worlds use one object; a copy in the same world gets a new GUID + a clone) holds per type an
  `FFoliageInfo` (structure of arrays: Location f32×3, Rotation quat f32×4, PreAlign quat, Scale f32×3, ZOffset, Flags (AlignToNormal,
  OnLandscape), Base u16 into `Bases` = `L:<LandscapeGuid>` / `A:<ActorKey>` / `P:<ProceduralGuid>`), keyed by the type's asset ref
  (`GetFoliageTypeRef`). `Version` / `RemoveSerial` / dirty range drive the renderer; `NotifyChanged(TypeRef)` after edits.
- `<Level>.<FoliageGuid>.ufoliage` next to the level, listed in `FLevelJson.Payloads` (editor save hook in FoliageEdMode.ts) → web / Playable builds
  and streamed sub-levels carry it; game loading waits for `FFoliagePayloadLoader.Pending`. Layout (`FoliagePayload.ts`, LE): "UFOL", u32
  version (1), u32 flags (bit 0 deflated), u32 JSON length, JSON `{ Types: [{ Type, Count }], Bases }`, body per type column by column
  (Location f32×3n, Rotation i16×4n (×32767, w ≥ 0), PreAlign i16×4n, Scale f32×3n, ZOffset f32×n, Flags u8×n, Base u16×n), 4-byte
  aligned columns. Newer versions are rejected.
- Components: one transient `UFoliageInstancedStaticMeshComponent` (HISM subclass) per type reading the shared info (`PerInstanceSMData` stays
  empty; the ISM API — counts, transforms, overlap queries, Add / Remove at runtime — works on the info). `GetInstanceClusters()` =
  `FFoliageClusterBuilder` (FoliageClusters.ts): median-split leaves of `MaxInstancesPerLeaf` (256), appends while painting add clusters for the
  new range only, transform edits rewrite their cluster, removals / density changes rebuild; density scaling keeps the instances whose stable
  key (`FoliageDensityKey` of the location) is below `foliage.DensityScale` (types with bEnableDensityScaling).
- Collision: the mesh's simple shapes at every instance like an ISM — above `FOLIAGE_MERGED_COLLISION_THRESHOLD` (512) shapes the type collides
  as ONE static triangle mesh of the shapes' boxes (Rapier's JS walks every collider per step: 24 000 foliage colliders cost ~85 ms per frame on
  an emulated phone, one trimesh ~1 ms). NoCollision types (bushes, grass) have none.

### Brush math (`FoliageEdit.ts`, `FoliageLandscape.ts`, pure)
Traces are callbacks (`FFoliageTraceFn` → location, normal, kind Landscape / StaticMesh / BSP / Foliage / Translucent, base key, layer
weights). Paint tops a circle up to `Density × DensityAdjustmentFactor × PaintDensity` per 10 m × 10 m (instances already inside count),
candidates traced straight down, filtered (slope, height, layers, Radius, CollisionWithWorld), placed with random scale / yaw / pitch, UE's
AlignToNormal (Align × PreAlign, AlignMaxAngle) and Z offset along the instance up axis. Erase keeps `EraseDensity`; Reapply re-evaluates
instances (deterministic per location) and removes those the filters now reject; Fill paints an actor's / landscape's XY box; re-snap
(`ResnapFoliageToLandscape`) moves instances based on a landscape to the new surface and re-aligns from PreAlign.

### Rendering (`FoliageProxy.ts`) — see render-backend.md "Foliage and grass"
Per prepared view: grass components generate tiles; clusters culled on the CPU (cull distance × `CullDistanceScale`, cone around the view);
visible clusters' GPU matrices (cached per cluster + version) compacted into one instance buffer per mesh section (partial upload only when
the visible set changes) → ONE draw per section; a shadow-only mesh instance (layer shadow casters only) holds the clusters within Shadow
Cull Distance; cull-distance fade shrinks instances in a `transformVS` material variant (`ud_FoliageView` / `ud_FoliageFade`), shadows included.

### Landscape grass (`LandscapeGrass.ts`)
A landscape material's `UMaterialExpressionLandscapeGrassOutput` (`GrassTypes: FGrassInput[]` = pin name + grass type; no outputs, not in the
shader) lists grass types; `GetLandscapeGrassInputs` compiles each pin to a CPU weight function (Landscape Layer Sample / Layer Weight,
Constant, Add, Subtract, Multiply, One Minus, Saturate, Clamp; anything else = 0 + a warning). The landscape owns one transient
`UGrassInstancedStaticMeshComponent` per grass type × variety (world space, NoCollision, never saved); its proxy calls `UpdateGrass(View)`:
16 × 16-quad tiles within EndCullDistance × `GrassCullDistanceScale`, nearest first, ≤ 6 new tiles per frame (`bGrassPending` keeps
on-demand hosts rendering), dropped beyond 1.5 × the range; tiles invalidated by data changes in their rect. `BuildGrassTile` (deterministic per
tile + variety seed): a jittered grid sized to `GrassDensity × grass.DensityScale`, a candidate kept with probability = weight, holes skipped,
height / normal from the landscape.

### Procedural foliage (`ProceduralFoliage.ts`)
`SimulateProceduralFoliage` (pure, deterministic): seeds per 10 m × 10 m, Num Steps of ageing + spreading, overlap winner by OverlapPriority
then age / scale, shade kills (bCanGrowInShade / bSpawnsInShade). `AProceduralFoliageVolume` (Place Actors ▸ Volumes, box `BrushComponent`):
`Resimulate` (CallInEditor) removes the instances with its base key `P:<ProceduralGuid>` and projects the new simulation onto the surface; the
editor hook (`ResimulateHook`) uses the editor trace and records one undo entry. The lite version simulates the volume area directly (no tiles).

### Editor (`editor/src/foliage`)
Modes ▸ Foliage (Shift+3): palette (drop static meshes → `<Mesh>_FoliageType` asset next to the mesh / `/Game/Foliage` for engine meshes,
or foliage types; Paint checkbox, instance count, Deactivate / Remove), selected type's Details (asset transactions), tools Select / All /
Deselect / Invalid / Lasso / Paint (Shift erases) / Reapply / Single / Fill / Erase / Remove, Brush Size / Paint Density / Erase Density, filters.
One undo entry per stroke (touched infos snapshotted at their first change). Brush traces (`FoliageTrace.ts`) use landscapes' RayCast and
static mesh collision geometry in mesh space (triangles when extracted, else simple shapes, else bounds). The level save hook writes the
`.ufoliage` payload. Asset types: Foliage Type, Landscape Grass Type, Procedural Foliage Spawner (Content Browser ▸ Foliage).

### Next
Per-instance LOD by screen size (meshes have no LODs yet), dithered fade (instances shrink instead), instance selection outline / move gizmo,
procedural tiles, foliage on spline meshes, foliage collision streaming around the player, Lightmass occlusion by foliage.

## 23. World Partition-lite **(contract)** — `core/src/WorldPartition`, `editor/src/worldpartition`, `runtime/vite/buildPlan.ts`
UE5's World Partition for one big level: runtime spatial hash cells streamed around streaming sources, One File Per Actor,
HLOD (Instancing layer), Data Layers, the World Partition editor window. Built on level streaming (§19): a cell IS a streaming level.

### Data **(contract)**
- `FLevelJson.WorldPartition` (`WorldPartitionStreamingGeneration.ts`, `FileVersion` 1, missing keys = defaults through
  `NormalizeWorldPartitionJson`): `bEnableStreaming`, `bUseExternalActors`, `Grids: [{ GridName, CellSize, LoadingRange, Priority,
  DebugColor '#rrggbb', bBlockOnSlowStreaming }]` (UE defaults 12800 / 25600 cm), `LoadingRangeHysteresis` (cm, default 2000, Undot),
  `MiniMap { File (project-relative PNG), Bounds [MinX, MinY, MaxX, MaxY] }`, `EditorLoadedRegions [[MinX, MinY, MaxX, MaxY]...]` (editor
  only, stripped by the cook), `RuntimeCells` (cooked levels only). Written / read through `FLevelSerializationHooks.WriteWorldPartition /
  ReadWorldPartition`; the settings object is `UWorldPartition` (`GetWorldPartition(World)` / `CreateWorldPartition`, one per world, not
  an actor — World Settings shows it in its own DetailsView).
- **External actors**: `Content/__ExternalActors__/<map path under the content root>/<ActorName>.uactor.json` (`GetExternalActorsFolder`,
  names sanitized to `[A-Za-z0-9_.-]`) = `{ FileVersion, Class: 'ExternalActor', Desc, Actor }`. `Actor` = the usual `FActorRecord`.
  `Desc` (UE's FWorldPartitionActorDesc, `MakeActorDesc`): Name, Class, Label, Folder, world `Bounds` [6] (components' boxes, null =
  none → `Location` point), `bIsSpatiallyLoaded`, `RuntimeGrid`, `DataLayers` (keys, sorted), `References` (actor names from `$actor`
  values + attach `Parent`: `CollectActorRecordReferences`), `bIncludeInHLOD`, `HLODSourceCell` (HLOD actors). The level file keeps only
  World Settings + World Data Layers (+ unresolved-class records). `__ExternalActors__` is skipped by the asset registry scan and hidden
  from the Content Browser tree; `/delete`, `/rename`, `/duplicate` of a map carry the folder; `_MiniMap.png` lives in it too.
- AActor UPROPERTYs (defaults never saved): `bIsSpatiallyLoaded` (default = `static bDefaultIsSpatiallyLoaded` of the class — set false
  for World Settings, Directional / Sky Light, Sky Atmosphere, Height Fog, Landscape proxies, Instanced Foliage Actor, Lightmass
  Importance Volume, Recast nav mesh, World Data Layers, HLOD actors, Player Start: WorldPartition.ts bottom), `RuntimeGrid`,
  `DataLayerAssets` (soft refs to `UDataLayerAsset`), `bEnableAutoLODGeneration` ("Include Actor in HLOD").

### Streaming generation (pure, shared by PIE and the build)
`GenerateStreamingCells(Grids, Descs, { IsRuntimeDataLayer, bEnableStreaming })`: clusters = union-find over `References` (a cluster
streams as one: footprint = union, spatial only if every member is, data layers = union of runtime layers); level = lowest k with
footprint ≤ CellSize·2^k (`GetLevelForExtent`); cell = floor(center / size); name `<Grid>_L<k>_X<x>_Y<y>[_DL<fnv32 of layers>]`;
non-spatial clusters → `AlwaysLoaded` (persistent level), or `<Grid>_AlwaysLoaded_DL<hash>` cells when they have runtime layers;
unknown grid → first grid + warning. Deterministic (cells sorted by name, actors in desc order) — HLOD actors name their cell.
`BuildRuntimeWorldPartitionLevel(Level, Files)` = the cook: always-loaded records appended to `Actors`, `RuntimeCells` + records per cell.

### Runtime (`WorldPartition.ts`)
- `ReadWorldPartition` (non-editor worlds) creates one `UWorldPartitionLevelStreamingDynamic` per cell in `World.StreamingLevels`
  (`_bTransientStreaming`, name = cell, `PackageNameToLoad` = the map → the cell's `ULevel.PackageName` is the map, so landscape /
  foliage / lightmap payload URLs and `GetStaticLightingKey` (no prefix: `ULevel.bIsWorldPartitionRuntimeCell`) are the map's;
  `FLightmapManager.CombineSubLevels` skips cells). `_ReadLevel` returns in-memory records (`WorldPartition._CellRecords`, a Map set by
  PIE / travel — never written) or fetches `Cell.File` next to the map (`FWorldPartitionStreaming.ReadCellFile` in Node tests), adding
  the map's `Payloads`. Cells are invisible to `FindStreamingLevel` / Load Stream Level and the Levels window.
- Policy (`UpdateStreamingState`, from `FLevelStreaming.UpdateHooks`): sources = local players' view points (Activated), registered
  `UWorldPartitionStreamingSourceComponent`s (Loaded / Activated, priority, range scale), `ExtraSourceProviders` (editor camera in
  Simulate), and before play the Player Starts (the host's initial flush loads their cells before BeginPlay). Per cell: target rank =
  min(data layers' rank, best source rank within `LoadingRange × scale` of the cell rectangle (+ `LoadingRangeHysteresis` when already
  loaded)); 0 → unload, 1 → loaded not visible, 2 → visible. New loads are sorted by priority / distance and capped by
  `wp.Runtime.MaxLoadingStreamingCells` (4; flushes unlimited); registration uses the level streaming budget. No source after play
  began = freeze (UE). `bBlockOnSlowStreaming`: a source inside a non-visible cell sets a one-shot blocking load.
- HLOD switching: `AWorldPartitionHLOD` actors (persistent level) are shown unless their `SourceCellName` cell is LoadedVisible AND still
  requested visible (shown in the same update that hides the cell: no empty frame; hidden one frame after the cell is in).
- Data layers (`DataLayers.ts`): `UDataLayerAsset` (Runtime / Editor, DebugColor), `AWorldDataLayers` (level, non-spatial, hidden in the
  Outliner) with `FDataLayerInstance { DataLayerAsset, InitialRuntimeState, bIsVisible, bIsInitiallyLoadedInEditor }`,
  `UDataLayerManager` per world (`GetDataLayerManager`, `Set / GetDataLayerRuntimeState`, keys = `GetDataLayerKey`: GUID when the
  registry knows the ref). Editor layers / unknown refs never hold actors back; runtime layers missing from the level start Unloaded.
- Navigation: `UNavigationSystemV1.BuildBoundsFilters` — `ClipBoxToLoadedCells` clips NavMeshBoundsVolumes to the rectangle of the
  visible spatial cells (whole rebuild, cached by input, on every level add / remove — not per tile).

### Editor (`editor/src/worldpartition`)
- `RegisterLevelOpenHandler` (LevelSaveHooks.ts, run by `GEditor.OpenLevel` before the world is shown): one `/external-actors` GET,
  every desc + record kept in `FWorldPartitionEditorState.Actors` (`GetWPEditorState(World)`), descs re-derived from class defaults
  (`RefreshDescClassDefaults`), actors of `EditorLoadedRegions` + always-loaded + pinned spawned in the persistent level (references
  followed). HLOD actors are never loaded in the editor.
- `UpdateLoadedActors` loads / unloads to match regions / pins / data layers' "loaded in editor" (unloading serializes the actor into
  its entry first: unsaved edits survive), clears the world's undo history (UE: region loading is not transactional) and the selection
  of unloaded actors. A NEW actor named like an unloaded one is renamed (`SyncNewActors`: names are only unique among loaded actors).
- Save (`RegisterLevelSaveHandler`): external records removed from `Ctx.Json.Actors`, every entry's file text compared with what is on
  disk (`OnDiskText`), changed ones + deletions sent in ONE `/external-actors` POST; a folder the state never read (Convert / Save As)
  gets its unknown files deleted.
- `FPlayWorldHooks.CreatePlayWorld` (PlaySession): `MakeRuntimeLevelFromEditor` = loaded actors serialized now + unloaded records →
  `BuildRuntimeWorldPartitionLevel` → `LoadLevel` into the PIE world → async `FlushLevelStreaming` (cells around the Player Starts).
  `PrepareTravelLevel` does the same for OpenLevel travel from files.
- Convert Level (in place, refuses levels with sub-levels), World Partition window (`WorldPartitionPanel.tsx`, canvas: Top view
  orientation +X up / +Y right; `WorldPartitionPanelState` for tests), Data Layers Outliner, Build HLODs (`HLODBuilder.ts`: core
  `BuildCellHLOD` in a scratch Editor world per cell; data-layer cells skipped; results are unloaded entries written at the next save),
  Build Minimap (`MiniMap.ts`: everything loaded, ortho Top capture through the shared viewport backend, regions restored), Outliner rows
  of unloaded actors (`Kind: 'unloaded'`), World Settings section (`WorldPartitionSettings.tsx`, custom undo entry per edit).

### Build (`buildPlan.ts`)
Shipped maps with external actors are cooked into `Intermediate/WorldPartition/<MapGuid>/`: the level (always-loaded actors +
`RuntimeCells` with `File = <Map>/_Generated_/<Cell>.umap.json`, editor regions stripped) replaces the source file in `plan.files`,
every cell file is added next to it. The reference scan reads the external actor texts too (assets / physics / navigation they name).
Data layer type comes from the registry (`Properties.DataLayerType`). `plan.worldPartition` → report `WorldPartition` + an ℹ line; the
PlayableAds target warns (every cell is packed into the HTML).

### Perf notes
Cells register actors under `s.LevelStreamingActorsUpdateTimeLimit`, but ONE actor registers in one frame (a foliage actor of a cell,
its colliders): keep cell actors moderate. Convex-hull simple collision is expensive to create when cells stream in — prefer box /
sphere / capsule collision for many instances (the sample's tree trunks are boxes). rapier3d-compat's per-step / per-removal handle
re-scans are disabled (`DisableRapierHandleRescans`, RapierPhysicsScene.ts). OpenWorld sample (2 × 2 km, 68 cells, 28 loaded, ~17k
foliage instances): web build, desktop GPU 1600×900 at 30 m/s: p50 7 ms, p99 10 ms, max 39 ms, 0 frames > 50 ms, JS heap 72 → 105 MB;
emulated phone (412×915 @2.625, 4× CPU throttle): p50 9.4 ms, p95 13 ms, p99 18 ms, 11 frames > 50 ms in 116 s (registration of a
cell's foliage actor), heap 75 → 127 MB.

### Next
Landscape streaming proxies (the landscape is one always-loaded actor), partitioned foliage actors from the Foliage mode (one IFA per
level today; the sample places one per cell by code), HLOD layers (Merged / Simplified meshes, HLOD grids), Level Instances, nav tiles
per cell, several grids in the window, the runtime hash 2D overlay in game views (`wp.Runtime.ToggleDrawRuntimeHash2D` only sets the flag).

## 24. Physics Assets, vehicles, destruction **(contract)** — `core/src/Physics/PhysicsAsset*.ts`, `physics/src/RapierSkeletal.ts`, `editor/src/content/physics`, `plugins/ChaosVehicles`, `plugins/GeometryCollection`

### Physics Asset (core) and the Physics Asset Editor
Asset format, generation, runtime and Rapier side: [physics.md](physics.md) "Physics Assets and ragdolls". Editor
(`content/physics`): `PhysicsAssetContent.tsx` registers the PhysicsAsset type (thumbnail = preview mesh, + Add ▸ Physics ▸
Physics Asset = pick a skeletal mesh), the skeletal mesh action "Create Physics Asset" (`ShowNewPhysicsAssetDialog` →
`CreatePhysicsAssetForMesh`: vertices from the mesh .glb, `<Mesh>_PhysicsAsset`, assigned to the mesh in an asset transaction +
saved) and the constraint-template Details layout (same rows as constraint components). `PhysicsAssetEditor.tsx` = UE's PhAT,
simplified: preview world with a floor; selection = `{ Kind: Bone | Body | Constraint, Name }` (names, never objects: undo
replaces the instanced subobjects); bodies / joints drawn on a 2D overlay canvas (projected wireframes, like the IK Rig
editor); Simulate = `World._CreatePhysicsScene()` + `_NotifyBeginPlay()` on the preview world (no game mode) and
`SetSimulatePhysics(true)`, Stop = `EndPlay` + reference pose; `window.__phat` for e2e. Bottom-right tabs **Tools** / **Profiles**
(`PhysicalAnimationProfiles.tsx`: physical animation profiles — current profile, New / Duplicate / Delete / rename, Assign /
Unassign / Assign Below of the selected body, its FPhysicalAnimationData fields (a scrub = one transaction), the profile's
bodies); "Simulate with the current profile" adds a transient UPhysicalAnimationComponent applying it to every body.

### Physical Animation
`UPhysicalAnimationComponent` + profiles in the Physics Asset, drives on the Rapier skeletal bodies: [physics.md](physics.md)
"Physical Animation". Sample: ThirdPerson `AHitReactionDummy` (PA_Bot, generator `PhysicalAnimationSamples.ts`; the player punches
with F / gamepad X / console `Punch`).

### ChaosVehicles plugin (`plugins/ChaosVehicles`, runtime module only)
- `VehicleMath.ts` (pure, unit-tested): normalized torque curve, gearbox, suspension, Ackermann, friction circle, input rates.
- `ChaosVehicleMovementComponent.ts`: `UChaosVehicleMovementComponent` (inputs + rates, forward speed) →
  `UChaosWheeledVehicleMovementComponent`: `SetupVehicle` at BeginPlay (wheels from `WheelSetups`: class CDO-like instance,
  local rest position from the component named `BoneName` (+ AdditionalOffset), front = local X > 0, left = Y < 0; mass
  override on the updated component; binds `PhysicsScene.OnPhysicsSubstep`, re-bound when the scene changes). `Substep(Dt)`
  per fixed sub-step: wheel traces (`WheelTraceChannel`, owner ignored), suspension impulse at the wheel, tire impulse at the
  contact raised by `TireForceHeightRatio` towards the centre of mass, drag / downforce, engine RPM from the driven wheels.
  Wheel visuals updated in TickComponent (offset, steer yaw, spin pitch). No per-frame allocation in `Substep` except Rapier's
  JS wrappers.
- `WheeledVehiclePawn.ts`: `AWheeledVehiclePawn` — root `VehicleMesh` (UStaticMeshComponent, profile Vehicle, simulated, CCD),
  `MovementComp`; controller rotation never drives the body (`bUseControllerRotation*` false).
- `.uplugin` `PhysicsUsagePattern` / `PhysicsFeaturePatterns.Simulation` = `\w*(WheeledVehicle|ChaosVehicle)\w*`.

### GeometryCollection plugin (`plugins/GeometryCollection`: runtime `GeometryCollectionEngine`, editor `GeometryCollectionEditor`)
- `Fracture.ts` (pure, no imports — the template generator uses it): quick incremental convex hull, Voronoi cells = hull
  clipped by bisector planes (Sutherland–Hodgman per face + cap ordered around the plane normal, interior flag), welded into
  `FFractureChunk` (Center, Points relative to it, polygon faces, Volume, Cluster); sites by a seeded mulberry32.
- `GeometryCollection.ts`: asset `GeometryCollection` (`Chunks: FGeometryCollectionChunk[]` inline, SourceMesh, FractureMode,
  SiteCount, ClusterCount, RandomSeed, Materials [outside, interior]); `MakeBodySetup(chunks, origin)` = convex elements;
  `GetChunkRenderData` = triangle fans with Newell normals + box-projected UVs (collection space), cached by `_Version`.
- `GeometryCollectionComponent.ts`: unbroken = one body of the chunks still `_InRoot`; damage from `OnComponentHit` (max of
  the contact impulse and other mass × closing speed along the impulse / contact normal), `ApplyExternalStrain`,
  `CrumbleActiveClusters`, actor `TakeDamage` (FRadialDamageEvent from `UGameplayStatics.ApplyRadialDamage`, core). Released
  groups become pooled `UGeometryCollectionPieceComponent`s (transient, unattached, world space, `AddComponentByClass(…,
  bManualAttachment)`), removed after `PostBreakTimer` (collision off, shrink over `RemovalTimer`, back to the pool).
  A static collection gives the breaking body back `GiveWayRatio` of its estimated pre-impact speed.
- `GeometryCollectionProxy.ts` (render, loaded with the project Source — never exported by the barrel, so Node tests do not load
  PlayCanvas): one merged mesh per material slot per component (unbroken part / piece), UE → PC axes with flipped winding.
- Editor module: StaticMesh context entry "Create Geometry Collection" (`RegisterMenuEntry`, Fracture window), asset type +
  editor (preview actor with `ExplodeAmount`), `RegisterAssetActorFactory` (drop → AGeometryCollectionActor). Uses the editor
  API exports added for plugin asset editors (`DetailsView`, `PreviewViewport`, `CreatePreviewScene`, `AssetEditorToolbar`,
  `CreateAssetFromObject`, `RegisterAssetActorFactory`...).

### Template Vehicle
`templates/Vehicle` (generator `MakeVehicleTemplate` + `VehicleSamples.ts`: car GLBs, Geometry Collection JSON fractured
offline, `SK_Bot_PhysicsAsset` from the engine generator + humanoid limits); its level adds raw actor records (`WriteMap(…,
ExtraActors)`) for classes the generator does not load (`/Script/Vehicle.CrashDummy`, `/Script/GeometryCollectionEngine.
GeometryCollectionActor`). Source: `ASportsCarPawn`, `ACrashDummy` (death → ragdoll), `AVehicleHUD`, `AVehicleGameMode`.

### Next
Constraint profiles, joint motors for local physical animation (instead of impulses), tapered capsules / convex bodies,
exact elliptical cone limits; vehicle: skeletal-mesh wheels + WheelController anim node, Pacejka tires, anti-roll bars,
arcade torque control; destruction: connection graph (unsupported pieces fall), Field System (radial falloff / strain fields),
fracture of concave meshes (mesh booleans), Niagara data interface for break events.

## 25. Networking **(contract: wire format, NetGUIDs, Blueprint replication fields)** — `core/src/Engine/NetTypes.ts`, `packages/net`, `runtime/src/NetGame.ts`, `editor/src/editor/PlaySession.tsx`
UE-style replication (actors / properties with conditions / RPCs / spawn-destroy / roles / relevancy / dormancy), the game
framework over connections, transports (loopback, WebSocket, WebRTC), the Node dedicated server and the Server build target,
multiplayer PIE, Blueprint replication (`FBPVariableDescription.Replication / RepNotifyFunc / ReplicationCondition`, custom event
`Data.Replicates / bReliable`), build stripping (`virtual:undot/net`, buildPlan `NET_USAGE_RE`): see [networking.md](networking.md),
including the tick order audit.

## 26. Spine plugin **(contract: asset formats, skeleton space)** — `plugins/SpinePlugin` (runtime `SpinePlugin`, editor `SpineEditorPlugin`; README there)
spine-ue's API on the official `@esotericsoftware/spine-core` 4.2.120 (root dependency, pinned). Module names = spine-ue's, so
classes are `/Script/SpinePlugin.SpineSkeletonAnimationComponent` etc.
- **Assets** (`SpineAtlasAsset.ts`, `SpineSkeletonDataAsset.ts`): `Class: "SpineAtlasAsset"` — payload = the `.atlas` text,
  `AtlasPages` = Texture2D refs in the atlas' page order (page `i` gets an `FSpinePageTexture { Index: i, bPremultipliedAlpha }`
  as its spine-core texture), `AtlasFileName`. `Class: "SpineSkeletonDataAsset"` — payload = the `.json` / `.skel` /
  `.skel.bytes` export (binary when the payload name says so), `DefaultMix`, `MixData: { From, To, Mix }[]`, `Atlas` (default
  atlas, Undot), `PreviewAnimation` / `PreviewSkin`, `SkeletonDataFileName`; name lists (`Bones`…`Events`) are Transient (JSON:
  read from the parsed JSON without an atlas; binary: from the parsed data). Payloads are read once per payload URL through
  `FSpineLoader` (`Read` hook for Node tests, `Pending`, `OnLoaded`; `SpinePayloadUrl` caches `GetPayloadUrl` per registry
  version — components ask every tick). Skeleton data is parsed per atlas (`GetSkeletonData(Atlas)`, cached by the atlas'
  `_Version`), `GetAnimationStateData` is shared per skeleton + atlas and re-reads the mixes when the asset's `_Version` changes.
- **Components**: `USpineSkeletonComponent` (UActorComponent, ticks; `CheckState` creates the spine `Skeleton` when the data is
  available; `_PoseVersion` bumped on every pose change — the renderer rebuilds only then), `USpineSkeletonAnimationComponent`
  (AnimationState + listener → delegates on the component and on `UTrackEntry` wrappers, one per spine entry, dropped on dispose;
  calls before loading are queued in `_Deferred` and bound later), `USpineSkeletonRendererComponent` (UMeshComponent, NoCollision,
  CastShadow off; `BuildMesh(Layout)` through its `FSpineMeshBuilder`; `CalcLocalBounds` from the last build). Editor / preview
  worlds never tick: the render proxy calls `_TickFromRenderer` (real time, Preview Animation / Skin, like Niagara).
- **Skeleton space (contract)**: skeleton X → renderer +X, skeleton Y → +Z, 1 unit = 1 cm, depth `DepthOffset` × draw index
  along +Y (the skeleton faces +Y, like spine-ue's renderer and Paper2D sprites). Bone transforms (`GetBoneWorldTransform`,
  followers, `SetBoneWorldPosition`) use the actor's Spine renderer as the skeleton space (`FSpineComponentHooks.FindRenderer`),
  else the actor root; bone rotation = FRotator pitch (counter-clockwise in Spine = towards +Z).
- **Mesh** (`SpineMesh.ts`, pure, Node-tested): draw order → one interleaved array (16 floats: pos, normal, uv, premultiplied
  colour, dark colour) + Uint32 indices, batches of consecutive attachments with the same page × blend mode; clipping via
  spine-core `SkeletonClipping` (its output copied into typed scratch so the vertex loop stays monomorphic); sRGB → linear by
  table lookup (a helper returning a double would box it per call). Steady state: 0 B / build (spine-core itself allocates
  ~40 B per update and ~100 B per clipping attachment per frame).
- **Renderer** (`SpineRenderProxy.ts`, render-backend.md "Spine"), **2D drawing** (`SpineCanvasRenderer.ts`: one shared WebGL2
  canvas per page for UMG widgets and thumbnails), **UMG** (`SpineWidget.ts` = an unregistered animation component inside a
  `UWidget`, drawn by `SpineWidgetDrawer.ts` through `RegisterCustomWidgetDrawer`, advanced in real time by the drawer).
- **Editor**: `RegisterImportBatchHandler` (atlas + pages + skeleton of one drop), thumbnails (`RenderImage` via the 2D renderer),
  Skeleton Data editor (`_SpineEditors`, `window.__spine` for e2e — plugin modules load too late for resource-timing lookups),
  asset drop → `ASpineSkeletonActor`, name combos on Spine classes' `PreviewAnimation` / `PreviewSkin` / `InitialSkin` /
  `BoneName` (matched by the property's owner struct name `Spine*`).
- **Build**: `.uplugin` `"ShipUsagePattern"` (§15): the plugin's Source (and spine-core) ships only when shipped content / Config /
  other Source names a Spine class. Sample: `Samples/SpineSample` (`install.mjs`; content generated through the editor by
  `scripts/e2e/spine/s5-sample.js`). Tests: `plugins/SpinePlugin/Tests/spine.test.ts`; e2e `scripts/e2e/spine/run.ps1`.
