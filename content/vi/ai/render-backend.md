# Render backend (`@undot/render-playcanvas`) and the classes it draws

How UWorlds become PlayCanvas frames. Core classes live in `packages/core/src/Assets/**` and `Components/**`; the backend in
`packages/render-playcanvas/src`. Coordinates: architecture.md §1 — the ONLY conversion module is `src/coords.ts`.

## Files
| File | Role |
|---|---|
| `coords.ts` | UE ↔ PC positions / directions / quaternions / scales, light fix (+90° PC X), glTF import fix (+90° PC Y), FOV / ortho, sRGB. Pure, tested (`tests/coords.test.ts`) |
| `SceneView.ts` | `FSceneView` + pure `ProjectWorldToScreen`, `DeprojectScreenToWorld`, `GetViewAxes` (UE horizontal FOV) |
| `Backend.ts` | `FPlayCanvasBackend`: one PC `AppBase` on a canvas, no RAF loop; scenes, render, pick, selection, capture, stats |
| `Scene.ts` | `FPlayCanvasScene implements FSceneInterface` (one per world): proxies, dirty lists, per-world layer + root, sky environment, fog, post blending, debug lines |
| `Proxies.ts` | proxy base, registry `RegisterSceneProxy`, built-ins: static mesh, lights, settings-only (sky light, atmosphere, fog, post volume brush), editor helpers: `FArrowSceneProxy` (UE's solid arrow, unlit `LineMaterial` vertex colours, `pick = false`, screen-size scaled per view through `Scene.DynamicProxies` when `bIsScreenSizeScaled`) and `FCameraSceneProxy` (camera body at every `UCameraComponent`: one shared mesh + lit grey material per device, picked and outlined like UE's camera mesh, editor views only unless `bCameraMeshHiddenInGame` is off) |
| `EditorMeshes.ts` | procedural editor meshes (CC0, built in UE space, winding fixed against the outward normal): `BuildArrowMesh` (UE proportions: radius 0.03 × 80, head 0.2 × 80, 20° half-angle), `BuildCameraMesh` (body, lens hood, two reels; all at x ≤ 0 so piloting the camera never sees it) |
| `AntiAliasing.ts` | `FFxaaEffect` (FXAA at the compose SCENE slot) + `ApplyAntiAliasing` (FXAA / TAA / MSAA on the CameraFrame) — see "Anti-aliasing" |
| `TemporalAA.ts` | `FTemporalAAEffect`: per-view jittered history, velocity pass of moving primitives (`FVelocityTracker`), YCoCg variance-clipped resolve — see "Anti-aliasing" |
| `TemporalMath.ts` | pure math: Halton jitter, projection-offset convention, reprojection / velocity, variance clip, UE screen-size LOD selection (tested in `tests/temporal.test.ts`) |
| `ScreenSpaceReflections.ts` | `FScreenSpaceReflectionsEffect`: GBuffer-lite input of smooth opaque meshes, screen-space trace, EnvBRDF composite before TAA — see "Anti-aliasing" ▸ SSR |
| `Resources.ts` | shared caches: textures (per UTexture), materials (per UMaterialInterface + Unlit variants), meshes (engine shapes, glTF containers) |
| `MaterialShader.ts` | material graphs → StandardMaterial shader chunk overrides (cached per compiled permutation) |
| `Sky.ts` | analytic sky (pure) + half-float cube baking |
| `GltfSkeletal.ts` / `SkeletalMeshProxy.ts` / `SkeletalLOD.ts` | skinned glTF reading + `BuildSkeletalImport`; the skeletal mesh proxy (GPU skinning, pose pushed through `Scene.DynamicProxies`) — see animation.md; generated skeletal LODs (index-only reduction sharing the vertex buffer) picked per view by screen size |
| `NiagaraProxy.ts` | Niagara particles: sprites / mesh particles / ribbons written into dynamic vertex streams every prepared view (`Scene.DynamicProxies`), default particle materials — see "Particles" below and architecture.md §13 |
| `NiagaraGpu.ts` | GPUCompute Sim emitters: simulation passes on float textures, GPU-particle material variants (vertex chunks), instanced draws, bitonic sort, device support check |
| `LandscapeProxy.ts` | Landscapes: one proxy per `ULandscapeComponent` (CPU grid mesh, index-buffer LOD with stitched seams, weightmaps for landscape materials) — see "Landscape" below and architecture.md §17 |
| `Instancing.ts` | `FInstanceBuffer` (per-instance vertex stream) + `FStaticMeshBatcher`: automatic instancing of static meshes — see "Instancing" |
| `InstancedMeshProxy.ts` | proxy of `UInstancedStaticMeshComponent` / `UHierarchicalInstancedStaticMeshComponent` (clusters, custom data) |
| `FoliageProxy.ts` | foliage + landscape grass: per-view cluster culling compacted into one instanced draw per mesh section, near-shadow draw, cull-distance fade material variant, `GetFoliageRenderStats` — see "Foliage and grass" |
| `SplineMeshProxy.ts` | `USplineMeshComponent`: the static mesh bent along its Hermite curve on the CPU (landscape spline roads / fences) |
| `SkinnedInstancing.ts` | `FSkinnedMeshBatcher`: instanced crowds of skeletal meshes (one palette texture, `gl_InstanceID` bone offset) |
| `Fog.ts` | device-wide `fogPS` override = UE exponential height fog per pixel (core `HeightFog.ts`), uniforms per view |
| `Shadows.ts` | directional shadow quality: `shadowSoftPS` override (PCSS minimum filter radius), UE cascade split distances (`ComputeCascadeSplits`, tested in `tests/shadows.test.ts`) |
| `AreaLights.ts` / `AreaLightLutsData.ts` | lazily loaded LTC tables → PlayCanvas area lights (rect lights) |
| `Exposure.ts` | per-view eye adaptation state (core `Exposure.ts` math), probe calibration |
| `ReflectionCaptures.ts` | reflection capture proxies, per-scene manager (payload load, bake requests, per-object atlas assignment) |
| `Lightmaps.ts` | built static lighting: per-scene `FLightmapManager` (payload load, atlas / volumetric-lightmap upload, lightmap shader path on static mesh instances + batches, baked Static lights off, static casters out of the Stationary sun's shadow map, Lighting Only / Lightmap Density), device chunk overrides — see "Static lighting" |
| `LightmassExport.ts` | the scene → core `FLightmassSceneDesc` (rendered meshes in UE space, lights / sky with the realtime calibration) for the editor's lighting build |
| `Gltf.ts` | pure glTF/GLB reader: `ParseGltf`, `InspectGltf`, `InspectStaticMeshPayload(Url)`, `ExtractGltfTriangles` |
| `demo/` | Vite demo / e2e harness (port `UNDOT_DEMO_PORT`, default 5281, HMR off); `make-demo-glb.mjs` writes `demo/Content/SM_Arrow.glb` |

## Host contract (game player, editor viewport)
```ts
const Backend = await FPlayCanvasBackend.Create(Canvas, { bAntialias?, bPreserveDrawingBuffer?, MaxPixelRatio? = 2, bPostProcessing? = true });
Backend.Resize(CssWidth, CssHeight, PixelRatio?);          // on canvas resize; canvas.width = Css × min(PixelRatio, MaxPixelRatio)
Backend.CreateScene(World);                                // attaches World.Scene (Render also does it lazily)
// every frame, after World.Tick:
Backend.Render(World, View, DeltaSeconds?);                // ONE view per call; several worlds may alternate
Backend.DestroyScene(World);                               // before dropping a world (PIE end, closing a preview)
```
- `FSceneView = { Location: FVector, Rotation: FRotator | FQuat, FOV (horizontal deg), ProjectionMode: 'Perspective' | 'Orthographic', OrthoWidth? (cm),
  NearClip? = 10, FarClip? = 2e6, ViewMode?: 'Lit' | 'Unlit' | 'Wireframe', bGameView, ShowFlags?: { Grid, Fog, Atmosphere, PostProcessing, DebugShapes, Shadows, EditorComponents }, ExposureBias?,
  PostProcessSettings? (camera component settings) + PostProcessBlendWeight?, bDisableEyeAdaptation? }`. **The view object is the identity of
  per-view state** (eye adaptation): hosts keep one `FSceneView` object per viewport / game view and mutate it, never a fresh object per frame.
  `bGameView` true: editor-only components hidden, `bHiddenInGame` / actor `bHidden` honoured, no grid / outline. false (editor): the
  Outliner eye (`SetIsTemporarilyHiddenInEditor`) honoured, grid + selection outline + arrows shown.
- Order inside `Render`: scene `Prepare` (pending adds → state updates → transform updates, view-kind / view-mode changes) → sky bake if
  dirty (throttled 80 ms) → camera → fog / exposure / post → material version check → outline → `app.update` + `app.render`.
- **Async loads**: meshes / textures load in the background. `Backend.AddContentLoadedListener(cb)` fires after each one;
  `Backend.GetPendingLoadCount()`; `Backend.GetScene(World).HasPendingWork()` is true while something is queued (incl. a throttled sky
  bake) — hosts rendering on demand must render again then.
- **Picking**: `Pick(World, View, X, Y)` / `PickRect(World, View, X0, Y0, X1, Y1)` — CSS pixels from the canvas top-left; each call renders a
  picking pass of that world (≈ one unshaded frame) and reads back synchronously (WebGL2). Returns `USceneComponent`s (→ `GetOwner()`).
- **Selection outline**: `SetSelection(World, Components)` (editor views only; orange, PlayCanvas `OutlineRenderer` in its own layer).
- **Capture**: `Capture(World, View, W, H): Promise<Blob>` (PNG) / `CapturePixels(...)` (RGBA bottom-up) — offscreen render target, the canvas
  is untouched; tonemapping only (no CameraFrame effects). Use it for thumbnails / screenshots; preview worlds = ordinary `UWorld`s with
  their own scene (give them a light / sky light, an empty world renders black).
- **Overlays**: the backend draws nothing 2D. Editor overlays (billboards, shape wireframes, gizmo handles, debug strings) use
  `ProjectWorldToScreen(View, W, H, P, Out)` with the same `FSceneView`. Debug lines / points of `World.LineBatcher` ARE drawn (depth tested).
- `GetStats()`: `{ DrawCalls, ShadowDrawCalls, CulledDrawCalls, Triangles, InstancedBatches, InstancedComponents, SkinnedBatches,
  SkinnedInstances, FrameMs (CPU of the last Render), PrepareMs (scene update part), Scenes, PendingLoads, bPostProcessing }` (game viewports:
  `stat unit`, `stat rhi`).
- `SetShadowsEnabled(bool)`; `bShadowsEnabled` (global switch). Per view: `ShowFlags.Shadows` is applied at render time without dirtying
  components (several viewports alternate); orthographic views get one directional cascade fitted to the visible region (`shadowBounds`).

## Proxies (extension point)
`RegisterSceneProxy(ComponentClass, (Scene, Component) => FSceneProxy | null)` — nearest registered base class wins (cached per class).
A proxy implements `UpdateState()` (re-read properties; called after creation and on `MarkRenderStateDirty`), `UpdateTransform()`,
`UpdateVisibility()` (view kind), `GetOutlineEntity()`, `Destroy()`. It parents its `pc.Entity` under `Scene.Root`, puts drawables in
`Scene.Layer` (and nothing else), registers mesh instances in `Scene.PickMap` for picking. Scenes never scan the world: components report
through `FSceneInterface` and the backend clears `_bRenderStateDirty` / `_bRenderTransformDirty`. Skeletal meshes (SkeletalMeshProxy.ts) and Niagara
(NiagaraProxy.ts) and landscapes (LandscapeProxy.ts) plug in here; text and decals will too.

## Worlds, layers
Each scene gets a `pc.Layer` (opaque + transparent) inserted where PlayCanvas' default World layer sits; only the rendered scene's layer is
enabled. Shared layers: Skybox, `SkySun` (sun sprite), Immediate, `EditorGrid` (PlayCanvas `Grid` extra, UE axis colours), `SelectionOutline`.
One view camera (with `CameraFrame`) and one capture camera are reused for every scene.

## Units and calibration (UE → renderer)
| UE | Renderer |
|---|---|
| Directional light lux | `intensity = lux × LUX_TO_PC (0.25)` — 10 lux sun → 2.5 |
| Local light candela (Lumens: ÷4π, Unitless: ÷625) | `intensity = cd × CANDELA_TO_PC (0.25)`, inverse-squared falloff, `range = AttenuationRadius / 100` |
| Light colour (FColor sRGB) × temperature (`ColorTemperatureToLinear`) | PC colour (sRGB) |
| Spot `Inner/OuterConeAngle` (half angles) | same |
| Rect light | PlayCanvas rect **area light** (LTC): entity scale = Source Width (local X = UE Y) × Source Height (local Z = UE Z), `intensity = cd × CANDELA_TO_PC × RECT_LIGHT_SCALE (3.16) / area m²` (calibrated: same illuminance as a point light far below), barn doors → spot cone (`outer = BarnDoorAngle`, inner 75 %); window falloff instead of inverse square |
| Cascades: `DynamicShadowDistanceMovableLight`, `DynamicShadowCascades`, `CascadeDistributionExponent` | `shadowDistance` (m), `numCascades`, `cascadeDistribution = (exp−1)/3` carrying the exponent: splits are UE's `near + range × (e^i − 1)/(e^n − 1)` (Shadows.ts replaces PlayCanvas' `generateSplitDistances`); local lights 512 (clustered) |
| Directional `LightSourceAngle` + `LightSourceSoftAngle` | ≥ 1°: PCSS 32F, 2048 atlas (`penumbraSize = 2 tan(angle/2) × 1.25`, normal offset bias + 0.04 / deg, blocker search / filter radius ≥ 1.5 texels — `shadowSoftPS` override); 0 < angle < 1° (UE's 0.5357° sun): PCF5 16-bit depth, 4096 atlas (= 2048 per cascade like UE's `r.Shadow.MaxCSMResolution`; same memory as the PCSS atlas, 9 taps instead of 32); 0: hard PCF3 16-bit 4096 |
| Local light `SourceRadius` + `SoftSourceRadius` on a shadowing light | clustered shadow filter PCF5 (else PCF3; one filter for all local lights) |
| Sky light `IndirectLightingIntensity` | multiplies its intensity (the sky light is all indirect lighting) |
| Exposure | **eye adaptation** per view (Metering Mode Histogram / Basic): `scene.exposure = AUTO_EXPOSURE_KEY (0.37) / L_pc(EV100) × 2^bias`, EV100 of the measured average (L_ue = L_pc / LUX_TO_PC), clamped Min / Max EV100, adapted with Speed Up / Down; Manual / captures: `BASE_EXPOSURE (0.6) × 2^bias`. Calibrated so the outdoor demo keeps 0.6 |
| Bloom intensity / threshold | `× BLOOM_SCALE (0.008)` / `max(threshold, 0)` |
| Vignette | `× 0.6`; Chromatic aberration `SceneFringeIntensity × 10` |
| AO intensity / radius (cm) | SSAO combine, `radius = cm / 100 × 15` |
| DOF focal distance (cm) / f-stop | `focusDistance = cm / 100`, `focusRange = 25 %`, `blurRadius = 16 / fstop` (0 = off) |
| Saturation / Contrast / Gain / Scene Color Tint | PC grading (one value each; UE uses per-channel vectors) + `grading.tint` |
| Exponential height fog | per pixel, UE's formula (Fog.ts): densities / falloffs ÷ 1000, cm; PlayCanvas' own `fog_density` (camera height) only for non-lit shaders |
Post settings blend: UE defaults (bloom 0.675, AO 0.5, vignette 0.4, Histogram metering, Min / Max EV100 −10 / 20, Speed 3 / 1, 10 / 90 %...)
then `APostProcessVolume`s by `Priority` with weight `BlendWeight × (1 inside | linear fade over BlendRadius)`; `bUnbound` = everywhere, then
the view's camera settings × `PostProcessBlendWeight` (`OverridePostProcessSettings`, `core/Components/PostProcess.ts`); Metering Mode is
not interpolated (weight ≥ 0.5 switches it).

## Eye adaptation (Exposure.ts, core Components/Exposure.ts)
State per `FSceneView` object (`FEyeAdaptation`, WeakMap). Every 250 ms a lit view is measured: with CameraFrame, the frame's own HDR scene
colour (`renderPassCamera.sceneTexture`, linear, before exposure) is downsampled by one quad into a 64 px RGBA16F probe; without it the view is
rendered again into the probe (exposure 1, linear tonemap). The read-back always uses asynchronous `Texture.read({ frequent: true })`: WebGL
reads through a PBO and defers its CPU copy to a frame boundary. At most one read is pending per view; a slow GPU keeps the last exposure until
that read resolves. There is deliberately no synchronous `gl.readPixels` fallback because it stalls the CPU / GPU and produces frame-time
spikes on low-end hardware. Luminances → `ComputeAverageLuminance` (histogram band Low / High Percent) → `ComputeTargetEV100` (Min / Max) →
`AdaptEV100` every frame (Speed Up when the scene got brighter). The first measurement snaps.

## Exponential height fog (Fog.ts, core Components/HeightFog.ts)
`InstallHeightFogChunk(Device)` replaces PlayCanvas' `fogPS` for the device before any shader is built: every lit-pipeline shader (phase-1 and
graph materials, skinned, Niagara, landscape — all StandardMaterials) calls `addFog(color)` before tonemapping; under `LIT_BLEND_TYPE` it
evaluates `ud_HeightFog(vPositionW)` = UE `GetExponentialHeightFog` (two layers, start / cutoff distance, max opacity, directional
inscattering — skipped when a Sky Atmosphere exists, like UE). The variant is compiled through `scene.fog.type = FOG_EXP`; the parameters
are `ud_Fog*` uniforms set per rendered view (`ApplyHeightFogUniforms`). New material kinds inherit it as long as they use the lit pipeline.

## Instancing (Instancing.ts, InstancedMeshProxy.ts, SkinnedInstancing.ts)
- **Automatic (static meshes)**: `FStaticMeshBatcher` per scene. Each mesh instance of a visible `FStaticMeshSceneProxy` gets a key
  `mesh id | material id | cast/receive shadows | render style | 100 m cell (centred on the origin)`; ≥ 2 members → one instanced
  `pc.MeshInstance` (matrices in `FInstanceBuffer`, custom AABB = union) and the members' own mesh instances get `visible = false` (they stay
  in the layer). Invalidation: the proxy calls `Scene.Batcher.MarkDirty(this)` from UpdateState / UpdateTransform / UpdateVisibility /
  UpdateMaterials and `Remove` from Destroy; `Flush` (end of `Scene.Prepare`) re-keys only those — a pure transform change rewrites 16 floats and
  grows the AABB, everything else moves the member between batches (swap-remove). Never batched: translucent materials, selected components in
  editor views (the outline draws their own mesh instances), hidden components, mesh instances already instanced. Picking toggles
  `SetPickMode(true)` (members visible, batches hidden) around the picking pass. `r.MeshDrawCommands.DynamicInstancing 0` turns it off.
  Instanced normals: the device `normalCoreVS` override gives instanced (non-skinned) draws the inverse transpose, so instanced == individual
  pixels under non-uniform scale.
- **ISM / HISM**: `FInstancedStaticMeshSceneProxy` keeps the mesh's own mesh instances as hidden templates and draws one instanced mesh
  instance per template × cluster under a child entity (instance matrix relative to the component × the template's node transform, so moving
  the component touches no buffer). HISM clusters = `BuildInstanceClusters` (median split, `MaxInstancesPerLeaf`), per-cluster AABB (set AFTER
  assigning `render.meshInstances`: the render component resets custom AABBs) and `InstanceEndCullDistance` through `isVisibleFunc`. Edits:
  structure → rebuild, transform / custom data → only the changed instances (`_ConsumeDirtyRange`). Custom data: 8 floats after the matrix
  (ATTR9 / ATTR10), `ud_NumCustomData` per mesh instance; material graphs read them with `PerInstanceCustomData` (MaterialShader.ts declares the
  attributes only for materials that use them).
- **Skinned crowds**: `FSkinnedMeshBatcher` groups skinned mesh instances by `mesh | material | shadows | style | bone count | cell`; the batch
  mesh instance carries an `FCrowdSkinInstance` (PlayCanvas `SkinInstance` whose palette updates are no-ops) holding every member's palette
  (bone world × inverse bind pose, 3 RGBA32F texels per bone, row-major like PlayCanvas). The device `skinVS` override adds
  `gl_InstanceID × ud_CrowdBoneStride` to the bone index when a skinned draw is instanced. Palettes are recomputed in `Flush` (after the
  skeletal proxies pushed their poses) only for batches whose members' pose / transform changed; parts of one character share one palette
  computation per frame. Hidden members also skip PlayCanvas' own palette update. The (unused) instance vertex stream must be allocated —
  WebGL range-checks it (INVALID_OPERATION otherwise). Morph-target meshes are not batched. `r.SkinnedMesh.Instancing 0` turns it off.

## Reflection captures (ReflectionCaptures.ts, core Components/ReflectionCapture.ts)
Capture proxies register in a per-scene `FReflectionCaptureManager` (a `Scene.PostPrepare` entry, created with the first capture). Data per
capture = half-float cube faces in core `ReflectionCaptureStore` (by `CaptureGuid`): loaded from `<Level>.<Guid>.ureflection` next to the
level (same URL rules as landscape payloads), else baked by the backend once `PendingLoads` reaches 0 ("on load"), or on Build ▸ Build
Reflection Captures (`FPlayCanvasBackend.BuildReflectionCaptures`) / `RecaptureScene` / moving a capture in the editor. Bake: the capture camera
renders the six faces (PlayCanvas CubemapRenderer orientations, 90°, linear, exposure = Brightness) into a 128² RGBA16F cube, faces read back
for the payload; then `EnvLighting.generateLightingSource` + `generateAtlas` → env atlas (fresh textures per upload; the manager re-assigns at
once because a bake happens inside `Render`). Use: every 12 frames or on change, each drawn mesh instance gets the atlas of the capture that
dominates at its owner's bounds centre (`ComputeReflectionCaptureWeights`, weight ≥ 0.5; objects larger than 1.5 × the influence keep the
sky) through the **`scene_envAtlas`** mesh-instance parameter (the name lit shaders use for the scene's atlas — `texture_envAtlas` is only the
material-level one). Batchers add `Scene.EnvKeyOf(Component)` to their keys so a batch never spans two captures; instanced draws take their
first member's capture. Without a sky light the scene gets a black env atlas while captures have data (shaders need an env atlas). Editor
save hook (editor/ReflectionCaptureEditor.ts) writes the payloads and lists them in `FLevelJson.Payloads` → web and Playable builds ship them.
Limits: one capture per object (no per-pixel blend / box parallax), the atlas also drives the object's ambient (UE: specular only).

## Engine Scalability (core GameFramework/Scalability.ts)
UE's Settings ▸ Engine Scalability Settings: `Scalability` (one per page) holds `sg.ResolutionQuality` (screen percentage 10..100;
`r.ScreenPercentage` > 0 overrides), `sg.ShadowQuality`, `sg.PostProcessQuality` (0 Low .. 3 Epic) as console variables + the `scalability
[0-3|low..epic|auto]` command; `Version` bumps on every change. The backend re-applies at the start of `Render` (`ApplyScalability`):
| Group | Low | Medium | High | Epic (= the look before scalability existed) |
|---|---|---|---|---|
| Resolution (game viewport clients: drawing buffer = CSS × min(DPR, 2) × % — HUD / UMG stay sharp) | 50 % | 71 % | 87 % | 100 % |
| Shadows: sun cascades / atlas / distance / filter; local light shadows | 1 / 1024 / × 0.6 / PCF3; none | 2 / 2048 / × 0.8 / PCF5 (no PCSS); 256 | 3 / 4096 / 1 / PCSS; 512 | 4 / 4096 / 1 / PCSS; 512 |
| Post process (the HDR chain + compose always runs: an LDR forward path tonemaps each additive particle alone → fire saturates to white) | tonemapping / vignette / grading only | + bloom (5 mip levels), no SSAO / DOF / fringe | + SSAO at half resolution, DOF, fringe | + full-resolution SSAO, 16 bloom levels |
Start-up (game player only — editor viewports / PIE stay Epic unless changed from the menu): `Scalability.InitFromConfig(GetScalabilityDeviceInfo(Backend.GetGpuRendererName()))`
= `AutoDetectQualityLevel` (desktop Epic, desktop integrated GPU (Intel / AMD APU) High, phone / tablet Medium, ≤ 4 cores or ≤ 2 GB Low;
SwiftShader counts as desktop so e2e baselines stay Epic) unless `[/Script/Engine.RendererSettings] r.Scalability.AutoDetect=0`, then
DefaultEngine.ini `[ScalabilityGroups] sg.*=` override single groups (`r.ScreenPercentage` there too). Playable builds use the same runtime, so
phones get Medium automatically. Light proxies read `Backend.ShadowScalability`; `ApplyViewShadows` clamps cascades per view.

## Anti-aliasing (AntiAliasing.ts; core Scalability.GetAntiAliasingSettings)
UE's Project Settings ▸ Rendering ▸ Default Settings ▸ Anti-Aliasing Method = `[/Script/Engine.RendererSettings] r.AntiAliasingMethod`
(0 None, 1 FXAA, 2 TAA, 3 MSAA, 4 TSR drawn as TAA; UE 4's `r.DefaultFeature.AntiAliasing` is still read; absent or −1 = **Auto**,
`Scalability.IsAntiAliasingAuto()`: TAA at sg.AntiAliasingQuality High / Epic = desktops, FXAA at Medium = phones / tablets — decided per
device at start by the auto-detected level, so web and Playable builds pick it themselves; Project Settings writes −1 for Auto) at the
level of `sg.AntiAliasingQuality` (part of the Engine Scalability presets): Low = no AA, Medium = FXAA with a 4-step edge search / MSAA ×2,
High 8 steps / ×4, Epic 12 steps / ×4. `r.AntiAliasingMethod N` (console, `Scalability.SetAntiAliasingMethod`, −1 = back to the project value)
changes it for the session; the backend re-applies on `Scalability.Version` (`ApplyAntiAliasing`), `GetStats().AntiAliasing` = what is in effect.
- **FXAA** (`FFxaaEffect`): a CameraFrame effect at the compose pass' SCENE slot — no extra pass or render target. FXAA 3.11 quality logic on
  the resolved HDR scene texture: edges found on display luma (`× getExposure()`, `sqrt(l / (1 + l))`, thresholds 0.125 / 0.0312, sub-pixel
  0.75), the pixel blended with its neighbour across the edge in Karis-compressed space (`c / (1 + max(c))`) so a bright sky does not win the
  average. Runs before tonemapping / bloom / vignette; UMG / HUD (DOM) and the editor's 2D overlays are never filtered.
- **MSAA**: `CameraFrame.rendering.samples` (multisampled HDR scene target, resolved before the effects); falls back to FXAA when the device
  cannot multisample an HDR format. Geometry edges only (no shader / texture aliasing).
- **TAA** (`FTemporalAAEffect`, TemporalAA.ts; pure math in TemporalMath.ts, `tests/temporal.test.ts`): a CameraFrame effect inserted FIRST
  (bloom / DOF / compose read its output) owning two passes. **Jitter**: per `FSceneView`, Halton(2, 3) offsets (`r.TemporalAASamples`,
  `r.TemporalAAFilterSize`) set as `Camera.projectionOffset` in `BeginView` and reset in `EndView` (pick / capture through the same camera
  stay unjittered); convention `ndc_jittered = ndc − offset` for perspective AND ortho. PlayCanvas' own `camera.jitter` stays 0.
  **Velocity pass** (`FVelocityPass`, postScene stage, RGBA16F + own depth: NDC velocity unjittered current − previous, linear depth, 1):
  walks the scene layer's culled opaque list and draws ONLY what moved since the previous world frame (`FVelocityTracker`, WeakMap per
  mesh instance, rolled once per `UWorld.FrameCounter` so several views of a frame agree): world matrix changed; skinned palette changed
  (previous palette copied to a per-skin `PrevTex`, crowds offset by `gl_InstanceID × ud_CrowdBoneStride`); instanced draws whose
  `FInstanceBuffer` (found through `InstanceBufferOfVertexBuffer`, `Version` bumped per upload) changed — current + previous rows in a
  private instance stream at ATTR7..12. Not drawn (camera reprojection): unknown instance buffers (foliage clusters, GPU particles), morph
  targets, WPO, translucent. **Resolve** (`FTaaResolvePass`, resolve stage, per-view history RGBA16F ×2): neighbourhood mean / sigma in
  YCoCg of Karis-compressed colour (3×3, 5-tap cross at quality 0), velocity of the closest depth in 3×3 (quality 2), object velocity when
  the velocity texel's depth matches the scene depth (± 3 cm + 1 %), else depth reprojection (`ReprojectNdc`), Catmull-Rom history (quality
  ≥ 1), variance clipping γ 1, disocclusion = previous velocity at the history uv differs by > 1.5 px (history dropped), current weight
  `r.TemporalAACurrentFrameWeight` raised towards 0.2 with speed (40 px), blend in compressed space. Per-view state (`FTaaViewState`) is
  invalidated on resize / world change / a 0.5 s pause; states of views unseen for 10 s are freed; `ReleaseResources` frees everything when
  TAA is switched off (Low scalability allocates nothing). `r.TemporalAA.Quality` caps `sg.AntiAliasingQuality` (Medium 0 / High 1 / Epic 2),
  `r.Velocity.EnableVelocityPass 0` = camera-only, `r.Tonemapper.Sharpen` = PlayCanvas CAS in the compose pass (any method).
  `GetVelocityTexture()` exposes the view's velocity buffer (motion blur could reuse it). Stats: `GetStats().VelocityDraws`.
- **SSR** (`FScreenSpaceReflectionsEffect`, ScreenSpaceReflections.ts; inserted before the TAA effect): `r.ReflectionMethod 2` (core
  `Scalability.GetReflectionMethod`, Project Settings ▸ Rendering ▸ Reflection Method; 1 Lumen is drawn as SSR, absent = None) at
  `sg.PostProcessQuality` High / Epic (`SsrQuality` 2 / 3, capped by `r.SSR.Quality`), lit views with post processing, PPV
  `ScreenSpaceReflectionIntensity` > 0. Passes (postScene): **input** = GBuffer-lite of the visible opaque mesh instances whose material is
  smooth enough (`GetSsrSurface`: hint from the material cache = core `EstimateMaterialSurface` — phase-1 values, graph constants, textured
  / unknown roughness = not reflective; un-hinted StandardMaterials without chunk overrides, e.g. imported glTF, read their own
  gloss / metalness) — MRT RGBA16F (octahedral world normal, roughness, linear depth) + RGBA8 F0, own depth, static + our instanced
  draws (no skinned / landscape / foliage); **trace** (half resolution below quality 3): view-space ray of the reflected view vector,
  linear steps (12 / 20 / 32 / 48 × (0.5 + Quality % / 100)), thickness test against the scene linear depth, 4 binary refinements, glossy
  rays jittered in a roughness cone when TAA runs (`bTemporal`); fades: screen border, roughness → Max Roughness, ray length, rays facing the
  camera; **composite** into a scene-format target = scene + Intensity × fade × EnvBRDF(F0, roughness, N·V) × (hit − sky env atlas sample),
  then the TAA resolves it. A view whose previous frame drew no reflective surface skips trace + composite (`executeEnabled`). Scratch
  targets per scene size (≤ 4 sizes, unused ones freed after 120 frames, all freed when SSR switches off). Stats: `GetStats().SsrDraws`.
- Without CameraFrame (`bPostProcessing: false`: asset previews, thumbnails, `Capture`) the canvas' own MSAA (`bAntialias`) applies.
Cost (ThirdPerson web build, GTX 1650 ANGLE D3D11, median GPU ms of `Backend.Render` via `EXT_disjoint_timer_query_webgl2`): desktop Epic
1600×900 None 3.14 → FXAA 3.47 (+0.33) · MSAA ×4 3.33 (+0.19) · TAA 3.49 (+0.35); emulated phone (auto Medium, 585×1299, CPU 4×) None
0.98–1.01 → FXAA 1.06–1.09 (+0.05–0.12), CPU unchanged. Measured with `r.AntiAliasingMethod` switched in the running game.

**TAA + velocity buffer and SSR (2026-11)** — packaged ThirdPerson web build, `UNDOT_E2E_GPU=1` (GTX 1650, ANGLE D3D11), pawn running in a
circle (camera + skinned character moving), `node scripts/e2e/render/game-aa-perf.mjs`; median GPU ms of `Backend.Render` (timer query) and
TAA + SSR target MB. FXAA = the default (pixels and cost unchanged). Velocity draws: 3–5 (character parts); SSR input draws: 8 (10 with
`r.SSR.MaxRoughness 1`, the worst case "SSR(all)"). Low = no AA / SSR at all: 0 velocity draws, 0 MB.

| Profile / level | Buffer | FXAA | TAA | TAA + SSR | TAA + SSR(all) |
|---|---|---|---|---|---|
| Desktop Epic | 1600×900 | 4.93 ms, 0 MB | 3.78 ms*, 55 MB | 4.34 ms, 99 MB | 5.28 ms, 99 MB |
| Desktop High | 1392×783 | 1.27 | 1.55 (+0.28), 42 MB | 1.76 (+0.49), 69 MB | 1.99 |
| Desktop Medium | 1136×639 | 0.62 | 0.76 (+0.14), 28 MB | = TAA (SSR off) | = TAA |
| Desktop Low | 800×450 | 0.35 (no AA) | 0.34 (no AA, 0 MB) | 0.36 | 0.35 |
| Phone Epic (412×915 @2.625, CPU ×4) | 824×1830 | 3.51 | 3.44*, 58 MB | 3.85, 104 MB | 5.60 |
| Phone High | 716×1592 | 1.36 | 2.02 (+0.66), 44 MB | 2.26 (+0.9), 72 MB | 2.57 |
| Phone Medium (auto) | 585×1299 | 0.98 | 1.16 (+0.18), 29 MB | = TAA (SSR off) | = TAA |
| Phone Low | 412×915 | 0.51 (no AA) | 0.51 (no AA, 0 MB) | 0.54 | 0.56 |

(* Epic frames are dominated by full-resolution SSAO and vary ±1 ms between runs: TAA ≈ FXAA there.) CPU of `Backend.Render` stays
0.6–1.4 ms on the desktop / 5–10 ms at CPU ×4 (the throttled page's noise dominates; the velocity pass walks the culled opaque list once).
Playable Ads build of ThirdPerson (PlayableAds plugin): 3.30 MB (limit 5 MB); TAA + SSR run in its `*_Preview.html`.

## Shader compilation at load (Backend.bAsyncShaderCompile)
While `bAsyncShaderCompile` is true (the game player sets it between map load and the first visible frame), the main view's camera passes call
`device.setShader(shader, true)`: draws whose program is still compiling are skipped (`KHR_parallel_shader_compile`), so the visible programs of
the level — including what BeginPlay spawned (`UGameEngine.WaitForShaders`) — compile in parallel under the loading screen instead of blocking
one after the other on the first game frames. `GetPendingShaderCount()` = programs not linked yet. Sky / reflection bakes, Niagara GPU passes, captures and
picking stay synchronous (one-shot renders must not be skipped); eye-adaptation probes are skipped during warm-up.

## Performance (2026-11, headless Chrome on the owner's GTX 1650 via ANGLE D3D11; CPU ms of `Backend.Render`)
| Scene | Before (item 11) | After | PiaEngine 3D (same scene, its editor's ThreeBackend.renderGame) |
|---|---|---|---|
| 5000 cubes, 4 materials, sun 3 cascades | 14165 draws, 144 ms (SwiftShader) | 40 draws (incl. ~24 post passes), 4.8–6.8 ms | 9 draws, 23.6 ms (materials with Enable GPU Instancing); 6489 draws, 212 ms without |
| 200 mixed meshes (4 shapes × 4 materials) + floor + sun | — | 44 draws, 1.5–2.5 ms | 11 draws, 1.1 ms instanced; 381 draws, 5.3 ms without |
| 100 animated skeletal characters | 826 draws, 15.7 ms | 34 draws, 6.0 ms (+ anim 1.3 ms) | 211 draws, 9.7 ms baked animation; 405 draws, 60 ms without |
| 200 mixed static meshes, built lighting (Preview, Stationary sun) | 44 draws (15 shadow), 635k tris, 3.29 ms CPU, 3.31 ms CPU + GPU (gl.finish) | 29 draws (0 shadow), 159k tris, 1.27 ms, 1.28 ms | — (PiaEngine has no lightmaps) |
| ThirdPerson packaged game, built (Medium) vs Force No Precomputed Lighting | 47 draws (15 shadow: all movable), 0.84 ms | 47 draws, 0.85 ms (static block-out was already instanced: the gain is GI, not cost) | — |
How to rerun: testing.md "Render benchmarks".

**Packaged templates (render audit, 2026-11)** — web builds, headless Chrome on the GTX 1650 (ANGLE D3D11); desktop = 1600×900 DPR 1;
"mobile" = 412×915 CSS at DPR 2.625 (capped to 2), touch, CPU throttled 4× (the GPU is still the desktop one: GPU ms only scale with pixels and
passes). Render = CPU ms of `Backend.Render` per frame, GPU = `EXT_disjoint_timer_query_webgl2` around it, VRAM = PlayCanvas texture memory.
Desktop auto-detects Epic = unchanged pixels / numbers (ThirdPerson: 50 draws (15 shadow), 157k tris, Render 1.6 ms, GPU 4.3 ms, 67 MB).
| Template, mobile emulation | Before (= Epic): buffer, draws (shadow), Render, GPU, VRAM, fps | After (auto = Medium) |
|---|---|---|
| ThirdPerson | 824×1830, 50 (15), 11.4–15.6 ms, 4.3 ms, 67 MB, 28–40 | 585×1299, 36 (10), 8.6–10.1 ms, 1.1–2.4 ms, 31 MB, 42–50 |
| ThirdPerson LandscapeDemo | 81 (47), 8.6 ms, 3.1 ms, 51 MB, 61 | 60 (35), 6.2 ms, 1.0 ms, 14 MB, 75 |
| TopDown | 53 (24), 8.9 ms, 3.1 ms, 50 MB, 69 | 36 (16), 7.8 ms, 0.7 ms, 13 MB, 70 |
| FirstPerson | 38 (9), 16.2 ms, 3.5 ms, 58 MB, 34 | 26 (6), 7.4 ms, 1.3 ms, 22 MB, 65 |
| Blank | 26 (3), 6.8 ms, 2.3 ms, 50 MB, 102 | 16 (2), 5.8 ms, 0.6 ms, 13 MB, 113 |
ThirdPerson per level on the same emulated phone (`scalability N`): Low 412×915, 20 draws (5), GPU ~1–1.6 ms, 22 MB · Medium 585×1299, 36 (10),
0.9–2.4 ms, 31 MB · High 716×1592, 50 (15), 2.2 ms, 62 MB · Epic 824×1830, 50 (15), 4.0–4.3 ms, 67 MB. With 4× CPU throttling the frame stays
CPU-bound (world tick 6–9 ms + Render 9–10 ms), so fps moves less than GPU time — on a real phone the GPU share is the larger one.
Where the GPU time goes (desktop, Epic, timer query per render pass): SSAO 1.4–3.4 ms + its depth-aware blur 1.3–2.6 ms ≈ half of every
template's frame (Blank included), scene forward 0.5–1.1 ms, sun shadows 0.4–0.6 ms, bloom (9 down + 8 up passes at half res) 0.2–0.4 ms,
compose 0.1–0.2 ms. The 4096² 16-bit sun atlas is 32 MB of the 50 MB a Blank level allocates. Hence Medium = no SSAO, 2048 atlas, 71 %.
CPU at 4× throttle: PlayCanvas submit (`frameGraph.render`) is the largest render part (3–7 ms), `Scene.Prepare` 0.1–3 ms (Niagara CPU fill +
skeletal poses in ThirdPerson); world tick 3–12 ms (character movement, animation, Rapier) is game code, not rendering.
Load (desktop, cold cache): 2.5–10 s, dominated by shader program compilation — 1.6 s of finalize on the first frame of an EMPTY level, 4.4 s
in ThirdPerson (34 programs, ANGLE D3D11 ≈ 100 ms each). Async warm-up (A/B against the same build with `KHR_parallel_shader_compile`
hidden, i.e. the old blocking path; navigation → first game frame, two rounds): ThirdPerson 7.0 / 5.9 s vs 7.2 / 7.4 s, TopDown 3.9 / 4.2 s vs
4.1 / 7.6 s; the pawn's programs compile under the loading screen. Drawing everything (frustum culling off) during warm-up was tried and
dropped: +3–4 s in ThirdPerson. Sky env-atlas bake (~0.7 s) and Niagara GPU sim passes still compile synchronously (ROADMAP item 11 Next);
the eye-adaptation probe shader is created with the CameraFrame so it is ready by the first probe. Per-frame garbage: 20–100 KB / frame, mostly PlayCanvas
internals, UMG DOM sync and Rapier wrappers; the renderer's own post-process / fog settings objects are now reused.
PiaEngine: no equivalent packaged templates to compare 1:1; the synthetic scenes above remain the comparison (Undot is ahead on draws / CPU).
Anti-aliasing: see "Anti-aliasing" above (Auto by default: TAA on desktops, FXAA on phones).

## Static lighting (Lightmaps.ts, LightmassExport.ts; core Lightmass/, architecture.md §18)
- **Manager**: `GetLightmapManager(Scene)` is attached to every scene (`Scene.StaticLighting`, a `PostPrepare` entry). Each Prepare: load
  `<Level>.<Guid>.ulightmap` once per level (missing = `null` in `MapBuildDataStore`), switch data when the store changes (pages → RGBA8
  textures, probes → one RGBA16F **3D texture** nx × ny × 4nz: 4 slabs A / Bx / By / Bz), then set the volumetric-lightmap uniforms
  (`ud_VLM*`, global scope values — every lit shader declares them; a dummy 3D texture when none). On data change `ApplyAll` marks static mesh
  components dirty and light proxies re-evaluate visibility.
- **Lightmap path**: `FStaticMeshSceneProxy.UpdateState` ends with `ApplyToProxy`: mesh instances of a Static receiver with an entry and a uv1
  stream get `SHADERDEF_LM` (+ `SHADERDEF_LMAMBIENT` when the sky is baked), `instance_lightMap` = page, `ud_LightmapShadowMap`,
  `ud_LightmapST` (scale / bias), `ud_LightmapParams` (RGBM range, has-shadow, density view page size). Parameters only exist on LM mesh
  instances and every LM mesh instance sets all of them (no uniform leaks). Textures are set with `setParameter`, never
  `setRealtimeLightmap` (its ref counting would destroy the atlas with the last mesh instance).
- **Instancing**: the batch key adds `|lm<page>`; each member's rectangle (scale.x, bias.x, bias.y) is written into the spare 4th row of its
  instance matrix (`instance_line1..3.w`, `FInstanceBuffer.SetLightmapST`); the `transformInstancingVS` override zeroes those for the model
  matrix and `uv1VS` passes them to the fragment shader (`ud_vLightmapST`, scale.y = scale.x × page aspect from `ud_LightmapST.x`). The batch
  mesh instance takes its first member's lightmap path (`ConfigureBatchMeshInstance`, re-applied on every Commit). Instanced == individual.
- **ISM / HISM** (`FInstancedStaticMeshSceneProxy.ApplyLightmaps`, end of every UpdateState): `ApplyToInstancedDraw` gives a cluster draw
  the lightmap path when EVERY instance of it has an entry (`<Key>#<i>`) on ONE page (the baker packs a component's instances together,
  `PackGroupedRects`); rectangles go through `FInstanceBuffer.SetLightmapST`, else the draw stays realtime. `Page.Aspect` = width / height
  (square entries: scale.y = scale.x × W / H — non-square pages were wrong before 2026-11).
- **Landscape** (`FLandscapeSceneProxy.ApplyStaticLighting`, after UpdateState and every geometry rebuild): the vertex stream carries
  TEXCOORD1 = `LandscapeLightmapUV` (grid vertices on texel centres of the component's R × R lightmap, R = `GetLandscapeLightmapResolution`)
  — the export (`LightmassExport`) writes the same UVs; `ApplyToComponentMeshInstance` sets the path. Lightmapped landscape / ISM draws
  leave the Stationary sun's shadow map like static meshes (`bExcludeStaticCasters`). Proxies exposing `ApplyStaticLighting()` are
  re-applied by `ApplyAll`. Foliage / grass components stay dynamic (volumetric lightmap).
- **Chunk overrides** (device-wide, `InstallLightmapShaderChunks`, stock text checked): `lightmapPS` (RGBM decode, shadow channel → global
  `ud_LmShadow`, density colours into `litArgs_emission`), `ambientPS` (non-lightmapped shaders: `ud_SampleVLM(vPositionW, normal)` replaces the
  ambient when a volume exists, and sets `ud_VLMSunVisibility`), `lightFunctionLightPS` (after PlayCanvas' shadow: directional lights take
  `min(shadow, ud_LmShadow)` on lightmapped receivers, `min(shadow, ud_VLMSunVisibility)` on the others — only inside `LIGHT{i}CASTSHADOW`).
- **Lights**: built Static lights are disabled (`FLightSceneProxy.UpdateVisibility` asks `IsLightBaked`). Static casters leave the shadow map
  (`castShadows = false` on lightmapped mesh instances) only when the level's only shadow-casting realtime light is the Stationary directional
  light with the baked channel and `DynamicShadowDistanceStationaryLight` 0 (UE) — other shadowing lights keep all casters.
- **View modes**: `FSceneView.LightingViewMode` ('LightingOnly' | 'LightmapDensity', with ViewMode 'Lit') → `Scene.LightingViewMode`; the
  manager re-runs static mesh proxies' UpdateState + `Batcher.Flush` when it changes (viewports alternate) and `OverrideMaterials` swaps opaque
  static mesh instances to a grey (Lighting Only) or emissive debug material; density = texels per cm from screen-space derivatives
  (UE colours: 0.2 / cm ideal green, blue below, red towards 0.8).
- **Export** (`ExportLightmassScene`): geometry from the drawn `pc.Mesh` streams (positions / normals / uv1 / indices × world matrix → UE cm),
  slot materials via core `EstimateMaterialLighting` (+ texture averages read from loaded images), imported glTF materials from the
  StandardMaterial; lights with the same constants as `FLightSceneProxy`; sky from `EvaluateSky` × the sky light scale / lower hemisphere.
- **Perf**: lightmapped draws replace the env-atlas ambient fetch by one RGBM fetch (+ shadow fetch with a Stationary sun); dynamic objects pay 4
  3D-texture fetches for the volumetric lightmap. The win is in shadow passes (static casters out) and in Static lights (gone). Numbers in
  "Performance".

## Sky
`Sky.ts`: analytic single-scattering-style model (Kasten–Young air mass, Rayleigh zenith→horizon blend, Henyey–Greenstein Mie glow,
reddened sun at low elevation, ground below the horizon, faint night). Inputs: first visible `USkyAtmosphereComponent` + the
atmosphere sun light (`bAtmosphereSunLight`, else any directional). Baked on the CPU into half-float cubes: background 128² (no disc —
the sun is an additive sprite placed along the light direction, size from `LightSourceAngle`, min 1.2°) and, when a `USkyLightComponent`
exists, a 32² lighting cube (× sky light intensity / colour, lower hemisphere = `LowerHemisphereColor` when "solid colour") →
`EnvLighting.generateLightingSource` + `generateAtlas` → `scene.envAtlas` (ambient + reflections). `SLS_SpecifiedCubemap` uses an
equirect `UTexture2D`. Re-baked when inputs change (≤ every 80 ms); without real-time capture only on `RecaptureSky()`.
PlayCanvas samples cube maps with X mirrored — `BakeSkyCubemap` accounts for it (tested). Without a sky light: no IBL, a tiny constant
ambient. Without an atmosphere: black background (like UE).

## Materials
`UMaterialInterface.Resolve(): FResolvedMaterial` (core) → `FMaterialCache` → one `pc.StandardMaterial` per material / instance.
- **Phase-1 parameter materials** (`FResolvedMaterial.Graph === null`): StandardMaterial properties (metalness workflow, `gloss = Roughness`
  with `glossInvert`, ORM = R occlusion / G roughness / B metallic, normal map × `NormalStrength`, emissive HDR via `emissiveIntensity`,
  Masked = alpha test on base colour alpha, Translucent / Additive blending without depth write, TwoSided = no culling + two-sided lighting,
  Unlit = emissive only).
- **Material graphs** (`Graph.Compiled.bSuccess`): `MaterialShader.ts` builds StandardMaterial chunk overrides from the compiled GLSL
  (architecture.md §4 "Materials"); the cache sets the parameter / texture uniforms, 1×1 placeholders (`FTextureCache.GetPlaceholder`) while
  textures load, a flat normal map / white AO map when Normal / Ambient Occlusion are wired (PlayCanvas only builds the TBN / AO path then),
  `diffuseVertexColor` when the graph reads Vertex Color, `ud_Time` / `ud_RealTime` in `Tick(World)` (world time in game worlds, real time in
  editor and preview worlds). A failed compile draws `DefaultMaterial`. The Unlit view mode adds `UD_UNLIT_VIEW` (base colour shown as emission).
  `HasTimeDependentMaterials()` tells on-demand hosts to keep redrawing.
- Re-applied when `GetRenderVersion()` changes (instances track their parents; graph materials also follow
  `GMaterialDependencyEpoch` — material function Apply / reload, parameter collection layout) — dynamic instances update every frame at no
  cost to proxies (the PC material object is shared); skinned meshes (SkeletalMeshProxy) use the same cache.
- **Specular** (graph materials, pin wired, lit): `useMetalnessSpecularColor` + white `specular` + a `specularityFactorPS` chunk
  `dSpecularityFactor = Specular × 2` → dielectric F0 = 0.04 × 2 × Specular = UE's 0.08 × Specular. Unwired / phase-1: PC's F0 0.04 (= UE 0.5).
- **Built-ins added by usage flags** (MaterialShader.ts; nothing is declared for materials that do not use them): Object Position / Radius /
  Local ↔ World → varyings with `dModelMatrix` columns (per instance with instancing) + `ud_ObjectLocalRadius` (mesh-space bounds radius set
  per mesh instance by the static mesh proxy / instanced batch, 0.866 m default); View transforms → `matrix_view` (PlayCanvas' `VIEWMATRIX`
  guard); Tangent space → a cotangent frame from screen derivatives of `vPositionW` / UV0 (pixel shader only); Screen Position / View Size →
  `ud_ViewSizeParams` (w, h, 1 / w, 1 / h of the view being rendered, set in `FMaterialCache.Tick(World, Width, Height)` — PC's
  `screen_size` is the canvas size, wrong for captures); Scene Depth / Depth Fade → `#include "screenDepthPS"` (forward pass only).
- **Scene depth**: when an acquired material reads it (`FMaterialCache.UsesSceneDepth()`), `ConfigureCamera` adds `LAYERID_DEPTH` to the
  camera's layers and calls `camera.requestSceneDepthMap(true)` (the grab happens at the Depth layer, between the scene layer's opaque and
  transparent sub-layers); the CameraFrame main camera uses `CameraFrame.rendering.sceneDepthMap` (depth prepass) instead. Off again when no
  such material is drawn.
- **Material Parameter Collections**: `Tick(World)` collects the collections of every acquired graph material and sets their slot uniforms
  (`ud_MPC_<hash>_<slot>`, vec4) on the device scope from `Collection.GetInstance(World)` (subarray views, no allocation) — never per
  material, so a value change costs one uniform upload and no recompile; editor / preview worlds read their own instances (defaults).
- **Bounds Scale** (`UPrimitiveComponent.BoundsScale`, for World Position Offset): static mesh proxies set a scaled custom AABB per mesh
  instance (`setCustomAabb`), the auto-instancing batches grow their AABB from it. 1 = mesh bounds (default).

## Meshes
Engine shapes (`/Engine/BasicShapes/Cube|Sphere|Cylinder|Cone|Plane`, UE sizes) are PlayCanvas geometry generated once. glTF/GLB payloads load
once per asset (`.glb` bytes fetched once: also used for complex collision triangles when `CollisionComplexity` asks for it →
`UStaticMesh.SetComplexCollisionData`) and are instantiated per component under `Import` (asset import transform) → `GltfFix` (+90° PC Y).
Slot i = glTF material i; a slot without a material keeps the imported glTF material. FBX / OBJ are not supported (PlayCanvas loads glTF only).

## Particles (Niagara)
`FNiagaraSceneProxy` (UNiagaraComponent) is a dynamic proxy: `Scene.Prepare(View)` calls `UpdateDynamicData(View)` with the view being
rendered / picked / captured (camera-facing geometry depends on it). One `pc.MeshInstance` per enabled renderer of each emitter, one
dynamic `VertexBuffer` (14 float32 per vertex: position, normal, UV0, UV1, RGBA colour) grown by powers of two with a static index
buffer prefilled for the capacity (quads / ribbon segments / repeated mesh indices), partial `unlock(0, bytes)` uploads, `setCustomAabb`
from the written vertices (or the fixed bounds). After replacing buffers, `mi.mesh = mesh` is assigned again (PlayCanvas re-reads the
vertex format). Triangles wind counter-clockwise as seen from the camera, so one-sided materials draw. Mesh particles read the static
mesh's triangles once (engine shape or the first mesh of the glTF payload, import transform applied, node transforms ignored) and
transform them per particle (cap 16 M vertices). Materials: the renderer's material through `FMaterialCache` (graph materials using
`Particle Color` get `diffuseVertexColor`), else per-backend defaults (`DefaultSpriteMaterial` / `DefaultRibbonMaterial`: unlit, a soft
texture × vertex colour, translucent, no depth write, no culling; a lit vertex-coloured mesh material). Picking maps the instances to
the component; the selection outline uses the proxy entity. In editor / preview worlds the proxy also advances auto-activated
systems (`UNiagaraComponent._TickFromRenderer`). Perf (20 000 sprites, 10 systems, headless SwiftShader Chrome): vertex fill ≈ 10 ms /
frame; simulation ≈ 3.2 ms in Node (scripts/e2e/niagara/demo-perf.js).

**GPU emitters** (`NiagaraGpu.ts`, architecture.md §13 "GPU simulation"): per frame and GPU emitter, one update pass per queued step + one
display pass (fullscreen quads over the used rows of the state textures, `RenderPassShaderQuad`, run from `UpdateDynamicData` before the
frame renders), then one instanced draw per renderer — no vertex upload, no CPU particle loop. Draw counters include the sim passes (2 per
emitter per frame). Sorting adds log²(N)/2 quad passes per view and renderer (cached while state and camera do not change).
**CPU emitters** draw sprites / meshes through the same instanced path (WebGL2): each simulated frame the data set is packed into six RGBA32F
textures in the GPU layout (FNiagaraCpuParticleTextures, 96 B per particle instead of 4 vertices × 56 B, sorted order when the renderer
sorts, uploaded once per frame — later views skip it) and the vertex shader builds the quads / meshes; only ribbons (and WebGPU) keep the
dynamic vertex streams. Culling box = the packed centres ± the largest sprite / scaled mesh. The CPU simulation runs the fused, blocked update
(NiagaraFusedUpdate.ts, architecture.md §13).

Perf, `scripts/e2e/niagara/demo-gpu-perf.js` (10 systems, sprites, Initialize / Shape / cone velocity / Particle State / gravity / drag /
curl noise / scale colour / scale size / solve, 1600×900, ms per frame, best of 3 rounds on a loaded machine; Sim = `World.Tick`, Fill =
the proxies' `UpdateDynamicData` (CPU: vertex streams before, texture packing after; GPU: sim passes), Render = `Backend.Render` CPU):

| Live particles | GPU sim, GTX 1650 (ANGLE D3D11): Sim + Fill + Render | CPU sim before (vertex streams, per-module loops) | CPU sim after (fused + texture upload) | GPU sim, SwiftShader: Frame | CPU sim before, SwiftShader: Frame |
|---|---|---|---|---|---|
| 20 000 | 0.02 + 0.23 + 0.9 = 1.2 (58 draws) | 5.8 + 6.3 + (refill) = 14.4 (38 draws) | 3.8 + 1.7 + 2.0 = 7.4 (38 draws) | 3.4 | 238 |
| 100 000 | 0.04 + 0.25 + 1.05 = 1.3 | 34 + 35 + (refill) = 73 | 21 + 10 + 3.0 = 34 | 1.8 | 560 |
| 500 000 | 0.05 + 0.39 + 1.3 = 1.7 | 119 + 122 + (refill) = 258 | 67 + 43 + 2.2 = 113 | 2.0 (Subzero: `gl.finish` does not wait for rasterization) | 1167 |

(Before, `Backend.Render` filled the vertex streams again: its time includes a second fill.)

CPU simulation vs PiaEngine (no GPU particles; its CPU `ParticleSystem` = Unity-like spawn / velocity / gravity, drawn as `THREE.Points`),
Node, CPU time per frame, min of 3 (scratch benchmark bundled from both repos' core):

| Particles | PiaEngine | Undot, same module set — before / after | Undot, full set above — before / after |
|---|---|---|---|
| 20 000 | 0.53 | 0.94 / **0.31** | 2.8 / 2.5 |
| 100 000 | 4.95 | 5.0 / **1.9** | 14.2 / 13.8 |
| 500 000 | 18.0 | 23.9 / **11.5** | 77 / 78 (curl noise = half of it: 6 sines per particle) |

The GPU path costs ~0.1 ms of CPU at any count.

## Landscape
`FLandscapeSceneProxy` per `ULandscapeComponent` (a `Scene.DynamicProxies` member): its entity carries the component transform (actor scale
100 → 1 m quads); one dynamic vertex buffer of (S+1)² vertices (position, normal from central differences, UV0 = landscape grid coords),
rebuilt when `FLandscapeData.OnChanged` touches the component (+1 vertex for normals). LOD = which vertices the index buffer uses (every
2^k-th row / column + the last one); index buffers are shared per device and (size, LOD, W / E / S / N edge LOD) — an edge takes the coarser
LOD of both components, the border ring is zipped, so there are no cracks (`tests/landscape-lod.test.ts`). LODs come from the component's
screen size (UE's LOD 0 Screen Size / LOD 0 / Other LODs, `MaxLODLevel`), computed once per view for the whole landscape
(`FLandscapeRenderShared`). Weightmaps (RGBA8, landscape-sized, material layer order) + visibility (R8) are set per mesh instance with
`ud_LandscapeParams`; the custom AABB is in the entity's local space (PlayCanvas' convention). Components with holes use
`LandscapeHoleMaterial` if set. Worlds with a landscape raise their directional lights' `normalOffsetBias` to ≥ 0.3 (terrain acne).
`GetLandscapeRenderStats(Scene)` = components / triangles / LOD histogram. Perf (505×505, 8×8 components, SwiftShader, sun with cascades):
ground view 28.5 ms CPU / 235k triangles (LOD 0 / 1 / 2 = 18 / 45 / 1), mid 9.0 ms / 218k, high 6.7 ms / 42k; Prepare 0.3–1.3 ms
(`scripts/e2e/landscape/demo-perf.js`).
## Foliage and grass (FoliageProxy.ts; core Foliage/ + Landscape/LandscapeGrass.ts, architecture.md §22)
- `FFoliageSceneProxy` (registered for `UFoliageInstancedStaticMeshComponent` and `UGrassInstancedStaticMeshComponent`, a `Scene.DynamicProxies`
  member) extends the static mesh proxy: the mesh's own mesh instances stay hidden templates (never auto-instanced). Per mesh section it adds
  TWO mesh instances straight to `Scene.Layer`: a forward one (`castShadows = false`, `addMeshInstances`) and a shadow-only one
  (`addShadowCasters` only — PlayCanvas draws layer shadow casters that are not in the forward list). Picking maps the forward one to the component.
- Per prepared view: grass components run `UpdateGrass(ViewLocation)` (tiles); the component's clusters (`FInstanceCluster`: 10 floats per
  instance + UE bounds) are culled on the CPU — distance to the cluster box ≤ End Cull Distance (× `Scalability.GetFoliageSettings()`), sphere vs
  a cone around the view direction that contains the frustum for aspects up to 3:1 (no frustum object, no allocation) — and the visible
  clusters' cached GPU matrices (per cluster object + version, UE → PlayCanvas TRS × the template's node transform) are copied into ONE
  instance buffer, uploaded with `VertexBuffer.unlock(0, n × 64)` only when the visible set (cluster ids + versions) changed. Shadow draw:
  clusters within the type's Shadow Cull Distance (no cone test: casters behind the camera still shadow the view), so foliage only ever lands in
  the near cascades. Custom AABBs = union of the written clusters in the draw entity's local space.
- Fade: a per-device material variant (copy of the drawn material, re-copied in `UpdateMaterials`) whose `transformVS` (PlayCanvas' chunk or the
  graph's WPO-patched one) shrinks each instance to its origin between start and end cull distance (`ud_FoliageView` = the main camera in
  PlayCanvas metres, device scope per view; `ud_FoliageFade` per mesh instance). Runs in the shadow pass too. Wind = the material's own WPO.
- Stats: `GetFoliageRenderStats(Scene)` (components, clusters, visible clusters, instances, drawn, in shadows, draws, uploads) and
  `Backend.GetStats().FoliageInstances / FoliageDrawnInstances / FoliageDraws`.
- Spline meshes (`SplineMeshProxy.ts`): template mesh vertices read back (`getPositions / getNormals / getUvs / getIndices`), moved to component UE
  space, bent by core `SplineMeshDeformPoint` (normals rotated with the curve frame), new `pc.Mesh` per section owned by the render component.
- **Benchmark** (2026-11, packaged ThirdPerson LandscapeDemo web build, headless Chrome on the GTX 1650 via ANGLE D3D11, `UNDOT_E2E_GPU=1`,
  `node scripts/e2e/foliage/game-perf.mjs <url> <out> [extra]`; Render = median CPU ms of `Backend.Render`, GPU = timer query around it, phone =
  412×915 @2.625 touch + CPU ×4, auto = Medium). Default content: 7 189 painted instances (1 985 pines, 3 666 bushes, 1 538 rocks) + meadow grass:

  | Profile | Buffer | Draws (shadow) | Triangles | Foliage + grass (drawn) | Render CPU | GPU | VRAM | fps |
  |---|---|---|---|---|---|---|---|---|
  | Desktop Epic | 1600×900 | 110 (66) | 1.32 M | 46 859 (24 972) | 0.4 ms | 5.0 ms | 55 MB | 198 |
  | Phone Medium (auto) | 585×1299 | 88 (53) | 0.90 M | 11 781 (7 653) | 3.6–3.8 ms | 2.0–2.1 ms | 18 MB | 100–131 |
  | Phone Low | 412×915 | 52 (27) | 0.55 M | 5 813 (4 317) | 3.0–4.0 ms | 1.0–1.6 ms | 9 MB | 105–120 |

  With 50 000 painted instances (the painted ones copied at runtime) + grass:

  | Profile | Draws (shadow) | Triangles | Foliage + grass (drawn) | Render CPU | GPU | VRAM | fps | World tick |
  |---|---|---|---|---|---|---|---|---|
  | Desktop Epic | 110 (66) | 3.04 M | 89 670 (35 385) | 0.6 ms | 7.5 ms | 57 MB | 141 | 0.2 ms |
  | Phone Medium | 88 (53) | 1.98 M | 39 199 (15 649) | 4.6 ms | 3.1 ms | 20 MB | 104 | 1.5 ms |
  | Phone Low | 52 (27) | 1.03 M | 25 483 (9 880) | 3.4 ms | 2.2 ms | 11 MB | 130 | 1.3 ms |

  Foliage costs 9 draw calls whatever the instance count (3 types × forward + shadow, 2 sections for the pine, grass). Before the merged foliage
  collision (one collider per pine / rock shape: 24 000 colliders) the phone's world tick was 88.8 ms (Rapier's JS walks every collider per step),
  3.1 ms with collision off — hence `FOLIAGE_MERGED_COLLISION_THRESHOLD`. Synthetic render demo (`?scene=niagara&static=1` +
  `scripts/e2e/foliage/demo-setup.js` + `demo-perf.js`, engine Cone / Sphere / Cube = dense meshes, 50 000 instances + 40 000 grass cubes):
  Epic ground view 151 draws (96 shadow), 12 M triangles, CPU 3.0 ms, GPU 8.9 ms; Medium 2.2 / 3.0 ms. PiaEngine has no foliage / grass system
  to compare with; its instanced-material path is in "Performance" above.

## Paper2D (Paper2D.ts; core Paper2D/, architecture.md §20)
- **Sprite batcher** (`FSpriteBatcher`, one per scene, created by the first Paper2D proxy, a `Scene.PostPrepare` entry): every visible sprite
  instance (sprite / flipbook component, grouped-sprite entry) is keyed by sprite material variant × geometry (shared unit quad when the
  render geometry is one unrotated box, else the sprite's own triangle mesh) × 100 m cell (centred on the origin) × cast shadows. One
  instanced mesh instance per batch; per-instance stream = `FInstanceBuffer` with custom data: 16 floats PlayCanvas matrix (quad corner →
  world, quad axes scaled by the box size) + ATTR9 UV rect (u, v, du, dv) + ATTR10 linear colour. Only instances reported dirty
  (`UpdateState` / `UpdateTransform` / flipbook frame changes / sprite asset version) are rewritten; the string key is rebuilt only when a
  key part changes; translucent batches sort their instances by Translucency Sort Priority then depth along the view (re-sorted when the
  view turns or members change) and give PlayCanvas a `calculateSortDistance`.
- **Sprite material variants** (`FSpriteMaterials`, per backend): copy of `Materials.Get(M, bUnlit)` + `SPRITE_DECL_VS` (under INSTANCING:
  `attribute vec4 ud_SpRect` and `#define vertex_color ud_SpColor`, which renames the vertex-colour attribute declared next to the
  per-instance colour), `uv0VS` (`rect.xy + uv × rect.zw`), graph materials' `ud_vUv0 = vertex_texCoord0` rewritten the same way.
  Re-copied when the material's render version / texture cache version changes; nothing drawn until the texture has loaded.
- **Editor views**: selected sprites leave their batch and draw their own non-instanced mesh instance (outline); picking
  (`Scene.PickModeHooks`) switches every sprite to its own mesh instance. Flipbooks in editor / preview worlds animate from the proxy's
  clock (`DynamicProxies`) without touching the component's saved `AccumulatedTime`.
- **Tile maps**: one static mesh per layer × 32×32-cell chunk × tile set (vertices in the component's PC space, UV + colour per vertex,
  non-instanced path of the same material variants), rebuilt when `UPaperTileMap.GetContentVersion()` / colour / view mode change (polled
  per prepared view: painting changes no render state).
- **Stats**: `GetStats().SpriteBatches` / `Sprites`.
- **2D colours**: Post Process ▸ Film ▸ Tone Curve Amount < 0.5 = `TONEMAP_LINEAR` (CameraFrame, plain camera and captures), with Manual
  exposure bias log2(1 / 0.6) the exposure is 1 and unlit sprites keep their texture colours (the 2D template's post volume).
- **Benchmark** (render demo `?scene=paper2d&count=10000&static=1[&flip=1|&moving=10000]`, `node scripts/e2e/paper2d/bench.mjs <demo url>`,
  GTX 1650 ANGLE D3D11, CPU ms of `Backend.Render` incl. scene prepare): 10 000 sprites = **1 sprite draw** (21 draws in total with the Epic
  post chain). Desktop: static 0.75 ms, 10 000 animated flipbooks 2.6 ms (+ 1.9 ms component ticks), 10 000 moving sprites 12.3 ms.
  Emulated phone (412×915 @2.625, CPU ×4): static 4.6 ms, flipbooks 20 ms (+ 6 ms ticks), all moving 74 ms. The 2D template itself:
  6 draws, ~1 ms.

## Spine (plugin: `plugins/SpinePlugin/Source/SpinePlugin/SpineRenderProxy.ts`, architecture.md §26)
- One proxy per `USpineSkeletonRendererComponent`, a `Scene.DynamicProxies` entry: per prepared view it advances editor previews
  (`_TickFromRenderer`), holds the backend's pending-load count while the skeleton loads (`_BeginLoad` / `_EndLoad`: the game's
  loading screen waits), and rebuilds the mesh only when the skeleton's `_PoseVersion` changed.
- Buffers: the builder's own `Float32Array` / `Uint32Array` ARE the vertex / index buffer storage (`data:` at creation; the
  buffers are re-created when the builder grows them), uploaded with `unlock(0, usedBytes)`; the index buffer only when the
  topology changed (`IndexVersion`). Batches (atlas page × blend mode) are `pc.Mesh` objects sharing those buffers with their own
  `primitive[0]` range, one mesh instance each; the proxy keeps its own `incRefCount` on them and frees surplus meshes only AFTER
  replacing `render.meshInstances` (a mesh destroyed by PlayCanvas with its last instance would destroy the SHARED buffers), and
  detaches the buffers before `destroy()`.
- Order: batch `i` returns `depth − i·1e-4` from `calculateSortDistance` (draw order inside the skeleton), depth = the instance AABB
  centre along the view, minus `TranslucencySortPriority × 1000`.
- Materials (`FSpineMaterials`, per backend, ref counted): StandardMaterial with chunk edits — `ud_SpDark` (ATTR12) → varying,
  `emissivePS` (Unlit) / `diffusePS` (Lit) = spine's two-colour tint on the premultiplied texel (straight pages premultiplied by
  `ud_SpStraight`), `opacityPS` = texel alpha × vertex alpha, `outputAlphaPS` writes alpha only (PlayCanvas' PREMULTIPLIED blend
  type would multiply rgb again); blend states per Spine blend mode (Normal One/1−SrcA, Additive One/One, Multiply DstColor/1−SrcA,
  Screen One/1−SrcColor), no depth write, two-sided. Custom material slots: a copy of the material cache's material with the page on
  the `TextureParameterName` sampler (graph) or the emissive / diffuse + opacity maps (phase-1), vertex colour on. Vertex colours
  are linear and premultiplied (sRGB → linear in the builder). Unlit output is exposed / tonemapped like Paper2D sprites.
- Perf (headless Chrome, GTX 1650, editor world, 100 spineboys at different animations): `Backend.Render` 7.7 ms CPU median,
  5.3 ms of it scene prepare (= 100 skeleton updates + mesh builds + uploads), ~1 draw per skeleton (+1 while an additive slot
  shows); 50 skeletons 4.9 / 2.8 ms.

## Gotchas
- Never call `app.start()` (it starts PlayCanvas' own RAF loop); the backend drives `app.update` + `app.render` itself, and reads draw counters directly.
- A mesh whose vertex streams change after its MeshInstance exists must be re-assigned (`mi.mesh = mesh`), or PC warns and skips streams.
- `readPixels` cannot read a multisampled render target (capture uses samples = 1).
- Eye-adaptation probes must stay on `Texture.read({ frequent: true })`; do not add a synchronous `gl.readPixels` fallback. A delayed probe
  intentionally keeps the previous exposure and remains the view's single pending read.
- `export *` silently drops names exported twice — keep backend export names unique.
- The skybox layer has no transparent sub-layer; transparent sky things need their own layer.
- WorldGridMaterial is UV-mapped (not world-aligned): on scaled planes the cells scale too — use a material instance with `UVTiling`.
- Device-wide chunk overrides (`fogPS`, `normalCoreVS`, `skinVS`) are installed at backend creation, before any shader exists, and check that
  PlayCanvas' stock text still has their hook (warning otherwise): re-run the render e2e checks after a PlayCanvas upgrade.
- Assigning `render.meshInstances` resets the custom AABBs of those mesh instances — set them afterwards.
- A per-instance vertex buffer created without data has no GPU storage: upload it once before drawing (WebGL INVALID_OPERATION, nothing drawn).
- The editor grid (PlayCanvas `Grid`) sizes its lines by drawing-buffer px per CSS px. Its own measurement (canvas bounding rect on
  `resizecanvas`) is wrong for the level viewports' shared off-screen canvas (1 px CSS at creation, resized by PIE's game client without a
  style change): a ratio in the hundreds paints the whole ground in the axis colours (flat green + red speckles). The backend removes that
  listener and sets the ratio from `Resize` (`SyncGridPixelRatio`) — hosts must size the canvas through `Backend.Resize`.

## Verified (2026-11)
Node: `tests/coords.test.ts`, `sky.test.ts`, `gltf.test.ts`, `core/tests/assets.test.ts`, `components.test.ts`. Headless Chrome on the demo
(`node scripts/e2e/editor.mjs "http://localhost:5281/?scene=axes" out "wait|2500;shot|a"`): axis orientation, shadows, sky + sun position,
lights, materials / instances / dynamic instances, unlit / wireframe / game view, picking + marquee + deprojection, selection outline,
move / hide / destroy / second world, Capture, each post effect toggled (numeric canvas metrics). Perf (SwiftShader, 2000 cubes, sun with
3 cascades): `Prepare` 0.001 ms idle, 0.1–0.2 ms with 200 actors moving; whole `Render` 20–40 ms CPU (PlayCanvas cull / submit +
software GL), 6520 draws (2000 forward + shadows) — no batching / instancing yet.
Item 11 (instancing, fog, lights, exposure): Node `core/tests/instancing.test.ts`, `lighting.test.ts`, `postprocess.test.ts`; demo pixel
checks `scripts/e2e/render/demo-instancing.js` (instanced == individual, max diff 0), `demo-ism.js`, `demo-crowd.js`, `demo-fog.js`,
`demo-lights.js`, `demo-exposure.js` (testing.md "Render").
