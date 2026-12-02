# Level viewport (`packages/editor/src/viewport`)

UE5's level viewport: a PlayCanvas canvas with UE's in-viewport toolbar, editor camera navigation, click / marquee
selection, the transform gizmo, editor overlays (billboards, collision shapes, frustums, bounds, debug text, axis widget),
a drop target for Place Actors / Content Browser drags, and the hand-over to the game client while a PIE session is
possessed. It talks to the editor only through `FViewportBridge` (`src/contracts.ts`).

## Files
| File | Role |
|---|---|
| `index.ts` | public API: `LevelViewport`, `GetActiveLevelViewport(): FLevelViewportApi`, `FLevelViewport`, settings stores |
| `LevelViewport.tsx` | React component: container + render canvas + overlay canvas + toolbar; creates one `FLevelViewport` per mount |
| `LevelViewportLayout.tsx` | the viewport tab: UE's pane layouts (split tree of `ViewportLayout.ts`, draggable splitters, active pane border, maximize inside the layout); `FViewportLayoutHost` given to each pane |
| `ViewportLayout.ts` | pure layout model: `ELevelViewportLayout` (UE's `OnePane`, `TwoPanesHoriz/Vert`, `ThreePanesLeft/Right/Top/Bottom`, `FourPanes2x2`, `FourPanesLeft/Right/Top/Bottom`), pane ids `LevelViewport1..4`, `SetLayout`, `ToggleMaximized`, `DragSplitter`, `ResolveActivePane`, `Serialize/RestoreLayoutState` |
| `SharedViewportRenderer.ts` | the ONE `FPlayCanvasBackend` of all level viewport panes (off-screen canvas; each pane sizes it, renders and copies the frame into its own 2D canvas); world scenes shared and ref-counted per pane; `WorldVersion` makes non-realtime panes redraw after another pane applied scene changes |
| `LevelViewportClient.ts` | `FLevelViewport`: backend, RAF loop, input (camera / selection / gizmo / marquee), PIE hand-over, traces |
| `ViewportToolbar.tsx` | the in-viewport toolbar (options, view type, view mode, show flags, tools, space, snapping, camera speed, maximize) |
| `EditorCamera.ts` | `FEditorViewportCamera` (perspective location + pitch / yaw, ortho focus + width, `ORTHO_ROTATIONS`) |
| `Gizmo.ts` | `FTransformGizmo`: layout / draw / hit test / drag math of translate, rotate, scale (2D overlay, constant 104 px) |
| `Overlay.ts` | `FViewportOverlay`: billboards (lucide icons rendered to images), shape wireframes, frustums, bounds, debug strings, ortho grid, axis widget |
| `ComponentVisualizers.ts` | `RegisterComponentVisualizer(Class, (Draw, Comp, bSelected) => …, { bDrawWhenNotSelected })` (UE's FComponentVisualizer: Line / Arc / WireSphere / Text in world space, drawn by the overlay for selected actors) and `RegisterBillboardIcon(Class, Icon)` |
| `DefaultVisualizers.ts` | UE's default editor drawings of engine components: spring arm line, child actor placeholder, Niagara / child actor billboard icons (imported by `index.ts`) |
| `ViewportMath.ts` | allocation-free `FViewProjector` (project / deproject / world-per-pixel), ray-box, ray-plane, line-ray helpers |
| `ViewportSettings.ts` | `ViewportSettings` (global store, persisted) + `GetViewportState(Id)` (per-viewport store, persisted) |

Dev / e2e page: `packages/editor/viewport.html` → `src/dev/viewport-dev.tsx` (hand-built level + a recording test bridge on
`window.__vp`). Suite: `scripts/e2e/viewport/run.ps1` (32 checks; see the README there).

## API
```ts
<LevelViewport Bridge={FViewportBridge} Id?="LevelViewport0" />     // the bridge object must stay the same for the mount's life
GetActiveLevelViewport(): FLevelViewportApi | null                    // the active pane (last pointer-down / drop / maximize; else the first shown)
<LevelViewportLayout Bridge={FViewportBridge} />                       // the viewport tab with UE pane layouts (see "Layouts" below)
interface FLevelViewportApi { FocusActors(Actors, bInstant?); GetViewLocation(); GetViewRotation(); SetView(Location, Rotation);
  GetPlacementLocation(); GetBackend(); Invalidate(); PilotActor(Actor | null); GetPilotedActor(); }
// FLevelViewport (the instance behind it) adds: Camera, State, Gizmo, Overlay, View, World, SetViewType(t), PatchState(p),
// TakeScreenshot(scale), SnapSelectionToFloor(), SetBookmark(n), JumpToBookmark(n), RefreshGizmo(), TraceScreen(x, y, exclude),
// LayoutHost, Activate(), IsActive(), PilotState (store); GetAllLevelViewports(), ActiveLevelViewportId (store)
ViewportSettings: FStore<{ Tool: 'Select'|'Translate'|'Rotate'|'Scale', CoordSystem: 'World'|'Local', bGridSnap, GridSize,
  bRotationSnap, RotationSnap, bScaleSnap, ScaleSnap, bSurfaceSnap, bSurfaceSnapRotateToNormal, CameraSpeed (1..8), CameraSpeedScalar }>
SetViewportSettings(patch); GetCameraSpeedCmPerSec(); GRID_SNAP_VALUES / ROTATION_SNAP_VALUES / SCALE_SNAP_VALUES / CAMERA_SPEEDS
GetViewportState(Id): FStore<{ ViewType, ViewMode, ShowFlags{Grid,Fog,Atmosphere,PostProcessing,Shadows,Billboards,Collision,Bounds,DebugShapes},
  bGameView, bRealtime, bShowFPS, bShowStats, bMaximized, bImmersive, Location, Pitch, Yaw, FOV, OrthoFocus, OrthoWidth, Bookmarks }>
```
localStorage keys: `undot.viewport.settings`, `undot.viewport.<Id>` (camera saved at the end of each gesture).

## Bridge calls (when)
| Call | When |
|---|---|
| `GetWorld()`, `GetPlayState()`, `IsPossessed()`, `SelectionVersion` | every frame (world switch → scene create / destroy; version change → `SetSelection` outline) |
| `GetSelectedActors()`, `GetSelectedComponent()` | selection change, gizmo pivot, F, orbit pivot, End |
| `SelectActors(actors, mode)` / `SelectNone()` | click (Replace / Ctrl Toggle / Shift Add), empty click, marquee (Replace / Add / Remove), right-click on an unselected actor |
| `BeginTransaction(desc)` | gizmo drag start ('Move Actors' / 'Rotate Actors' / 'Scale Actors'), End key ('Snap Actors to Floor') |
| `EndTransaction()` / `CancelTransaction()` | drag end with / without a change; Esc during a drag (after restoring the transforms) |
| `DuplicateActors(actors)` | Alt held when a gizmo drag starts (inside the transaction; the copies are dragged) |
| `NotifyActorsMoved(actors, bFinished)` | every drag update (false), drag end / cancel / End key (true) |
| `CanDrop(payload)` / `Drop(payload, location, normal)` | ui-kit drag over / drop on the viewport |
| `OpenContextMenu(clientX, clientY, actor)` | RMB click without drag (perspective fly or ortho) |
| `CreateGameViewportClient(canvas, element)` | PIE + possessed: once per play world; its `Tick(dt)` replaces the viewport's own render. Create it with `bTickWorld: false`, the viewport's backend (`GetActiveLevelViewport().GetBackend()`), and `bManageBackendSize: false` (the viewport resizes the backend) |
| `RequestEndPlay()` / `TogglePossess()` | Esc / F8 while playing (handled on `window` in the capture phase and stopped: the game client never sees them) |

World scenes: the viewport creates the backend scene of each world it shows. On a world switch it destroys the previous world's
scene unless the previous one is an Editor world and the new one a play world (the editor world's scene survives PIE).

## Input map (UE)
| Input | Perspective | Ortho |
|---|---|---|
| LMB click / Ctrl / Shift | select / toggle / add (billboards first, then the renderer's pick pass) | same |
| LMB double-click | focus the actor | — |
| LMB drag (empty) | yaw + move along the ground | marquee (Ctrl/Shift add, Alt remove) |
| Ctrl+Alt+LMB drag | marquee (Shift add) | — |
| RMB drag / hold | fly: mouse look, WASD / arrows, Q/E down/up, Z/C widen/narrow FOV while held, wheel = camera speed | pan |
| RMB click | context menu | context menu |
| MMB or LMB+RMB drag | pan | pan / zoom (LMB+RMB) |
| Alt+LMB / Alt+RMB / Alt+MMB | orbit (pivot: selection bounds centre, else the surface under the cursor) / dolly / track | — |
| Wheel | move forward / back (step ∝ camera speed) | zoom towards the cursor |
| Gizmo handle drag (+Alt = duplicate) | move / rotate / scale with snapping | same |
Keys (pointer over the viewport or it has focus, no text box / popup): Q W E R tools, Space cycles W→E→R, F focus, G game view,
F11 immersive, End snap to floor, Ctrl+` world / local, Alt+G / H / J / K perspective / front / top / left, Alt+2 / 3 / 4
wireframe / unlit / lit, Ctrl+1..9 set bookmark, 1..9 jump, Esc cancel drag / end play, F8 eject / possess, Shift+F1 release
the mouse during PIE (click recaptures). Handled keys are `stopPropagation`ed (capture phase on `window`).

## Conventions and approximations
- Ortho views follow UE 5.6+: Top looks down −Z with +X up / +Y right; Bottom: +X down; Front looks along −X (+Y left); Back along
  +X (+Y right); Left looks along +Y (+X left); Right along −Y (+X right). The ortho camera sits `max(20000, 2·OrthoWidth)` cm in
  front of the focus point (content farther in front is clipped) so the renderer's grid stays readable; side views get a 2D overlay
  grid (drawn over the image at low alpha) because the renderer's grid lies on Z = 0. Ortho views draw without shadows
  (PlayCanvas' cascaded shadows need a perspective camera).
- Overlays are 2D and not depth tested (billboards, shape wireframes, gizmo always on top — the gizmo is on top in UE too).
- Billboards: one per actor — lights (sun / bulb / spot / rect / sky light), sky atmosphere, fog, audio, `UBillboardComponent`
  (its `SpriteIconName`), player start (flag), target point, post-process volume, trigger (zap), level sequence (clapperboard), Niagara
  (flame), child actor (box), actors without geometry (circle-dot). Constant 26 px. Cameras have no billboard: the renderer draws UE's
  camera body (`FCameraSceneProxy`, pickable) and the overlay its frustum when selected.
- UE's default component drawings (editor views only, never game views / G): arrows (renderer, solid, `ArrowColor` / `ArrowSize` /
  `ArrowLength`, `bIsScreenSizeScaled` — the sun's arrow is), camera bodies (renderer), shapes in `ShapeColor` (overlay, Show ▸ Collision),
  frustums of selected cameras, the spring arm's red line + socket cross and a placeholder box for child actor components without a child
  (`DefaultVisualizers.ts`, `bDrawWhenNotSelected`, hidden with Show ▸ Billboards). Show ▸ Billboards also hides arrows / camera bodies
  (`ShowFlags.EditorComponents`). The Blueprint editor viewport draws the same through `PreviewViewport bEditorVisuals` (an
  `FViewportOverlay` on its gizmo canvas with component selection, `SetComponentSelection`; its Show menu = `PreviewShowFlags`).
- End (snap to floor) and surface snapping: physics line trace in worlds with a physics scene (play worlds); in editor worlds a ray
  against the world AABBs of the other actors' colliding components (bounds-based: a sphere / ramp is treated as its box).
- Drop / placement location: renderer pick + the picked component's world bounds (exact for boxes and planes), else the Z = 0
  plane, else 500 cm ahead. The drop first syncs the viewport size with its container (`SyncViewToContainer`: a dock tab
  that just opened has resized it before the ResizeObserver callback; `RefreshGizmo` does the same).
- Scale gizmo: always local axes, adds to `RelativeScale3D` per target (no pivot scaling of positions for multi-selection).
- Rotate gizmo: full rings with the far half faded; the hit test ignores far halves and prefers rings facing the camera; drag =
  tangent movement on screen (angle = pixels along the tangent / ring radius). Multi-selection rotates positions around the pivot.
- Grid snap (world space) puts the pivot's coordinates on the grid for the dragged axes; in local space it snaps the distance along
  each dragged local axis.
- The FPS / stats readout uses the viewport's own frame timing and `Backend.GetStats()`.

## Component visualizer editing (UE's FComponentVisualizer input)
`RegisterComponentVisualizerEditing(Class, { HitTest, HandleClick, GetWidgetLocation, HandleInputDelta, HandleKey?,
GetContextMenuEntries?, EndEditing })` (viewport/ComponentVisualizers.ts) adds editable handles to a visualizer (spline points:
viewport/SplineVisualizer.ts). Order on LMB down: mode tool → gizmo handle → visualizer handles of the SELECTED actors'
components (`HitTest` with a world → pixel projection) → normal selection. A hit makes that component the active one
(`GComponentVisManager`, one at a time) and calls `HandleClick`; while `GetWidgetLocation` returns true the gizmo sits there and
its drags call `HandleInputDelta` with INCREMENTAL world deltas (translate with grid snap / rotate quaternion / scale) inside one
transaction ("Move Spline Points"; Esc cancels = snapshot restore); Alt-drag passes `bDuplicate` on the first move. Keys go to
`HandleKey` before the editor commands (Delete removes spline points, not the actor). Right click on a handle selects it, then
the actor context menu starts with `GetContextMenuEntries` (commands/ActorMenus.ts). A click on nothing / deselecting the actor
calls `EndEditing`. Edits outside a drag go through `Host.Transact(Description, Fn)` (one undo entry + level dirty). The
gizmo can cover handles near the actor pivot (it wins hit tests, like UE). e2e: `scripts/e2e/spline/spline-edit.mjs`.

## Gotchas
- Gizmo hit tests use the layout of the last drawn frame; pointer-down calls `RefreshGizmo()` first (selection may have changed
  since — at ~6 FPS under SwiftShader that matters). Tests computing handle positions must call it too.
- `FViewProjector` mirrors `@undot/render-playcanvas` SceneView math (horizontal FOV); keep them in sync.
- The viewport renders continuously while visible (Realtime on). With Realtime off it redraws on input, selection / settings
  changes, content loads (`AddContentLoadedListener`), pending scene work and while playing.

## Layouts, panes and the shared renderer (item 12)
- The level editor's viewport tab is `<LevelViewportLayout Bridge>`: hamburger ▸ **Layouts** switches between UE's configurations
  (One Pane is the default); every pane is a real `FLevelViewport` with its own view type / mode / show flags / camera / realtime /
  game view. New panes start as Perspective, Top, Front, Left. The pane maximize button maximizes inside the layout (other panes stay
  mounted, `display: none`); in One Pane it keeps the old full-window maximize. F11 = immersive (full window).
- **One WebGL context** for every pane: `SharedViewportRenderer` owns the backend; panes `Acquire` / `Release` it (released last →
  disposed after 1.5 s so layout switches / StrictMode remounts reuse it). Picking (`Pick` / `PickRect`) and PIE first size the shared
  canvas to the pane (`PrepareShared`). `FLevelViewport.Canvas` is a 2D canvas showing the copied frame — read its pixels with
  `drawImage(v.Canvas)`. Panes hidden behind a maximized pane don't render.
- **Active pane** (`GetActiveLevelViewport()`): last pointer-down / drop / maximize, persisted in the layout state. Keyboard shortcuts
  go to the pane under the pointer, else the focused one, else the active one. "Selected Viewport" PIE plays in the active pane only
  (other panes show the play world with their editor cameras). `Invalidate()` redraws every pane.
- Linked orthographic panes (Editor Preferences ▸ Link Orthographic Viewport Movement): panning / zooming one ortho pane copies its
  focus + width to the others. Ortho panes draw a grid scale bar (bottom-left).
- **Pilot** (`PilotActor(Actor | null)`, Ctrl+Shift+P, actor context menu ▸ Pilot 'X', the Eject button of the pilot label): the camera
  takes the actor's transform (camera components: their FOV, perspective forced); navigation writes the camera back to the actor
  inside one 'Pilot Actor' transaction per gesture.
- Persistence: `InstallViewportSettingsStorage({ Load, Save })` (ViewportSettings.ts) — the editor installs
  `Saved/Config/EditorPerProjectUserSettings.json` (editor/PerProjectUserSettings.ts) before mounting; dev pages keep localStorage.
  Keys: `undot.viewport.settings`, `undot.viewport.prefs` (`ViewportPreferences`: mouse sensitivity, invert mouse look Y / middle
  mouse pan, orbit around selection, `FlightCameraControlType` WASD_RMBOnly / WASD_Always / WASD_Never, link ortho, grid scale),
  `undot.viewport.layout`, `undot.viewport.<PaneId>`.
- Asset previews: `content/PreviewGizmo.ts` (`FPreviewGizmo`) + `PreviewViewport` prop `Gizmo` + `PreviewTransformToolbar` — the
  Blueprint editor viewport moves / rotates (rotation snap) / scales the selected component and writes its defaults back.
- e2e: `scripts/e2e/viewport-layout/` (`lib.js` → `__VL`; `layout-2x2.js`, `click-actor.js` + `check-select.js`, `gizmo-ortho.js` +
  `check-gizmo.js`, `maximize.js`, `before-reload.js` / `after-reload.js`, `pilot-start.js` / `pilot-check.js`, `pie-check.js`,
  `bp-gizmo-*.js`). Unit: `node scripts/test.mjs viewport-layout`.
