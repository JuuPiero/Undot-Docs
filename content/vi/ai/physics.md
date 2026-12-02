# Undot physics (for maintainers and AI assistants)

Core owns the UE-facing API; two providers implement it — `@undot/physics` with **Rapier 3D** (`@dimforge/rapier3d-compat`,
WASM inlined, the default) and `@undot/physics-builtin`, a small pure-JS provider with **collision detection, queries and simple rigid bodies** (see "Physics
backends" and "Builtin provider" below). Scripts never see either.

```
packages/core/src/Physics/
  CollisionTypes.ts      ECollisionChannel (16), ECollisionResponse, ECollisionEnabled, FCollisionResponseContainer,
                         FCollisionShape, FCollisionQueryParams, FCollisionObjectQueryParams, FHitResult, FOverlapResult, FQueryFilter
  CollisionProfile.ts    UE's presets (BlockAll, OverlapAllDynamic, Pawn, PhysicsActor, Trigger, InvisibleWall...)
  BodySetup.ts           FBodySetup: boxes / spheres / capsules (sphyls) / convex hulls / trimesh in component space (unscaled) + PhysMaterial
  PhysicsInterface.ts    the contract: FPhysicsProvider, FPhysicsSceneInterface, FBodyAdapter, FPhysicsModule (provider registry)
  PhysicalMaterial.ts    UPhysicalMaterial (asset class PhysicalMaterial): Friction 0.7, Restitution 0.3, Density 1 g/cm³, RaiseMassToPower 0.75, combine modes, SurfaceType
  PhysicsConstraint.ts   UPhysicsConstraintComponent / APhysicsConstraintActor, FConstraintInstance + profile structs, presets
  RadialForce.ts         URadialForceComponent / ARadialForceActor
  ShapeComponents.ts     UShapeComponent → UBoxComponent / USphereComponent / UCapsuleComponent
  PhysicsVolumes.ts      ATriggerBase → ATriggerBox / ATriggerSphere / ATriggerCapsule (root 'CollisionComp', profile Trigger);
                         AVolume (root 'BrushComponent', a box 200³ — UE volumes are brushes) → ABlockingVolume (InvisibleWall), ATriggerVolume (Trigger)
packages/core/src/Engine/PrimitiveComponent.ts   collision settings, simulate / mass / damping, forces (→ _Body), overlap bookkeeping,
                         MoveComponent(bSweep) with UE's ResolvePenetration, hit dispatch
packages/core/src/Engine/World.ts                 LineTrace* / Sweep* / Overlap* (UE signatures) → PhysicsScene
packages/physics/src/
  Convert.ts             the ONLY UE ↔ Rapier conversion (see below) + tiny allocation-free quaternion helpers
  RapierPhysicsScene.ts  FRapierPhysicsScene (bodies, colliders, step, events, queries)
  RapierBodyAdapter.ts   FRapierBodyAdapter = UPrimitiveComponent._Body (forces, velocities, mass)
  RapierConstraints.ts   FRapierConstraintManager: generic joints, limits / soft limits / drives, breaks
  JointReaction.ts       SolveEdgeValues: joint reaction forces from body motion (least-norm over the joint graph)
  index.ts               FRapierPhysicsProvider; importing the package registers it
packages/physics/tests/physics.test.ts            real Rapier in Node (`node scripts/test.mjs physics`)
packages/physics/tests/physics-extras.test.ts     constraints, combine modes, CCD, radial force, sweep overlaps, surface types
packages/core/tests/character-physics.test.ts     pushing, moving / rotating platforms, perching
packages/core/src/Physics/PhysicsBackends.ts       backend catalog (no imports; read by the build) — see "Physics backends"
packages/physics-builtin/                          the Builtin provider + tests/shared/QuerySuite.ts (run on both providers)
```

## Lifecycle
`await FPhysicsModule.EnsureReady()` (loads the WASM) → `World.StartPlay()` creates the scene (`UWorld._CreatePhysicsScene`) and
every registered primitive calls `AddComponent`. `World.Tick` calls `PhysicsScene.Step(dt)` between TG_PrePhysics and
TG_DuringPhysics. `World.EndPlay()` removes every component (overlaps cleared silently because `bBegunPlay` is already false)
and `Dispose()`s the scene (Rapier world + event queue freed). Editor worlds that are not playing have no physics scene.

## Units and axes (Convert.ts)
Rapier runs in **UE axes in metres**: positions × 0.01, quaternion numbers unchanged, gravity (0, 0, GravityZ × 0.01).
Velocities cm/s ↔ m/s, forces / impulses × 0.01, torques × 1e-4, angular velocities deg/s (API) ↔ rad/s.
Rapier capsules / cylinders are along +Y: shapes get `Y_TO_Z` (+90° about X) appended to their rotation.

## Bodies
One `FBodyRecord` per registered UPrimitiveComponent whose collision is enabled and whose `GetBodySetup()` has geometry.
- **Dynamic** when `bSimulatePhysics` and physics collision is enabled and Mobility is Movable (otherwise a warning and no
  simulation, like UE). Mass = `MassInKgOverride` when `bOverrideMass`, else UE's `(Volume_cm³ × Density × 0.001)^RaiseMassToPower`
  distributed over the solid colliders by volume. Damping, gravity flag, rotation locks from the component.
- **Welded** when not simulating but attached (directly or not) below a simulating primitive of the same actor: its colliders
  are added to that body with the relative transform (mass included). Toggling simulation re-welds / un-welds.
- **Kinematic** (position based) when Movable, else **Fixed**.
- Shapes carry the component's world scale: boxes per axis, spheres × min(|scale|), capsules radius × min(|X|,|Y|) and
  half height × |Z| (UE's rules), convex hull / trimesh points per axis. A scale change rebuilds the shapes.
- `CTF_UseComplexAsSimple` + `TriMeshVertices/Indices` → a trimesh collider (never for simulated bodies).

### Moving things
- Game code moves a component (`SetActorLocation`...): the kernel calls `MarkTransformDirty` once (flag
  `_bPhysicsTransformDirty`, cleared by the scene). Kinematic: the body is placed at the target immediately (queries see it)
  and the next step drives it from the previous pose with `setNextKinematic*` (interpolated over sub-steps) so it pushes
  dynamic bodies with a real velocity; `ETeleportType::TeleportPhysics` places it without velocity. Dynamic: teleported
  (velocity kept). Fixed: placed.
- Simulated bodies write back after each step through `_SetWorldTransformFromPhysics` (no echo to physics) and update
  `ComponentVelocity`; sleeping bodies are skipped.
- Fixed step 1/60 s with an accumulator, at most 4 sub-steps per frame (extra time dropped) — the defaults of the
  Framerate settings below. Forces from `AddForce` last for the frame (reset after the step), like UE.

### Framerate settings (Project Settings ▸ Physics ▸ Framerate, core `Physics/PhysicsFrameSettings.ts`)
UE's `UPhysicsSettings` names in `DefaultEngine.ini [/Script/Engine.PhysicsSettings]`:
- `MaxPhysicsDeltaTime` (s, default **0 = no clamp**): the frame time added to the accumulator is clamped to it. UE's default
  is 1/30 (0.033333): below 30 fps physics runs in slow motion instead of paying more sub-steps. Undot keeps 0 so existing
  games are unchanged (the effective limit is then MaxSubsteps × MaxSubstepDeltaTime = 1/15 s: slow motion below 15 fps).
- `MaxSubstepDeltaTime` (s, default 1/60 = UE's default): the fixed sub-step (Rapier `timestep`, `OnPhysicsSubstep`'s
  argument, joint reaction / physical animation dt). `MaxSubsteps` (default 4; UE's is 6): cap per frame, time beyond is dropped.
- Undot always sub-steps at a fixed size with an accumulator (UE's `bSubstepping` is implicitly on and not exposed; UE's
  non-substepped single variable step does not exist here). `ConsumePhysicsSubsteps(Clock, Dt, Settings)` is the whole
  stepping math (pure; `physics-framerate.test.ts` checks it bit for bit against the old code with the defaults).
- `GetPhysicsFrameSettings()` = console variables `p.MaxPhysicsDeltaTime` / `p.MaxSubstepDeltaTime` / `p.MaxSubsteps` when
  ≥ 0 (default −1 = the project setting; registered in FrameworkHooks), else the ini, else the defaults; cached by
  `GConfig.GetVersion()` + a cvar counter, so the Rapier scene reads it every Step (edits in Project Settings apply live,
  also during PIE). Packaged games read the same ini (web + Playable). The Builtin provider steps with the same settings and math.
- Stats on `FRapierPhysicsScene`: `LastSubstepCount`, `SimulatedSeconds`, `SubstepSeconds` (the e2e uses them).
- Tradeoff (Vehicle template, emulated phone CPU ×4, real GPU, 10 ragdolls falling, medians of 8 / 7 alternating runs):
  27 → 30 fps, World.Tick 27.7 → 24.0 ms (p95 43 → 31 ms), physics at 0.90 of real time; idle / driving (~58 fps) unchanged.
  The clamp only acts below 1 / MaxPhysicsDeltaTime fps and slows ragdolls / vehicles while characters, timers, animation and
  the camera keep real time. The template keeps 0 (numbers in plugins/ChaosVehicles/README.md).
- State changes (`MarkPhysicsStateDirty`: profile, responses, simulate, mass, damping, material, shape size...) are queued and
  coalesced; `Flush()` applies them at the start of every step and every query, so everything is synchronous from the
  API's point of view (`SetSimulatePhysics(true); AddImpulse(...)` works in the same frame).

## Collision filtering (UE rule → Rapier groups)
UE: two primitives interact with `min(A.Response[B.ObjectType], B.Response[A.ObjectType])`.
- **Solid colliders** (contacts + queries): memberships = bit(ObjectType), filter = the channels it **Blocks** (Rapier pairs
  them only when both sides block) — or 0 / 0 when physics collision is disabled (QueryOnly: queries only).
- **Sensor shadows** (overlap events), when `bGenerateOverlapEvents`, query collision is enabled and some response is ≥ Overlap:
  same shapes, memberships = bit(ObjectType), filter = channels with response ≥ Overlap, `ActiveCollisionTypes.ALL`.
  An overlap begins only when the exact UE pair response is **Overlap** (both Block = blocking, not an overlap), both components
  generate overlap events, and they belong to different actors (self-overlaps are not reported).
- Queries filter in JS (`ResponseTo`): by channel → the component's response to the channel (Block = blocking hit, Overlap =
  touch, Multi only); by object types → membership in the mask, always blocking; by profile / component sweep → min rule;
  `IgnoredActors`, `IgnoredComponents`, `bIgnoreTouches`, `bFindInitialOverlaps`.

## Events (never dispatched while Rapier steps)
- Overlaps: Rapier sensor intersection events, **confirmed against the current geometry** (Rapier's narrow phase works on the
  poses of the start of the step, i.e. it lags a kinematic move by one step). In addition, every record with sensors that
  moved / spawned this frame (and awake simulated ones) is re-evaluated right after the step with a direct shape query —
  so a `SetActorLocation` overlap begins / ends in the same frame (UE does it synchronously inside the move; Undot at the
  end of that frame's physics step). `UPrimitiveComponent.UpdateOverlaps()` re-evaluates immediately; `MoveComponent` with a
  sweep calls it. Begin / end go through `_BeginComponentOverlap` / `_EndComponentOverlap` (both sides; actor-level
  `NotifyActorBeginOverlap` / `OnActorBeginOverlap` fire on the first / last component pair). Overlaps begun by a sweep move carry
  `bFromSweep` + SweepResult (see "Overlaps from sweeps").
- Hits: contact-start events of solid pairs where a side has `bNotifyRigidBodyCollision` → `OnComponentHit` + `NotifyHit` on
  that side. ImpactNormal points from the other body towards the receiver; ImpactPoint = first solver contact; NormalImpulse =
  sum of the contact impulses of the first manifold of that step × normal (approximate: one step, first manifold). Not fired
  again while the contact persists (UE fires every frame while touching — not replicated). A "started" event whose manifold
  has no point yet (speculative contacts begin up to the prediction distance early) is retried after the next steps
  (`PendingHits`, ≤ 30) until a point exists; when the solver impulse reads 0 (kinematic obstacle, bounce already solved)
  it is estimated as m · |Δv·n| of a simulated side from its velocity at the start of the frame (`FBodyRecord.PreVel`, kept
  for dynamic bodies with hit events only). Hits carry `BoneName` / `MyBoneName` for skeletal bodies.
- Sweep moves (`MoveComponent(…, bSweep)` / `SetActorLocation(…, true)`): `_DispatchBlockingHit` fires on both sides (the other
  side gets the inverted hit).
- Destroying / unregistering a component during play ends its overlaps with notifications.

## Queries
Rapier's acceleration structure is only refreshed by a step. Colliders created or moved since the last step are in the
**Stale** set: queries exclude them from Rapier's accelerated query (predicate) and test them one by one at their current
pose (`Collider.castRayAndGetNormal` / `Shape.castShape` / `intersectsShape`), so queries are exact at any time — before the
first step, right after a teleport or a spawn. After a step the set is empty (Rapier refits moved bodies during the step).
- `LineTrace`: single = closest blocking (`castRayAndGetNormal`), multi = `intersectionsWithRay` sorted, touches up to and
  including the first block. A ray starting inside a shape hits it with `bStartPenetrating` at Time 0 (unless
  `bFindInitialOverlaps` is false).
- `Sweep`: `castShape` (multi: repeated casts excluding found touches). Location = shape origin at impact, ImpactPoint /
  ImpactNormal on the hit surface, **Normal = from the contact towards the swept shape's centre** (UE). Initial penetration:
  checked with the exact contact (`contactShape`) when the hit is within 0.5 cm of the start → `bStartPenetrating`, Time 0,
  `PenetrationDepth`, Normal = ImpactNormal = depenetration direction.
- `Overlap`: `intersectionsWithShape`; one result per component; returns true when anything was found (UE's
  OverlapMultiByChannel returns "any blocking" — use `World.OverlapBlockingTestByChannel` for that).
- `ComponentSweep` (used by `MoveComponent`): every solid shape of the component cast with its offset, own actor (+
  `MoveIgnoreActors`, + the component's own body / welds) ignored, blocking responses only (min rule against the component's
  object type / responses). Hits within 0.5 cm of the start are checked with the exact contact (UE's `ShouldIgnoreHitResult`):
  a touched surface is ignored when moving along / away from it (move dir · normal ≥ −1e-4), a real penetration (> 0.05 mm)
  only when clearly moving out (> 0.01); otherwise Normal / ImpactNormal are the exact contact normal (so a slide computed
  from it is exactly tangent). The result is pulled back by `SWEEP_SKIN` = 0.1 cm.
- `MoveComponent` resolves a start penetration like UE: push out along Normal × (PenetrationDepth + 0.125 cm), retry once.

## Measured (Node, this machine)
500 static boxes + 100 dynamic bodies: ~2–4 ms per world tick (physics step included). Line trace ≈ 15–30 µs.
Capsule `MoveComponent(…, bSweep)` + `UpdateOverlaps` ≈ 30–60 µs.

## Notes for UCharacterMovementComponent (next phase)
- Move the capsule with `UpdatedComponent.MoveComponent(Delta, Rot, true, Hit)`; slide with
  `Delta' = Remaining − Hit.Normal × (Remaining · Hit.Normal)` (Remaining = Delta × (1 − Hit.Time)); it does not get stuck
  (tested with 40 frames of diagonal sliding along a wall). The skin keeps the capsule 0.1 cm off surfaces.
- For a capsule sweep, `Hit.Normal` points from the contact point to the capsule axis (use it for walkable-floor tests:
  `Hit.ImpactNormal.Z` for the surface slope, `Hit.Normal.Z` for the contact on the hemisphere), `Hit.ImpactPoint` is on the surface.
- Start-penetrating moves are resolved inside `MoveComponent`; a sweep reporting `bStartPenetrating` means the depenetration
  failed (still stuck after one retry).
- Floor checks: `World.SweepSingleByChannel(Hit, Loc, Loc − (0,0,Dist), Quat, ECC_Pawn (or the capsule's object type), FCollisionShape.MakeCapsule(R, HH), Params)` with `Params.AddIgnoredActor(Owner)`; or a
  line trace for step-up probing. Each costs ~20–40 µs. Gravity: `World.GetGravityZ()` (−980 cm/s² by default).
- Kinematic pawns do not get pushed by simulated bodies (Rapier kinematic bodies are infinitely massive); the character
  pushes them with UE's impulses / forces (see "Characters and physics").

## Physics backends (Project Settings ▸ Physics ▸ Physics Backend)
- Catalog: `core/src/Physics/PhysicsBackends.ts` (**no imports**: the build reads it from Node) — `PHYSICS_BACKENDS`
  (`Id` = provider Name = ini value, `Supports` features, `ApproxSize` / `ApproxBytes`, `Module`), features `Queries` /
  `Simulation` / `Constraints` / `Ragdolls` / `Vehicles` / `Destruction` (Builtin supports Queries + Simulation),
  `PHYSICS_FEATURE_PATTERNS` (text patterns over shipped level / asset JSON, Config, Source: Simulation = `"bSimulatePhysics":
  true`, `bSimulatePhysics = true`, `SetSimulatePhysics`; Constraints = `PhysicsConstraintComponent / Actor`; Ragdolls =
  `SetAllBodies(Below)SimulatePhysics`, `BreakConstraint`, `(U)PhysicalAnimationComponent`, `ApplyPhysicalAnimation*`,
  `GetMesh().SetSimulatePhysics`; Vehicles / Destruction come from the ChaosVehicles / GeometryCollection `.uplugin`
  `"PhysicsFeaturePatterns"`), `MissingPhysicsFeatures`, `NormalizePhysicsBackend` (unknown / empty → `Rapier`). A plugin
  feature key must be an `EPhysicsFeature` the catalog knows (unknown keys count as missing on every backend).
- Setting: DefaultEngine.ini `[/Script/Engine.PhysicsSettings] PhysicsBackend=Rapier|Builtin` (`PHYSICS_BACKEND_KEY`), absent =
  Rapier (projects made before backends behave the same). Templates: **Blank = Builtin** (nothing simulates); ThirdPerson /
  FirstPerson / TopDown keep Rapier (hinge door / pendulum constraints, hit-reaction dummies with Physical Animation); their
  crates / balls alone would simulate on Builtin too.
- Runtime: `FPhysicsModule.Providers` holds every imported provider; `RegisterProvider(P, bMakeDefault = true)` — Rapier
  registers as default, Builtin with `false` (never replaces another). `GetActiveProvider()` = `ForcedProviderName` (tests,
  tools) ?? the GConfig setting (if that provider is loaded) ?? the default; `UWorld._CreatePhysicsScene` and `EnsureReady` use
  it. The editor imports both (EditorEngine.ts, `virtual:undot/physics` in dev, hosted config), so **PIE runs on the project's
  backend** — what you test is what ships.
- Builds (`runtime/vite/buildPlan.ts`): `plan.physicsBackend`, `plan.physicsFeatures` (first place each feature was found);
  `virtual:undot/physics` imports only the selected backend's module (or nothing when physics is stripped by Physics in
  Packaged Game). Report: `Physics: included (Builtin, queries + simple rigid bodies)`, `⚠ Physics backend 'Builtin' lacks:
  Physics Constraints (PhysicsConstraintActor in /Game/Maps/Main, actor Hinge); Ragdolls / Physics Asset bodies (…)` and, on
  Rapier when nothing needs more than queries + simple rigid bodies, `ℹ Physics backend 'Builtin' would do (saves ~4.0 MB)`
  (`plan.infos`, `BuildReport.Infos`, summary lines with ℹ).
  Size category `Builtin physics` (sizeReport.ts).

## Builtin provider (`packages/physics-builtin`, ≈ 73 KB minified / 27.6 KB gzip; 41 / 15 KB before simulation)
```
src/Geometry.ts            FConvex (core shape ⊕ Radius: point = sphere, segment = capsule, box, hull points, triangle) at a world
                           pose; GjkDistance (closest points, Johnson sub-simplex solver), Penetration (boolean GJK tetrahedron →
                           EPA, only when the cores overlap), Contact (= Rapier's contactShape: signed distance, normal out of
                           the obstacle, point on it), Cast (conservative advancement), Intersects, RayConvex (analytic sphere /
                           capsule / box / triangle, CA for hulls). Outputs in module objects GJK / PEN / CT / CAST / RAY.
src/MeshShapes.ts          FBvh (top-down median split, leaves ≤ 4; also the broad phase of Fixed bodies), FTriMesh (complex
                           collision, BVH over triangles), FHeightGrid (landscape: cells by range, rays by 2D DDA, split
                           (x, y)–(x+1, y+1) like FKHeightFieldElem)
src/Simulation.ts          FSimBody (solver state), Collide (contact manifolds), FManifold / FContactPoint, the soft-step solver
                           (PrepareContacts, WarmStart, SolveContacts, ApplyRestitution, Integrate*), AddShapeInertia
src/BuiltinPhysicsScene.ts FPhysicsSceneInterface: records / shapes, Flush, Step (fixed steps: broad + narrow phase, solve,
                           sleep, hits, write-back, overlap re-evaluation), queries
src/BuiltinBodyAdapter.ts  _Body: forces / impulses / velocities on the solver body (UE units), mass, sleep
src/WarmUp.ts              JIT warm-up run by the provider's Init (see "Warm-up" below)
```
- **Same result rules as the Rapier provider** (the code mirrors RapierPhysicsScene.ts function by function: ResponseTo,
  EmitHits, FillHit, FillPenetration, ComponentSweep, UpdateOverlaps / SweptSensorComponents / MakeSweepResult): constants in
  cm (`TOUCH_DISTANCE` 0.5, `CONTACT_PREDICTION` 2, `PENETRATION_TOLERANCE` 0.05, skin 0.1). Rays starting inside → Time 0,
  bStartPenetrating, Normal = −direction. Sweeps: ImpactNormal = Normal = the contact normal (rounded shapes: from the surface to
  the swept shape's core).
- Casts: conservative advancement — at each step the GJK normal n between the cores gives a safe advance d / (−V·n) (the gap
  along a fixed direction shrinks at exactly that rate, so it never tunnels); stops 0.5 µm short, then extrapolates the exact
  time. Grazing moves (V·n ≤ 0) are "no hit", which is what makes characters slide along floors without catching triangle edges.
- Meshes / grids are never the moving side (static complex collision does not sweep); a query shape is transformed into the
  mesh's local space once, triangles are tested there (two-sided).
- Simulation: see "Builtin simulation" below. `AddConstraint` logs once (constraints are Rapier-only), skeletal components
  with a Physics Asset warn from core (no `AddSkeletalComponent`); `FBuiltinPhysicsScene.bLogUnsupported = false` silences the
  provider's warnings (template tests that expect warning-free loads).
- Overlaps: like the Rapier provider's "re-evaluate moved sensors after the step" path (there is no event stream): every body
  with sensors that moved / spawned / changed since the last step gets a direct query after `Step`; `UpdateOverlaps` is
  immediate; sweep moves report bFromSweep + SweepResult and pass-through triggers.
- Measured (Node, 500 static boxes): line trace ≈ 20 µs, capsule MoveComponent(sweep) ≈ 75 µs, world tick 0.003 ms (Rapier:
  19 µs / 80–95 µs / 0.2 ms) — `node scripts/test.mjs queries-` prints both.

## Builtin simulation (`physics-builtin/src/Simulation.ts` + the simulation part of BuiltinPhysicsScene.ts)
- **Records**: `Dynamic` when `bSimulatePhysics`, physics collision enabled and Movable (else Rapier's "not Movable" warning);
  `Welded` for non-simulating primitives of the same actor below a simulating one (`FindWeldRoot`; their shapes ride on the
  root's solver body through `BP` / `BQ` = pose in the root's component frame, recomputed when moved relative to it);
  `Kinematic` (Movable) and `Fixed` otherwise. Simulated bodies and welds use simple collision only (no trimesh / height grid),
  like the Rapier provider. Solver body (`FSimBody`): centre of mass + orientation (component frame), velocities (cm/s, rad/s),
  UE mass `(Volume × Density × 0.001)^RaiseMassToPower` (or MassInKgOverride) split over the shapes by volume, centre of mass,
  inertia from the shapes (box / sphere / capsule formulas, hulls by their bounds, parallel axis), inverse inertia in the
  component frame → world each step with locked axes removed (`bLockX/Y/ZRotation` = world axes).
- **Stepping**: `Step` uses `GetPhysicsFrameSettings()` + `ConsumePhysicsSubsteps` like Rapier (stats `SubstepSeconds`,
  `LastSubstepCount`, `SimulatedSeconds`), `OnPhysicsSubstep` before each fixed step; forces of the frame cleared after
  the frame's steps; components written back once per frame (`_SetWorldTransformFromPhysics`, `ComponentVelocity`), shapes
  re-placed from the solver pose after every fixed step.
- **Contacts** (`StepOnce`): awake bodies' shape AABBs grown by `SPECULATIVE_DISTANCE` (2 cm) + the step's motion → static BVH
  + moving shapes → pairs (`FPair`, key = shape ids; both sides must Block each other's object type, physics collision on
  both, never the same solver body). `Collide`: `Contact` (GJK, EPA only when cores overlap) gives normal + distance; if a
  face is within ~45° of it (boxes, hulls: support polygon by tolerance, triangles, capsule segments) the incident feature is
  clipped against the reference face (Sutherland–Hodgman), points beyond the margin dropped, ≤ 4 kept (deepest + area);
  otherwise one point. Boxes / hulls collide with a **rounded core** (`FBuiltinShape.Sim`: core shrunk by ≤ 1 cm / 20 % that
  becomes the radius) so resting contacts stay on cheap, exact GJK. Meshes / grids: one manifold per triangle near the body
  (triangles transformed to world). Warm starting matches points by their position in A's frame (≤ 2 cm).
- **Solver** (Box2D v3 soft step in 3D, cm units): per fixed step prepare (anchors, effective masses, tangents), then
  `SUBSTEPS` (4) × [integrate velocities (gravity, forces, damping 1/(1+h·c), ≤ 3600°/s) → warm start → solve with soft
  push-out (30 Hz, ζ 10; static / kinematic contacts 60 Hz; ≤ 300 cm/s) → integrate positions → relax], restitution
  (impacts > 100 cm/s), friction box (two tangents, μ · normal impulse). Speculative points (separation > 0) allow approach
  only up to the gap: fast props do not tunnel without CCD (`bUseCCD` is accepted, not needed). Combine modes = the Rapier
  numbering (Average / Min / Multiply / Max, the higher mode of the pair wins); friction / restitution read every step.
- **Kinematic bodies** moved by game code get the velocity of the move over the frame and are interpolated from their last
  pose across the frame's fixed steps; their contacts start where they were at the start of the step (`bMoving`: separation
  moved back by their motion, DP / DQ integrated) — Rapier's kinematic targets, so a character (kinematic capsule) only
  shoves props through Character Movement's push forces, not by walking into the skin gap.
- **Sleep**: union-find islands over touching manifolds; a body is slow below 5 cm/s at its outermost point; an island
  whose members all stayed slow for 0.5 s sleeps (`SleepGroup`, woken together). Wakes: API calls (forces, impulses,
  velocities, WakeRigidBody), game-code moves, an awake body reaching it (joins the step), a moved / created non-simulated
  record within 2 cm (`WakeCheck`), removal of a record it touched. Pairs of sleeping bodies keep their impulses.
- **Hit events**: per shape pair, when it starts touching (a normal impulse > 0 this step) — `OnComponentHit` / `NotifyHit`
  on the sides with Simulation Generates Hit Events (not same-actor pairs), ImpactNormal from the other side, ImpactPoint
  on the other surface, NormalImpulse = the pair's normal impulses of the step (kg·cm/s). Dispatched after the frame's steps.
- Tests: `tests/shared/SimulationSuite.ts` runs on both providers (`simulation-builtin` / `simulation-rapier`; `[sim:…]` lines
  print the numbers side by side): Node, this machine — box rest Z 49.993 (both), μ 0.3 / 0.6 stop distance 424.1 / 211.5 cm
  (v²/2μg 425.2 / 212.6, both), e 0.5 / 0.8 bounce 48.5 / 124.7 cm (Rapier 50.6 / 131.0, ideal 50 / 128), 10-box tower top
  drift 1.3 cm (Rapier 0.1), kinematic pusher 350.0 cm (both), 500 static + 100 dynamic 1.0 ms / frame falling, 0.25 at rest
  (Rapier 1.0 / 0.22).
- **Warm-up** (`WarmUp.ts`): the solver and queries are plain JS, so the first simulated second of a game used to run them
  in V8's interpreter / baseline tiers (~10× slower than warm). The provider's `Init` (awaited by `FPhysicsModule.EnsureReady`
  while the game loads; `IsReady` is false until then) simulates a private 6-body stack (boxes, tilted box, sphere, capsule,
  box on a triangle) for `WARM_UP_STEPS` (40) steps on the real classes plus the character-movement queries (cast, contact,
  intersection, rays), so they are compiled with the game's type feedback before play. `FBuiltinPhysicsScene.WarmUpMs` /
  `BuiltinPhysicsProvider.WarmUpMs` = its cost. Props playable (20 props, ThirdPerson map), physics Step of the first
  simulated second minus the game callbacks it dispatches (medians, this machine, other e2e suites running): desktop 138 →
  67 ms, worst frame 94 → 12 ms (warm-up 44 ms of loading); emulated phone (CPU ×4) 268 → 235 ms, worst frame 99 → 45 ms
  (warm-up ~75 ms). Rapier on the same playable: ~157 ms (worst frame ~98 ms, its first step) desktop, ~530 ms (worst
  ~380 ms) phone. Node bench (scene stepped at 10 fps): first second ~110–135 → ~40 ms, first frame ~50 → ~14 ms.
  The rest of a first frame in that map is game code run from the step (a Blueprint Format Text in a pickup's overlap event:
  `toLocaleString`'s first call initializes ICU, ~20 ms desktop) — the same on Rapier.
- Not supported (Rapier-only, build warning): constraints / joints, Physics Asset bodies (ragdolls, Physical Animation),
  vehicles, destruction; also no gyroscopic term, friction is a box (not a cone), hull inertia from bounds, no internal-edge
  smoothing on meshes (a box sliding across triangle edges can catch slightly).

## Where collider placement is computed (keep these in agreement)
1. `physics/src/RapierPhysicsScene.ts` `BuildShapes` / `BuildHeightField` (+ Y_TO_Z for capsules, heightfield rotation + 1 mm nudge).
2. `physics-builtin/src/BuiltinPhysicsScene.ts` `BuildShapes` / `PlaceShapes` — same rules: element centre × signed scale,
   then the component rotation; boxes half extents × |scale| per axis; spheres × min |scale|; capsules radius × min(|X|, |Y|),
   half height (Length / 2 + Radius) × |Z|; hull / trimesh points × signed scale per axis; height grids spacing × |X|, |Y|,
   heights × |Z|; a scale change rebuilds the shapes.
3. `core/src/Navigation/NavGeometry.ts` (nav mesh input: full transform on tessellated shapes — approximates non-uniformly
   scaled spheres / capsules as ellipsoids).
The query suite `physics-builtin/tests/shared/QuerySuite.ts` checks 1 and 2 against the same closed-form numbers.

## Adding another provider (Jolt, PhysX via WASM, cannon...)
Implement `FPhysicsProvider` (`Name`, `Init`, `IsReady`, `CreateScene(World)`) and `FPhysicsSceneInterface` (the methods above,
same result rules), install a `FBodyAdapter` on `Component._Body` in `AddComponent`, clear `_bPhysicsTransformDirty` /
`_bPhysicsStateDirty` when you consume them, call `_SetWorldTransformFromPhysics` for simulated bodies and the
`_BeginComponentOverlap` / `_EndComponentOverlap` / `_DispatchPhysicsHit` hooks outside of the engine's step, then
`FPhysicsModule.RegisterProvider(Provider, bMakeDefault)` from the module. Add a catalog entry (`PHYSICS_BACKENDS`, Id = Name,
`Module`), the module alias in `undotProjectPlugin` / `vite.hosted.config.ts` / tsconfig paths, and its import to EditorEngine.ts.
Run the shared suite against it: copy `physics-builtin/tests/queries-builtin.test.ts` with the new name
(`DefineQuerySuite('<Name>')`), and the `*.builtin.test.ts` wrappers (they force the provider with `ForcedProviderName` and re-run
the character / AI / template tests).
## Constraints (`core/Physics/PhysicsConstraint.ts`, `physics/src/RapierConstraints.ts`)
- `UPhysicsConstraintComponent` (+ `APhysicsConstraintActor`, root `MyConstraintComp`) describes the joint (UE's
  `FConstraintInstance.ProfileInstance`: LinearLimit, ConeLimit, TwistLimit, LinearDrive, AngularDrive, bDisableCollision, break
  thresholds). Components: ConstraintActorN + ComponentNameN (name without actor = the owner; actor without name = its root
  primitive; nothing = the world), or `SetConstrainedComponents`. Created at BeginPlay (`InitComponentConstraint`).
- Frames: the constraint component's world transform at creation (unscaled) expressed in each body's frame (welded children use
  the weld root's body); `SetConstraintReferenceFrame / Position` override them. The world side is a shared fixed ground body.
- One Rapier **generic** impulse joint: Locked axes → locked mask; LinX/Y/Z = UE X/Y/Z, AngX = Twist, AngY = Swing 2, AngZ =
  Swing 1. Hard Limited → `jointSetLimits(±L)` (cm → m, deg → rad, per axis — Rapier limits each swing separately, not UE's
  elliptical cone). Soft Limited → no hard limit; before every sub-step the angle / offset is measured and, past the limit, an
  acceleration-based motor (Stiffness / Damping) pulls back to it. Drives → acceleration-based motors (unit-free stiffness /
  damping; targets cm → m, OrientationTarget per axis from its quaternion, AngularVelocityTarget rev/s → rad/s; MaxForce UE
  units → N, 0 = unlimited). Locked-axis changes rebuild the joint; other settings are re-applied (`MarkConstraintDirty`).
- Joints are removed by Rapier with their bodies: every `Flush()` checks that each joint still joins the current bodies of its
  components and re-creates it otherwise (simulate toggles, shape rebuilds, respawns).
- Reaction forces (`GetConstraintForce`, break thresholds — UE force / torque units): Rapier does not expose joint impulses, so
  `JointReaction.ts` reconstructs them per sub-step from the bodies' motion (m·Δv/dt − gravity − damping − user forces −
  contact impulses), split over the joint graph by a least-norm solve (exact for chains / trees). Breaking joints are removed
  after the sub-step and `OnConstraintBroken` fires after the step (`_OnBrokenByPhysics`).
- Angles: `GetCurrentSwing1 / Swing2 / Twist` = 2·atan2(q_axis, q_w) of frame 2 relative to frame 1 (exact for single-axis
  rotations, the measure Rapier's limits use).
- Editor: Place Actors ▸ Physics, UE's Details layout + presets (`content/PhysicsContent.tsx`), viewport visualizer (axes,
  swing arcs / cone, twist arc, linear limits, links) through `RegisterComponentVisualizer` (viewport/ComponentVisualizers.ts).

## Physical materials, CCD, forces
- `UPhysicalMaterial`: Friction / Restitution + combine modes (= Rapier's CoefficientCombineRule, same numbering), Density /
  RaiseMassToPower (mass), StaticFriction (stored only), `SurfaceType` (`EPhysicalSurface`, names from
  `+PhysicalSurfaces=(Type=SurfaceType1,Name="Metal")`, `RefreshPhysicalSurfaceNames()` updates the enum's display names, unnamed
  ones hidden). Lookup: component override → body setup → first material's `UMaterial.PhysMaterial` → default. Every hit
  (`FHitResult.PhysMaterial`) carries it; `UGameplayStatics.GetSurfaceType(Hit)`.
- `bUseCCD` → `RigidBodyDesc.setCcdEnabled`. Rapier's speculative contacts already stop many fast bodies without it.
- `AddRadialImpulse / AddRadialForce` (`ERadialImpulseFalloff` or the older boolean), `AddForceAtLocation(Local)`,
  `AddTorqueInRadians`, `AddAngularImpulseInRadians`; `URadialForceComponent` (Radius, Falloff, ImpulseStrength /
  bImpulseVelChange for `FireImpulse`, ForceStrength every tick while active, ObjectTypesToAffect, bIgnoreOwningActor) +
  `ARadialForceActor` (`ForceComponent0`).

## Characters and physics (`UCharacterMovementComponent`)
- **No controller, no movement** (UE's `bRunPhysicsWithNoController`, default false): a character without a Controller skips
  its movement update (no FindFloor / gravity / input) unless the flag is set or its mesh plays root motion — standing props
  (Vehicle crash dummies, ThirdPerson hit-reaction dummies) cost nothing. Pawns placed in levels get an AI controller
  (`AutoPossessAI`); runtime spawns do not: code / tests that move such characters set the flag (core `character.test.ts`).
- `HandleImpact` → UE's `ApplyImpactPhysicsForces`: a simulated body at rest gets `InitialPushForceFactor` (impulse), a moving
  one `PushForceFactor` (force for the frame) along −ImpactNormal at the impact point (or the Z offset point), scaled by mass /
  velocity like UE. `ApplyDownwardForce`: Mass × gravity × StandingDownwardForceScale on a simulated floor.
- MovementBase: after each update the walkable floor's component becomes the base; before the next update, if the base moved /
  rotated, the character is moved by the base's delta (location relative to the base re-applied, yaw added unless
  `bIgnoreBaseRotation`), sweeping with the base's actor ignored. Leaving it for falling adds the base velocity (measured from
  its motion, + tangential velocity of its yaw rate) per `bImpartBaseVelocityX/Y/Z` / `bImpartBaseAngularVelocity`.
  `GetMovementBase()` on the movement component and on `ACharacter`.
- Perching (UE's `ShouldComputePerchResult` / `ComputePerchResult`): with `PerchRadiusThreshold` > 0.15 cm a floor contact
  outside `Radius − PerchRadiusThreshold` needs a floor under the narrower capsule within MaxStepHeight (+ PerchAdditionalHeight
  while walking), else it is not walkable (falls off the ledge).

## Overlaps from sweeps
`MoveComponent(…, bSweep)` calls `UpdateOverlaps(Component, From, To)`: overlaps that begin are reported with `bFromSweep = true`
and a SweepResult (the mover's sensor shapes cast from From to To against the other's: Time, Location, ImpactPoint, normals;
`bBlockingHit` false); the other side gets the reversed hit (Component = the mover). Triggers crossed during the sweep but not
overlapping at the end begin and end in the same move (castShape against sensors, like UE's swept overlaps).

## Known limits
Builtin provider: no constraints / ragdolls / vehicles / destruction (Rapier-only, see "Builtin simulation" for its solver limits),
meshes and height grids never sweep (static complex collision), no internal-edge smoothing on triangle meshes (sliding is
fine because grazing casts never hit; a capsule pushed hard into a mesh crease can see an edge normal), a sphere pushed
exactly onto a triangle's plane uses that triangle's normal (EPA has no volume there).

Rapier provider: no physics handle, no async physics. Simulated components that are not the actor
root are moved by their attach parent (UE detaches them). Hit events fire once per contact start (not every frame). Convex mass
uses half the bounding-box volume. Constraint swing limits are per axis (not an elliptical cone), no projection / plasticity /
constraint profiles; joint reaction forces are estimates (closed loops split approximately).

## Physics Assets and ragdolls (`core/Physics/PhysicsAsset*.ts`, `Animation/SkeletalMeshComponent.ts`, `physics/src/RapierSkeletal.ts`)
- **Asset** (`UPhysicsAsset`, class `PhysicsAsset`): `SkeletalBodySetups` (instanced `USkeletalBodySetup`: BoneName, `AggGeom`
  = FKAggregateGeom in BONE space unscaled, PhysicsType Default / Kinematic / Simulated, CollisionResponse, PhysMaterial, mass
  override, damping, gravity), `ConstraintSetup` (instanced `UPhysicsConstraintTemplate`: JointName, ConstraintBone1 = child,
  ConstraintBone2 = parent, frames Pos / PriAxis (X = twist) / SecAxis (Y = swing 2) in each bone's space, `DefaultInstance` =
  FConstraintInstance profile — bones / frames live on the template, not in FConstraintInstance, so level constraint
  components save as before), `CollisionDisableTable` (body index pairs), `PreviewSkeletalMesh`, `SolverIterations`. Edits
  must bump `_Version` (`_MarkChanged`; setups / templates forward PostEditChangeProperty to their Outer = the asset).
- **Generation** (`CreatePhysicsAssetFromSkeleton` / `MakePhysicsAsset`, UE's CreateFromSkeletalMesh + FPhysAssetCreateParams
  defaults): bind-pose skinned vertices (editor / template generator: render `ReadGltfSkinVertices` on the mesh .glb) → per
  bone by dominant (or any > 0.1) weight; children first, a bone whose vertex box diagonal < MinBoneSize gives its vertices to
  the parent (Walk Past Small Bones); one primitive per body fitted in a frame whose Z = direction to the child holding most
  vertices (Auto Orient to Bone; PCA at leaves); constraints to the nearest ancestor body at the child joint, frame X along
  the child body, Y = X × forward. Without vertices the skeleton alone is used (tubes around child segments). Deterministic.
- **Component** (`USkeletalMeshComponent`): `GetPhysicsAsset()` = PhysicsAssetOverride ?? mesh's. `_CreatePhysicsState` calls
  the scene's optional `AddSkeletalComponent` (no body setup, no FBodyRecord in `Records`); per-body state arrays
  (`_BodySimulate`, `_BodyBlendWeight`, `_BodyBone`, `_BrokenConstraints`, `_PhysicsBodiesVersion`) are core-owned; the
  provider reads them (`_IsBodySimulating`, PhysicsType wins). `_Body` is a root-body adapter (base-class force functions).
  `_FinalizePose` keeps a copy of the animated CS pose (`_AnimComponentPose` = kinematic targets); after every Step (also with
  0 sub-steps) the provider calls `_OnPhysicsStepped()`: bones with a simulating body take its world pose (CS blend by weight),
  other bones follow their parent with the animated local transform; a simulating root body moves the component (rotation
  kept) and SetSimulatePhysics detaches it from its parent (UE). Collision settings change → the instance is rebuilt keeping
  body poses / velocities (death: profile Ragdoll + SetSimulatePhysics).
- **Rapier** (`FRapierSkeletalManager`): one FBodyRecord per body (BoneName set, colliders in the scene's `Infos` → queries /
  hits see the skeletal component); kinematic bodies are driven to the animated pose per sub-step (interpolated like kinematic
  components); one generic joint per unbroken template (linear locked, AngX twist / AngY swing 2 / AngZ swing 1 hard limits,
  contacts per bDisableCollision). Disabled self-collision pairs = free generic joints with contacts off (a contact-filter
  hook calls into JS for every pair touching a ragdoll: measured 2× slower) — only for pairs ≤ 3 joints apart or overlapping
  at the pose where simulation starts. Joints (templates and pairs) exist only while one of their two bodies simulates
  (`SyncJoints` on every simulate change): Rapier solves joints between two kinematic bodies every sub-step although they do
  nothing — 11 animated Vehicle-template dummies (~970 joints) cost 5.3 ms of solver per step on a ×4-throttled phone,
  ~0.1 ms without them. Ragdoll sleep: Rapier's island sleep rarely triggers on jittering joint limits; an instance whose bodies stay
  under 0.15 m/s and 3 rad/s for 0.75 s is put to sleep (`UpdateSleep`). Builtin: no `AddSkeletalComponent` → one warning.
- Measured (Node, 10 Bot ragdolls × 14 bodies): falling 1.5–3.4 ms / world tick, settled (asleep) 0.1–0.3 ms, animated
  (kinematic, no joints) 0.1–0.2 ms. A Movable (kinematic) floor keeps ragdolls awake — floors / static level geometry should be Static.

## Physical Animation (`core/Physics/PhysicalAnimation.ts`, `PhysicalAnimationComponent.ts`, `physics/src/RapierPhysicalAnimation.ts`)
- **Data (contract)**: `FPhysicalAnimationData` (BodyName, bIsLocalSimulation (default true like UE), OrientationStrength,
  AngularVelocityStrength, PositionStrength, VelocityStrength, MaxLinearForce, MaxAngularForce; 0 max = no limit),
  `FPhysicalAnimationProfile { ProfileName, PhysicalAnimationData }`. Profiles: `UPhysicsAsset.PhysicalAnimationProfiles`
  (names) + `USkeletalBodySetup.PhysicalAnimationData[]`; `CurrentPhysicalAnimationProfileName` is editor state (not saved).
  Profile edits bump the asset `_Version` (bodies rebuild like any asset edit).
- **Component**: `UPhysicalAnimationComponent` (UE API: SetSkeletalMeshComponent, ApplyPhysicalAnimationSettings(Below),
  ApplyPhysicalAnimationProfileBelow(…, bClearNotFound), SetStrengthMultiplyer, GetBodyTargetTransform; Blueprint nodes with the
  `PhysicalAnimationData` struct). It only keeps settings by body name and implements `FPhysicalAnimationDriveSource` on the mesh
  (`USkeletalMeshComponent._PhysicalAnimation`): packed floats per body (stride 8), repacked when its data / the asset change.
- **Drives** (Rapier, per fixed sub-step, from `FRapierSkeletalManager.BeforeSubstep`): only SIMULATED bodies with settings.
  Targets = the kinematic targets of the frame (`_GetBodyKinematicTarget`, last → current frame interpolated per sub-step),
  target velocities from their frame delta. UE's acceleration drives solved implicitly (`ComputeDriveGains`:
  Δv = (K·dt·e + (K·dt² + D·dt)(v_t − v)) / (1 + K·dt² + D·dt), stable for any strength). World space: impulse m·Δv /
  I·Δω on the body alone. Local space: target = parent body's CURRENT pose × animated relative transform, target velocity = the
  parent's rigid motion; impulses with the pair's effective mass / inertia ((I₁⁻¹ + I₂⁻¹)⁻¹, `SolveSymmetric3`) and the opposite
  impulse on a dynamic parent (momentum kept: a local-driven ragdoll still falls); the root body has no local drive.
  `effectiveWorldInvInertia(target)` must get our own SdpMatrix3: without a target Rapier returns its shared scratch buffer.
- Acceleration drives use each body's own inertia: a limb chain sags under gravity in local space (holding a subtree needs world
  space or higher strengths) — UE behaves alike. Driven bodies never sleep (impulses wake them).
- Measured (Node): world drives 1000/100 hold a simulated upper body within 0.1 cm of the animation; a 2500 cm/s chest hit peaks
  at 13 cm and recovers in < 1.2 s; 10 characters with a driven simulated upper body ≈ 0.8–2 ms / world tick (≈ +0.3–1 ms over
  the same bodies without drives). Builds ship Rapier when Source names `PhysicalAnimation` (buildPlan / PHYSICS_FEATURE_PATTERNS).

## Physics sub-step delegate
`FPhysicsSceneInterface.OnPhysicsSubstep` (Rapier: broadcast before every fixed sub-step with its duration, after the kinematic
targets) — vehicles apply suspension / tire impulses there (plugins/ChaosVehicles). Forces added there would last for the
whole frame: use impulses (force × sub-step). The duration is Max Substep Delta Time (1/60 by default): never assume 1/60.
