# Skeletal meshes and animation

UE5's skeletal mesh / animation stack: Skeleton, Skeletal Mesh, Anim Sequence, Blend Space (1D / 2D), Anim Montage assets;
USkeletalMeshComponent with UAnimInstance (anim graph nodes, state machines, montages, notifies); GPU skinning in PlayCanvas;
glTF / FBX skinned import; the asset editors; Animation Blueprints (AnimGraph + state machines compiled to the same anim nodes,
Animation Blueprint Editor) and root motion applied by the character movement. Core code: `packages/core/src/Animation/`; renderer:
`packages/render-playcanvas/src/{GltfSkeletal,SkeletalMeshProxy}.ts`; editor: `packages/editor/src/content/{SkeletalImport.tsx,
AnimationContent.ts, editors/AnimEditors.tsx}`.

## Files
| File | Role |
|---|---|
| `core/Animation/AnimTypes.ts` | pose buffers (`BONE_STRIDE` = 10 floats per bone: t xyz, q xyzw, s xyz, UE space), blend / accumulate / local→component math (allocation-free), `FAnimSequenceData` + the `.uanim` codec, track sampling, `LogAnimation` |
| `Skeleton.ts` / `SkeletonTypes.ts` | `USkeleton` (BoneTree, RefBonePose, Sockets, PreviewSkeletalMesh, SlotNames, FormatVersion), `FReferenceSkeleton` (flat runtime arrays), `FBoneNode`, `FSkeletalMeshSocket`, `EBoneTranslationRetargetingMode` |
| `SkeletalMesh.ts` | `USkeletalMesh` (Skeleton, Materials, Sockets, ImportedBounds + extensions, MorphTargets, counts, ImportUniformScale (baked), PhysicsAsset), `UPhysicsAsset` placeholder |
| `AnimSequence.ts` | `UAnimationAsset` → `UAnimSequenceBase` (Notifies, SequenceLength, RateScale, bLoop, `GetAnimNotifies`) → `UAnimSequence` (payload, `GetBonePose`, root lock, `ExtractRootMotion`), `FAnimNotifyEvent`, `FAnimationPayloadLoader` |
| `BlendSpace.ts` | `UBlendSpace` / `UBlendSpace1D` (axes, samples, `GetSamplesWeights`: 1D neighbours, 2D Delaunay + barycentric, outside → hull edge) |
| `AnimMontage.ts` | `UAnimMontage` (slot tracks of segments, composite sections, blend in / out, `CreateFromSequence`) |
| `AnimNodes.ts` | anim graph nodes: SequencePlayer, BlendSpacePlayer, TwoWayBlend, Slot, StateMachine (states, transitions, crossfades); `Bind(Prop, Getter)` |
| `AnimNodesBlend.ts` | Blend Poses by bool / int (`FAnimNode_BlendListBy*`), Layered blend per bone (`FAnimNode_LayeredBoneBlend`, masks from branch filters, mesh-space rotation blend), Save / Use cached pose, Make Dynamic Additive / Apply Additive |
| `AnimInstance.ts` | `UAnimInstance` (graph root, Native/Blueprint Initialize/Update, montages, notifies, `RootMotionMode` + extracted root motion, `StateMachines` by name), `FAnimMontageInstance`, `UAnimSingleNodeInstance` |
| `AnimBlueprint.ts` | `UAnimBlueprint` (Blueprint subclass: TargetSkeleton, PreviewSkeletalMesh, AnimGraphs; `CompileExtraGraphs` installs the graph builder) |
| `AnimBlueprintCompiler.ts` | anim graph node types (K2 node types), state machine / conduit / alias expansion, transition rule getters, `GetAnimInstanceGraphData` (debug) |
| `SkeletalMeshComponent.ts` | `USkinnedMeshComponent` (pose, bones, sockets, morph targets) → `USkeletalMeshComponent` (animation modes, PlayAnimation…), `ASkeletalMeshActor` |
| `render-playcanvas/GltfSkeletal.ts` | pure glTF skeleton / skin bounds / clip resampling, `BuildSkeletalImport` (assets in memory) |
| `render-playcanvas/SkeletalMeshProxy.ts` | payload cache per backend, `FSkeletalMeshSceneProxy` |
| `editor/content/SkeletalImport.tsx` | Skeletal Mesh Import Options window, `ImportSkeletalMesh`, `ReimportSkeletalMesh` |
| `editor/content/AnimationContent.ts` | asset types, factories, actions, thumbnail renderer, FBX skeletal switch |
| `editor/content/editors/AnimEditors.tsx` | Skeletal Mesh / Skeleton / Animation (sequence + montage) / Blend Space editors |
| `editor/content/animbp/` | Animation Blueprint editor (`AnimBlueprintEditor.tsx`), anim graph schema (`AnimGraphSchema.ts`), state machine canvas (`StateMachineGraph.tsx`), sub-graph bookkeeping (`AnimGraphOps.ts`), Details / Anim Preview Editor / Asset Browser (`AnimBlueprintPanels.tsx`), asset type + create window + thumbnail (`AnimBlueprintContent.tsx`) |
| `AnimNodesSkeletalControl.ts` | component-space poses (`FCSPose`, `FBoneTransforms`), Local To Component / Component To Local, skeletal controls: Two Bone IK (`SolveTwoBoneIK`), FABRIK (`SolveFABRIK`), CCDIK, Look At, Transform (Modify) Bone, Copy Bone, Foot Placement |
| `AnimGraphNodesSkeletalControl.ts` / `AnimGraphNodesAdditive.ts` / `AnimGraphNodesRetarget.ts` | their AnimBP node types, `ANIM_NODE_PROPERTY_SPECS` (Details rows of node `Data`), `ANIM_NODE_ACTIONS` (add-node menu) |
| `AnimAdditive.ts` | additive settings enums, baked delta keys (`GetAdditiveAnimData`), `ApplyMeshSpaceAdditivePose`, local / mesh conversion |
| `AimOffset.ts` | `UAimOffsetBlendSpace(1D)`, AimOffset Player (`FAnimNode_RotationOffsetBlendSpace`), Apply Mesh Space Additive |
| `AnimSync.ts` | `FAnimSyncMarker`, sync groups (`FAnimSyncGroups`, leader / followers), `MatchMarkerPhase` |
| `Retargeting.ts` | `UIKRigDefinition`, `UIKRetargeter`, `FIKRetargetProcessor`, Retarget Pose From Mesh, `RetargetAnimSequence` |
| `PoseSearch.ts` / `PoseSearchTrajectory.ts` / `PoseSearchNodes.ts` / `AnimGraphNodesPoseSearch.ts` | Motion Matching (below): schema / database assets, feature extraction, index (+ PCA KD-tree), search; query trajectory + generator + `UCharacterTrajectoryComponent`; `FAnimNode_MotionMatching`; `AnimGraphNode_MotionMatching` |
| `editor/content/posesearch/` | Pose Search asset types + Pose Search Database editor |
| `core/Physics/PhysicalAnimation*.ts` | Physical Animation data / drive math / `UPhysicalAnimationComponent` (physics.md "Physical Animation") |
| `editor/content/animbp/AnimNodePropertyEditor.tsx`, `editor/content/retarget/` | node Details by spec; IK Rig / IK Retargeter asset types and editors |
| `AnimNodesLinked.ts` / `AnimGraphNodesLinked.ts` / `AnimLayerInterface.ts` | "AnimBP extras" (below): Sequence / Blend Space Evaluator, `FPoseSnapshot` + Pose Snapshot node, Input Pose, Linked Anim Graph, Linked Anim Layer; their AnimBP node types + compile checks; `UAnimLayerInterface` asset |
| `editor/content/animbp/AnimLayerInterfaceContent.tsx` | Animation Layer Interface asset type + editor (layers, input poses, Implemented By) |
| `templates/.generator/Character.ts`, `CharacterContent.ts` | the templates' procedural CC0 "Bot" character (GLB + clips) and its assets; `LONG_LEGS_VARIANT` = second skeleton (mannequin names) for retargeting tests |

## Data formats **(contract)**
- Skeleton (`Class: "Skeleton"`): `BoneTree: { Name, ParentIndex, TranslationRetargetingMode }[]` in hierarchy order (parents first),
  `RefBonePose: FTransform[]` (parent-relative, UE space, cm; bones have unit scale — see import), `Sockets`, `PreviewSkeletalMesh`
  (soft ref), `SlotNames`, `FormatVersion` (written by importers; 0 = older file = version 1 semantics).
- Skeletal Mesh: payload = the `.glb` as imported (glTF space, metres); `Skeleton` ref; bones are matched **by name** to the glTF
  nodes (`ReadGltfSkeleton` naming: node name, uniquified with `_1`…, `Bone_<index>` when unnamed, a synthetic `Root` when the
  skin has several roots). `ImportUniformScale` is baked into the skeleton / clips and applied by the proxy to the vertices.
- Anim Sequence: payload `<Name>.uanim` (little endian): `"UANM"`, version (1), NumFrames, FrameRate (f32), tracks
  `{ name (u16 len + utf8), flags (bit 0 pos keyed, 1 rot keyed, 2 scale keyed), floats }` (a constant channel stores one key),
  then float curves `{ name, count, values }`. Tracks are parent-relative UE-space bone transforms keyed by bone name; bones
  without a track use the skeleton's reference pose. JSON: `NumFrames`, `FrameRate`, `SequenceLength`, `Notifies`, `RateScale`,
  `bLoop`, `Interpolation`, root motion flags, `SourceAnimationName`.
- Blend Space / 1D: `BlendParameters[{ DisplayName, Min, Max, GridNum, bSnapToGrid, bWrapInput }]`, `SampleData[{ Animation, SampleValue, RateScale }]`,
  `NotifyTriggerMode`, `TargetWeightInterpolationSpeedPerSec` (input smoothing).
- Anim Montage: `SlotAnimTracks[{ SlotName, AnimSegments[{ AnimReference, StartPos, AnimStartTime, AnimEndTime, AnimPlayRate, LoopingCount }] }]`,
  `CompositeSections[{ SectionName, StartTime, NextSectionName }]`, `BlendInTime`, `BlendOutTime`, `BlendOutTriggerTime`, `bEnableAutoBlendOut`.
- `ACharacter.Mesh` is a `USkeletalMeshComponent` named `CharacterMesh0` (levels saved with static mesh values there still load:
  unknown properties are ignored).

## Coordinates
glTF bone / key transforms → UE: translation `(x, z, y) × 100 × ImportScale`, rotation axis `−(x, z, y)` (Y↔Z reflection),
scale permuted (`coords.ts GltfToUEBoneTransform`; inverse `UEToGltfBoneTransform` used by the proxy). Bones = every skin joint
**plus all its ancestors** (Blender "Armature", FBX "RootNode") so their transforms are kept. Uniform scales of bone nodes are
moved out of the skeleton (`BoneScaleFactors`): the bone gets scale 1 and the descendants' translations are multiplied — UE
skeletons have unit-scale bones, and sockets carry no 0.01 scale. The proxy re-applies those factors on the glTF nodes.

## Runtime
- Pose pipeline (USkeletalMeshComponent): `TickAnimation(Dt)` = `AnimInstance.UpdateAnimation` (montages → `NativeUpdateAnimation`
  → `BlueprintUpdateAnimation` → `RootNode.Update` → notifies) → `EvaluateAnimation` (local pose) → `LocalToComponentSpace` →
  `_PoseVersion++` → socket-attached children dirtied. Game worlds: `TickComponent` (TG_PrePhysics, priority 20 = after movement).
  Editor worlds: the initial pose is evaluated at registration (and when properties / payloads change); previews call
  `TickAnimation` themselves.
- Modes: `AnimationBlueprint` (`AnimClass` = a UAnimInstance subclass — Source code or an Animation Blueprint's generated class
  `ABP_X_C`, saved as the Blueprint's GUID) / `AnimationSingleNode` (`AnimationData.AnimToPlay`…, `UAnimSingleNodeInstance`). API: `SetSkeletalMesh`,
  `SetAnimInstanceClass`, `SetAnimationMode`, `PlayAnimation(Anim, bLooping)`, `SetAnimation`, `Play`, `Stop`, `IsPlaying`,
  `SetPosition`, `GetPosition`, `SetPlayRate`, `OverrideAnimationData`, `GetAnimInstance`, `GetBoneTransform(Name|Index, Space)`,
  `GetBoneLocation`, `GetBoneName/Index`, `GetParentBone`, `GetSocketTransform/Location`, `DoesSocketExist`, `GetAllSocketNames`,
  `SetMorphTarget`, `bPauseAnims`, `GlobalAnimRateScale`. `ACharacter.PlayAnimMontage / StopAnimMontage / GetCurrentMontage`.
- Anim graph (built in `NativeInitializeAnimation`, or compiled from an Animation Blueprint — same objects, see below):
  ```ts
  const SM = new FAnimNode_StateMachine('Locomotion');
  SM.AddState('Locomotion', new FAnimNode_BlendSpacePlayer(BS).Bind('X', () => this.GroundSpeed));
  SM.AddState('JumpStart', new FAnimNode_SequencePlayer(JumpStart, false));
  SM.AddTransition('Locomotion', 'JumpStart', () => this.bIsFalling, 0.1);
  SM.AddTransition('JumpStart', 'JumpLoop', null, 0.15).bAutomaticRule = true;   // time remaining < blend
  SM.AddTransition('*', 'Hit', () => this.bHit, 0);                               // from any state
  this.RootNode = new FAnimNode_Slot(SM, 'DefaultSlot');                          // montages play here
  ```
  Transitions are evaluated at the start of an update (UE order); crossfades blend linearly over `Duration`, older states fade
  proportionally (transition `BlendMode`: Linear, Cubic, HermiteCubic, Sinusoidal, Quadratic / CubicInOut); `GetCurrentStateName`,
  `GetStateWeight`, `GetRelevantAnimTimeRemaining(Fraction)`, `OnStateChanged`, debug: `GetActiveStates`, `GetActiveTransition`.
  More nodes (AnimNodesBlend.ts): `FAnimNode_BlendListByBool / ByInt` (blend time per child), `FAnimNode_LayeredBoneBlend`
  (`LayerSetup[i].BranchFilters[{ BoneName, BlendDepth }]` → per-bone weight min(1, (depth below the filter bone + 1) / BlendDepth),
  × `BlendWeights[i]`; `bMeshSpaceRotationBlend` slerps component-space rotations), `FAnimNode_SaveCachedPose` / `UseCachedPose`
  (one update / evaluation per pass via the instance's `GetUpdateCounter / GetEvaluationCounter`), `FAnimNode_MakeDynamicAdditive`
  (Additive − Base: offset, `qA·qB⁻¹`, scale ratio) and `FAnimNode_ApplyAdditive` (`ApplyAdditivePose`).
  Blend spaces play their samples in sync (shared normalized time, cycle length = weighted lengths).
- Notifies: `AnimNotify_<Name>()` on the instance (and `AnimNotifyEnd_<Name>()` for notify states), `OnAnimNotify(Name, Event, Kind)`,
  montage ones also `OnPlayMontageNotifyBegin`. Weight thresholds per notify; blend spaces use `NotifyTriggerMode`.
- Montages: `Montage_Play / Stop / Pause / Resume / JumpToSection / SetNextSection / IsPlaying / IsActive / GetCurrentSection /
  GetPosition / SetPosition / SetPlayRate`, `OnMontageStarted / BlendingOut / Ended`; auto blend out before the end of the last
  section. Without any Slot node the default slot is implicit.
- Payloads load asynchronously (`FAnimationPayloadLoader`: `Pending`, `OnLoaded`, `WaitForAll`, `PreloadAll`; `Read` hook for Node
  tests). Anim instances preload every asset of their graph at initialization; the game player preloads all sequences and waits
  for them behind the loading screen. Until loaded, players output the reference pose.
- Root motion: sequences with `bEnableRootMotion` lock the root (RootMotionRootLock) unless the instance's `RootMotionMode` is
  `NoRootMotionExtraction`. Asset players (sequence, blend space samples by weight) and montages (segments of the first slot track)
  report their delta to `UAnimInstance._AddRootMotion`; it keeps what `RootMotionMode` asks for (`RootMotionFromMontagesOnly`
  default, `RootMotionFromEverything`, `IgnoreRootMotion`) with `UAnimSequence.ExtractRootMotionComponentSpace` (the root's delta
  relative to itself, re-oriented by the locked root rotation → mesh component space; allocation-free). `UCharacterMovementComponent`
  consumes it at the start of `PerformMovement` (`TickAnimRootMotion`: × mesh scale, rotated by the mesh → `AnimRootMotionVelocity`
  = delta / DeltaSeconds; `CalcVelocity` then uses it for X / Y (Z too when flying), yaw of the delta turns the actor and replaces
  `PhysicsRotation`; `HasAnimRootMotion()`). **No latency** (UE's `TickCharacterPose`): while the instance plays root motion
  (`UAnimInstance.IsPlayingRootMotion()`: mode Everything, or an active montage whose first slot track has a root-motion
  sequence) `PerformMovement` first calls `USkeletalMeshComponent.TickPose(Dt)` (anim update only, marks the frame) and consumes
  that update's root motion; the mesh's own tick later in the frame sees `PoseTickedThisFrame()` and only evaluates
  (`RefreshBoneTransforms`) — one anim update per frame, capsule and pose move in the same frame (`tests/anim-root-motion.test.ts`
  compares the capsule displacement with the root track at the pose's time every frame: 0.0000 cm; the old order lagged 4.9 cm).
  Montages started after the movement ticked (e.g. by a later actor) contribute their first update through the mesh's own tick:
  it is consumed next frame together with that frame's update. Root motion nobody consumes is dropped after two updates.

## Animation Blueprint **(contract)** — `core/Animation/AnimBlueprint.ts`, `AnimBlueprintCompiler.ts`, `editor/content/animbp/`
`UAnimBlueprint extends UBlueprint`: a Blueprint whose parent is `UAnimInstance` (or a subclass / another Animation Blueprint's
class), compiled like any Blueprint (variables, Event Graph, functions — architecture.md §9) plus its animation graphs.
- **File** (`Class: "AnimBlueprint"`, `FileVersion: 2` = UBlueprint FileVersion 2's layout): `ParentClass`, `NewVariables`,
  `UbergraphPages`, `FunctionGraphs`, `ClassDefaults` (e.g. `RootMotionMode`)… plus `TargetSkeleton` (skeleton ref),
  `PreviewSkeletalMesh` (soft ref; default = the skeleton's preview mesh) and `AnimGraphs: FAnimGraphJson[]` — a flat list,
  first the `AnimGraph` (`GraphType: 'AnimGraph'`). `FAnimGraphJson = FEdGraphJson + { GraphGuid, GraphType: 'AnimGraph' |
  'StateMachine' | 'State' | 'Conduit' | 'Transition', OuterGraph? }`. A node owning a sub-graph names it with `Data.BoundGraph`
  (= GraphGuid); the sub-graph's `Name` is the state machine / state / conduit name (unique per machine; machines unique per
  Blueprint). New Animation Blueprints: `UAnimBlueprint.MakeDefaultAnimGraphs()` (Output Pose + Event Blueprint Update Animation /
  Try Get Pawn Owner).
- **Pose graphs** (AnimGraph, State) — node `Type` = UE class name, pins computed (core K2 node types, `POSE_PIN_TYPE` = struct
  `PoseLink`, output pin `Pose`): `AnimGraphNode_Root` (Output Pose, `Result`), `AnimGraphNode_StateResult` (Output Animation
  Pose, `Result`), `AnimGraphNode_SequencePlayer` (`Sequence`, `PlayRate`, `bLoopAnimation`, `StartPosition`),
  `AnimGraphNode_BlendSpacePlayer` (`BlendSpace`, `X`, `Y`, `PlayRate`, `bLoop`), `AnimGraphNode_TwoWayBlend` (`A`, `B`, `Alpha`),
  `AnimGraphNode_BlendListByBool` (`bActiveValue`, `TruePose`, `FalsePose`, `TrueBlendTime`, `FalseBlendTime`; Data
  `bResetChildOnActivation`, `BlendType`), `AnimGraphNode_BlendListByInt` (`ActiveChildIndex`, `BlendPose_<i>`, `BlendTime_<i>`;
  Data `NumPoses`), `AnimGraphNode_LayeredBoneBlend` (`BasePose`, `BlendPoses_<i>`, `BlendWeights_<i>`; Data `NumPoses`,
  `LayerSetup[{ BranchFilters[{ BoneName, BlendDepth }] }]`, `bMeshSpaceRotationBlend`), `AnimGraphNode_Slot` (`Source`; Data
  `SlotName`), `AnimGraphNode_StateMachine` (Data `BoundGraph`), `AnimGraphNode_SaveCachedPose` (`Pose`; Data `CacheName`),
  `AnimGraphNode_UseCachedPose` (Data `CacheName`), `AnimGraphNode_ApplyAdditive` (`Base`, `Additive`, `Alpha`),
  `AnimGraphNode_MakeDynamicAdditive` (`Base`, `Additive`), plus pure K2 nodes (variable getters, pure functions, math).
  Asset pins hold refs in `Defaults` (GUIDs → the build ships them). Extras (AnimGraphNodesLinked.ts, settings in `Data` drawn
  from `ANIM_NODE_PROPERTY_SPECS`): `AnimGraphNode_SequenceEvaluator` (`Sequence`, `ExplicitTime`; Data `bShouldLoop` (true),
  `bTeleportToExplicitTime` (true), `ReinitializationBehavior` ExplicitTime | StartPosition | NoReset, `StartPosition`),
  `AnimGraphNode_BlendSpaceEvaluator` (`BlendSpace`, `X`, `Y`, `NormalizedTime`; Data `bTeleportToNormalizedTime`, `bLoop`),
  `AnimGraphNode_PoseSnapshot` (Data `Mode` NamedSnapshot | SnapshotPin; pins `SnapshotName` (name) / `Snapshot` (struct
  PoseSnapshot)), `AnimGraphNode_LinkedInputPose` ("Input Pose", Data `Name`, AnimGraph / layer graphs only, one per name),
  `AnimGraphNode_LinkedAnimGraph` (Data `InstanceClass` = Animation Blueprint ref, `Tag`, `ExposedPropertyNames`; pose pins = the
  target AnimGraph's Input Pose names, data pins = the exposed variables), `AnimGraphNode_LinkedAnimLayer` (Data `Interface` = Animation
  Layer Interface ref or '' (own layer), `Layer`, `InstanceClass` (default class); pose pins = the layer's input poses).
- **Layer graphs** (`GraphType: 'AnimLayer'`, top level like the AnimGraph, never removed by `NormalizeAnimGraphs`): `Name` = layer
  name, optional `Interface` (the Animation Layer Interface it implements; missing = a layer of this Blueprint), `AnimGraphNode_Root`
  (Output Pose) with Data `BlendInTime` / `BlendOutTime` (UE's FAnimGraphBlendOptions; −1 / missing = no blend) + Input Pose nodes.
  Interfaces are listed in `ImplementedInterfaces` (UBlueprint's list, Animation Layer Interface refs next to Blueprint Interfaces).
  `UAnimBlueprint.AddMissingInterfaceLayers()` / `MakeLayerGraph` create the graphs of implemented layers (the editor does on add).
- **Animation Layer Interface** asset (`Class: "AnimLayerInterface"`): `Layers: [{ Name, Group, InputPoses: name[] }]`.
- **State machine graph**: `AnimStateEntry`, `AnimState` / `AnimConduit` (Data `BoundGraph`; state `bAlwaysResetOnEntry`),
  `AnimStateAlias` (Data `Name`, `bGlobalAlias`, `AliasedStates: string[]`), `AnimTransition` (Data `BoundGraph`,
  `CrossfadeDuration`, `BlendMode`, `PriorityOrder` (lower first), `bAutomaticRuleBasedOnSequencePlayerInState`); links
  `state.Out → transition.In`, `transition.Out → state.In`, `entry.Out → state.In`. **Rule graphs** (Transition, Conduit):
  `AnimGraphNode_TransitionResult` (`bCanEnterTransition`), `AnimGraphNode_TransitionRuleGetter` (Data `Getter`: TimeRemaining,
  TimeRemainingRatio, CurrentTime, AssetLength, RelevantAnimTimeRemaining(Fraction), CurrentStateTime, StateWeight; optional
  `AssetPlayer` = node id of a player of the source state), pure K2 nodes.
- **Compiler** (`CompileAnimGraphs`, called by `UBlueprint.CompileExtraGraphs` after the Event Graph is installed): each graph runs
  through `CreateGraphCompiler` (the Blueprint compiler's graph compiler), so anim node types are K2 node types whose `Pose` output
  evaluates to a builder `(Frame) → FAnimNode_*`. Linked data pins become `Node.Bind(Prop, () => Eval(Frame))` (pure nodes are pulled at
  each update), unlinked pins constants. State machines: states → `AddState(Name, StateGraphBuilder)`, transitions →
  `AddTransition(From, To, Rule, CrossfadeDuration)` (`Priority = −PriorityOrder`, `BlendMode`, `bAutomaticRule`); conduits expand
  into direct transitions (rules AND-ed, settings of the last hop), aliases into transitions from each aliased state (`'*'` for
  global ones). Cached poses: one `FAnimNode_SaveCachedPose` per name and instance. Errors / warnings carry `GraphGuid` (state
  names repeat across machines). The generated class gets `_BuildAnimBlueprintGraph()`: `UAnimInstance.InitializeAnimation` calls it
  after `NativeInitializeAnimation` (an empty AnimGraph keeps the parent's / native graph), registers the machines in
  `Instance.StateMachines` (`GetStateMachine(Name)`, `GetCurrentStateName(Name)`), and `GetAnimInstanceGraphData(Instance)` exposes the
  runtime nodes / machines / transition ids for debugging. Event Graph: `Event BlueprintUpdateAnimation` (`DeltaTimeX`),
  `BlueprintInitializeAnimation`, `TryGetPawnOwner` (pure, Pawn).
- **Editor** (`AnimBlueprintEditor.tsx`, UE5 layout): toolbar (Compile, Save, Browse, Class Settings, Class Defaults, Play, debug
  object = preview instance or a PIE instance, Pause / Resume, Skeleton / Mesh / Animation / Blueprint modes), Viewport (preview mesh
  with the compiled class, ticked by a RAF loop) + My Blueprint (`ExtraSections` = Animation Graphs tree), documents with
  breadcrumbs (sub-graphs open in the current tab), anim schema (`AnimGraphSchema.ts`: K2 schema + pose pin rules — one link per
  pose pin end, white "person" pin from `PinIcon` for `PoseLink` — anim actions per graph kind, no exec nodes), state machine canvas
  (`StateMachineGraph.tsx`: drag from a node's edge = transition, drop on empty space = new state, debug weights / transition
  progress), Details (`AnimBlueprintPanels.tsx`), Anim Preview Editor (live variable values, Apply = class defaults), Asset
  Browser (skeleton's animations; drag → player node), Compiler Results. Edits are asset transactions followed by
  `NormalizeAnimGraphs` (owner nodes get / copy sub-graphs, orphans removed). Compile re-instances components using the class in the
  editor and PIE worlds. Content: + Add ▸ Animation ▸ Animation Blueprint (Create Animation Blueprint window: parent class +
  target skeleton), Skeleton / Skeletal Mesh ▸ Create Anim Blueprint, thumbnail = preview mesh posed by the Blueprint.

## AnimBP extras: evaluators, pose snapshots, linked anim graphs / layers — `AnimNodesLinked.ts`
- **Sequence Evaluator** (UE's FAnimNode_SequenceEvaluator): time = ExplicitTime (wrapped when bShouldLoop, else clamped). Teleport
  (default) jumps there; otherwise it moves the shorter way round with `MoveSequenceTime` (notifies + root motion of the range, shared
  with the Sequence Player). On (re)initialization the time becomes ExplicitTime / StartPosition / stays (ReinitializationBehavior).
  **Blend Space Evaluator** = Blend Space Player whose `TickTime` sets the shared normalized time to NormalizedTime (no sync group).
- **Pose snapshots**: `FPoseSnapshot` (USTRUCT `PoseSnapshot`: LocalTransforms, BoneNames, SkeletalMeshName, SnapshotName,
  bIsValid; `_Version` bumped by in-place writes). `UAnimInstance.SavePoseSnapshot(Name)` / `SnapshotPose(ref Snapshot)` /
  `USkeletalMeshComponent.SnapshotPose` read the component-space pose AFTER physics (`_ComponentPose`: a ragdoll's pose) → local
  transforms; `GetPoseSnapshot`, `RemovePoseSnapshot`. Named snapshots live on the main instance. The node maps bone names once per
  (snapshot, version, skeleton) and copies per frame; invalid / missing → reference pose. Root bones are relative to the component
  transform at snapshot time: code that moves the mesh before blending (ragdoll get-up) re-bases them (`Local · OldMesh · NewMesh⁻¹`,
  AHitReactionDummy.GetUp).
- **Linked instances**: `_AcquireLinkedInstance(Class, bLayer)` creates `NewObject(Component, Class)` with `_MainInstance`; layers share
  one instance per class (`_LayerInstances`), Linked Anim Graph nodes own theirs; ref-counted, released at blend end / unlink.
  A linked instance forwards root motion, slot evaluation / montage weights (UE's bUseMainInstanceMontageEvaluationData) and sync
  groups to the main instance, uses its update / evaluation counters (cached poses work across them), runs Native / Blueprint Update
  once per main update (`_TickLinked`, called by the nodes) and dispatches its own notifies after the main update.
- **Input poses**: a Linked Anim Graph / Layer wraps each pose input in an `FAnimNode_SaveCachedPose` guard (updated / evaluated once
  per pass even while two layer implementations cross-fade); `FAnimNode_LinkedInputPose._Source` points at it. Graph builds collect the
  Input Pose nodes of the AnimGraph / a layer (`FBuiltAnimGraph.Inputs`); generated classes get `_BuildAnimBlueprintGraphEx`,
  `_BuildAnimLayer(Name)` (falls back to the parent class), `_GetAnimLayerNames`.
- **Layer resolution** (`FAnimNode_LinkedAnimLayer.Resolve`, re-run when the main instance's `_LayerLinkVersion` changes): class linked
  for the interface (`LinkAnimClassLayers`) → the node's InstanceClass → the Animation Blueprint's own layer graph (built in the
  instance itself) → the first input passes through (UE). A change cross-fades over the new layer's BlendInTime (else the old one's
  BlendOutTime) by evaluating both implementations; a relink during a blend drops the oldest.
- **API** (UAnimInstance, forwarded by USkeletalMeshComponent): `LinkAnimClassLayers` (replaces classes linked for the same
  interfaces; warns when the class implements none / targets another skeleton), `UnlinkAnimClassLayers`, `GetLinkedAnimLayerInstanceByClass`,
  `GetLinkedAnimGraphInstanceByTag`, `LinkAnimGraphByTag`, `GetMainAnimInstance`, `IsLinkedInstance`. Links are per anim instance:
  a new AnimClass (or a recompile re-instancing it) starts unlinked.
- **Compile checks** (`AnimBlueprintCompileChecks`): every layer of an implemented interface needs a layer graph; a layer graph's interface
  must be implemented and have the layer; Input Pose names not in the interface's layer → warning; Linked Anim Layer of an unknown
  layer / missing own layer; Linked Anim Graph of a non-Animation Blueprint, of itself, or of an incompatible skeleton; default classes
  not implementing the interface.
- **Cost** (Node, `anim-linked-layers.test.ts`): steady state allocates nothing beyond the existing nodes (own layer +1 B / update, linked
  class layer / linked graph / evaluator / snapshot ≈ 0 B vs a lone Sequence Player); ≈ 0.5–1 µs per linked node per update. Wired
  exposed variables are set every update (a keyed store), unwired ones once per linked instance. Packaged ThirdPerson (web, real GPU,
  `scripts/e2e/anim/game-layers.mjs`): 23 Bots, own UpperBody layers → ABP_Bot_RifleLayers linked on 20 of them (20 linked instances:
  Event Graph, Sequence Evaluator, layered blend): World.Tick 3.5 → 3.6 ms (median), 108.7 → 108 fps.
- **Editor**: search menu (Evaluate <Sequence>, Blend Space Evaluator '<BS>', Pose Snapshot, Input Pose, Linked Anim Graph '<ABP>' for
  compatible Animation Blueprints, Linked Anim Layers by interface + own layers), Details from the specs (enum options computed from the
  registry: `FAnimNodePropertySpec.GetOptions`, check lists `Kind: 'names'`), double-click a layer node = its layer graph (or the linked
  Blueprint), My Blueprint ▸ Animation Layers (grouped by interface, + = own layer, Details: name / interface / Blend Options),
  Class Settings ▸ Implemented Interfaces (adds / removes layer graphs), Anim Preview Editor ▸ Linked Anim Layers (links a class in the
  preview, kept across compiles), Animation Layer Interface editor (renaming a layer renames it in implementing Blueprints).
- **Build stripping**: anim node types register through the core barrel, so they are not stripped per project (like the other anim nodes).

## Renderer
`FSkeletalMeshSceneProxy` (registered for `USkinnedMeshComponent`): instantiates the container (glTF hierarchy with PlayCanvas skin
instances → GPU skinning, morph instances, rigid meshes parented to bones, imported materials) under `Import` (uniform scale) →
`GltfFix`; slot materials like static meshes (override → mesh slot → imported glTF material). The scene calls
`UpdateDynamicData()` on `Scene.DynamicProxies` every `Prepare`: when the component's `_PoseVersion` changed, the bone entities get
their local transforms (when the skeleton's parent differs from the glTF parent, from component space). Culling uses custom AABBs
(the mesh bounds × 1.25) — no per-frame CPU bounds. Morph weights follow `SetMorphTarget`.

**LODs** (`core/Animation/SkeletalMeshLOD.ts`, `render-playcanvas/src/SkeletalLOD.ts`): `USkeletalMesh.LODInfo` (UE's FSkeletalMeshLODInfo:
`ScreenSize`, `ReductionSettings.NumOfTrianglesPercentage`; entry 0 = the imported mesh; empty = one LOD) + `MinLod`. LOD i > 0 is a pc.Mesh
sharing LOD 0's vertex buffer (skin weights / UVs / morph-free meshes only) with an index buffer reduced by vertex clustering
(`SimplifyTrianglesByClustering`: grid cell + normal octant, the cell keeps one of its own vertices, cell size bisected for the target
count), built once per (mesh, ratio) and kept alive (`incRefCount`) — never destroy it from a mesh instance (it shares the VB).
`UpdateDynamicData(View)` calls `SelectSkeletalMeshLod` per prepared view: Forced LOD Model > 0 wins, else UE's
`ComputeBoundsScreenSize` of the component bounds vs the screen sizes + `r.SkeletalMeshLODBias`, clamped by Min LOD / Min LOD Model;
a change swaps `mi.mesh` and `SkinBatcher.MarkDirty` (crowds batch per LOD). `GetPredictedLODLevel()` = the last view's LOD. Not done:
LODs imported from files (MSFT_lod / FBX LOD groups), per-LOD bone reduction / materials, screen-size LOD of static meshes.

## Import (editor)
`.glb` / `.gltf` with a skin → "Skeletal Mesh Import Options" (Skeletal Mesh, Import Mesh, Skeleton = new / existing compatible,
Import Morph Targets, Import Uniform Scale, Convert Scene (always), Convert Scene Unit, Import Animations, materials / textures)
→ `ImportSkeletalMesh`: `SK_<Name>_Skeleton` (new skeleton, preview mesh set), `SK_<Name>` (+ the GLB payload), `M_*` / `T_*`,
`A_<Name>_<Clip>` (+ `.uanim`). Existing skeletons get missing bones merged (a different parent for an existing bone = error);
"Import Mesh" off imports only the clips onto the chosen skeleton. FBX / OBJ: SourceImport.ts converts on the server (axes and
units already applied) and calls `ImportMesh(..., { bImportAsSkeletal: true, ... })` when "Skeletal Mesh" is checked and the file
is skinned (`SkeletalImportSupport.bSkinnedGltf` is set by AnimationContent.ts). Reimport re-reads bounds / counts / slots and
merges new bones.

## Editors
- Skeletal Mesh / Skeleton: Skeleton Tree (bones + sockets, search, "+ Socket", right-click Add / Delete Socket, Delete key),
  selection details (bone info; socket name / bone / relative transform edits, one asset transaction each), viewport with a
  2D bone overlay (Bones toggle; click near a joint picks it), Details.
- Animation (sequence / montage): viewport playing the asset on `Skeleton.GetPreviewMesh()`, transport (to front, step, play /
  pause, step, to end, Loop, speed 0.1×–2×), timeline ruler (scrub), Sections lane (montages), Notifies lane (double-click or
  right-click to add, drag to move, right-click / Delete to remove), Details.
- Blend Space (1D / 2D): grid (drag samples, snap to grid when the axis asks, right-click delete, drop Anim Sequences from the
  Content Browser or click them in the list to add at the preview point), green preview point dragged with LMB, sample weights
  shown, viewport playing the blend, Details.
- Thumbnails: skeletal meshes / skeletons (preview mesh), animations (preview mesh posed at 30 % of the asset, payloads awaited
  through the thumbnail renderer's `Prepare`).
- Level drops: a Skeletal Mesh → `ASkeletalMeshActor`; an animation → `ASkeletalMeshActor` with the skeleton's preview mesh
  playing it ("Use Animation Asset").

## Templates
ThirdPerson and TopDown use `/Game/Characters/Bot` (procedural, CC0, generated by `templates/.generator/Character.ts`: 22 bones,
~1.5k triangles, Idle / Walk / Run / Jump_Start / Jump_Loop / Jump_End at 30 fps, footstep notifies on Walk / Run) animated by the
`ABP_Bot` Animation Blueprint (`Characters/Bot/Animations`, generated by `templates/.generator/AnimBlueprintSamples.ts`: Event Graph
reads Velocity / GroundSpeed / ShouldMove / IsFalling from the Character Movement; Locomotion machine = blend space by GroundSpeed ⇄
JumpStart → JumpLoop → JumpEnd → Slot 'DefaultSlot'), loaded with `LoadClass(UAnimInstance, '/Game/.../ABP_Bot')`. The code-built
equivalents stay in Source as examples (`UThirdPersonAnimInstance`, `UTopDownAnimInstance`). FirstPerson has no visible body.
ThirdPerson's ABP_Bot also (generator `templates/.generator/LinkedLayerSamples.ts`, options of `MakeBotAnimBlueprint`): implements
`Animations/Layers/ALI_BotItemLayers` (layer UpperBody, input InPose) with its UpperBody layer after the aim offset (own layer =
pass-through); `ABP_Bot_RifleLayers` (Layered blend per bone from Spine of the input with a Sequence Evaluator scrubbing the generated
`A_Bot_RifleAim` — spine chain shares + two-bone IK to the rifle grips, −45° → +45° over 1 s — by AimPitch from the pawn's control
rotation) / `ABP_Bot_UnarmedLayers`, both blending in over 0.25 s: `AThirdPersonCharacter.EquipRifle` / R / gamepad right shoulder
(+ a box rifle prop on Weapon_R). Locomotion machine: global alias → Ragdoll (Pose Snapshot 'Ragdoll') while `bRagdoll` → GetUp
(generated `A_Bot_GetUp`, squat → Idle) → Locomotion: a Hit Reaction Dummy punched while it still reacts is knocked down
(`KnockDown`: every body simulates), lies `GetUpDelay` then `GetUp` (capsule under the pelvis, snapshot saved + root re-based, bodies
kinematic) — 0.3 cm pelvis jump on the first animated frame (`anim-layers-template.test.ts`).

## Skeletal controls / IK — `AnimNodesSkeletalControl.ts`
- Component-space evaluation = UE's FCSPose: `Local` always valid, component-space transforms computed lazily; a control
  writes target CS transforms of a few bones (`FBoneTransforms`, sorted parents first, blended by Alpha) and
  `SetComponentSpaceTransform` rewrites the bone's local transform and invalidates its descendants. Nodes implementing
  `EvaluateComponentSpace` chain on one pose owned by the Component To Local node (`FAnimNode_ConvertComponentToLocalSpace`);
  a local node wired to a CS input is converted implicitly (`EvaluateComponentSpaceInput`), a control evaluated as a local
  pose converts on its own.
- AnimBP: CS pose pins are `COMPONENT_POSE_PIN_TYPE` (`ComponentSpacePoseLink`, light blue); `IsPosePinType` is true for both,
  `IsComponentSpacePosePinType` for CS. The schema inserts AnimGraphNode_LocalToComponentSpace / ComponentToLocalSpace when a
  local ↔ CS link is made (the compiler errors on direct mismatched links, like UE).
- **Node formats (contract)**: `AnimGraphNode_TwoBoneIK` (pins ComponentPose, EffectorLocation, JointTargetLocation, Alpha;
  Data IKBone, EffectorLocationSpace `BCS_*`, EffectorSpaceBoneName, JointTargetLocationSpace, JointTargetSpaceBoneName,
  bAllowStretching, StartStretchRatio, MaxStretchScale, bTakeRotationFromEffectorSpace, bMaintainEffectorRelRot, bAllowTwist,
  TwistAxis `{X,Y,Z,bInLocalSpace}`), `AnimGraphNode_Fabrik` / `AnimGraphNode_CCDIK` (EffectorLocation; Data TipBone, RootBone,
  space / bone, Precision, MaxIterations, EffectorRotationSource `BRS_*` / bStartFromTail, bEnableRotationLimit, RotationLimit),
  `AnimGraphNode_LookAt` (LookAtLocation; Data BoneToModify, LookAtBone, LookAtLocationSpace, LookAt_Axis, bUseLookUpAxis,
  LookUp_Axis, LookAtClamp, InterpolationType / Time / TriggerThreashold), `AnimGraphNode_ModifyBone` (Translation, Rotation
  (rotator), Scale; Data BoneToModify, Translation / Rotation / ScaleMode `BMM_*` and …Space), `AnimGraphNode_CopyBone` (Data
  SourceBone, TargetBone, bCopyTranslation / Rotation / Scale, ControlSpace), `AnimGraphNode_FootPlacement` (Alpha; Data
  PelvisBone, Feet: string[], TraceStartHeight, TraceEndDepth, TraceChannel, MaxPelvisOffset, MaxFootLift, bAlignToGround,
  MaxFootAlignAngle, InterpolationSpeed). Missing Data keys take the spec default (`GetAnimNodeProperty`).
- Foot Placement: per leg a vertical trace at the foot's XY between mesh origin + TraceStartHeight and − TraceEndDepth (owner
  ignored, any physics provider); ground offset = hitZ − originZ + FootHeight·(1/Nz − 1) (sole plane through the hit on slopes;
  FootHeight = the foot bone's reference CS height); pelvis down by the lowest offset (≤ 0, clamped, × Alpha); two-bone IK per
  leg to animated foot + offset (pole = the animated knee plane); foot rotated up → normal (clamped). Offsets / normals
  interpolate (InterpolationSpeed). Traces cost (Rapier's JS wrappers allocate per ray): a leg re-traces at most every
  `TraceInterval` updates (2, legs staggered) and only when its foot / the mesh moved > `TraceSkipDistance`; between traces the
  last hit's plane is extrapolated. No physics scene (editor previews) = no effect.
- ABP_Bot: Slot → AimOffset Player (AO_Bot by AimYaw / AimPitch, Alpha = MapRangeClamped(GroundSpeed 0…300 → 1…0)) → Local To
  Component → Foot Placement (Hips, Foot_L / Foot_R, Alpha 0 while falling) → Component To Local.

## Additive animations, aim offsets, sync groups
- **Sequence properties (contract, defaults not written)**: `AdditiveAnimType` (`AAT_None` / `AAT_LocalSpaceBase` /
  `AAT_RotationOffsetMeshSpace`), `RefPoseType` (`ABPT_RefPose` / `ABPT_AnimScaled` / `ABPT_AnimFrame` / `ABPT_LocalAnimFrame`),
  `RefPoseSeq`, `RefFrameIndex`, `AuthoredSyncMarkers[{ MarkerName, Time, TrackIndex }]`. Additive sequences return deltas
  from `GetBonePose` (identity for untouched bones): baked once per keys / base keys / settings / skeleton into all-bone tracks
  (`GetAdditiveAnimData`); local: T−Tb, R·Rb⁻¹, S/Sb; mesh: component-space rotation deltas. Single-node previews apply them on
  the base pose.
- `UAimOffsetBlendSpace` / `UAimOffsetBlendSpace1D` (classes `AimOffsetBlendSpace(1D)`, Yaw −180…180 / Pitch −90…90 axes by
  default): blend spaces of Mesh Space additive samples; `AnimGraphNode_RotationOffsetBlendSpace` (BasePose, BlendSpace, X, Y,
  Alpha, PlayRate, bLoop) and `AnimGraphNode_ApplyMeshSpaceAdditive` (Base, Additive, Alpha).
- Sync groups: Sequence / Blend Space / AimOffset players with Data `GroupName` (+ `GroupRole`: CanBeLeader, AlwaysLeader,
  AlwaysFollower…) register during the update instead of advancing; after `RootNode.Update` the instance ticks each group:
  leader = highest weight (AlwaysLeader first), followers are placed at the leader's phase — between the markers of the same
  names around the leader's time (closest occurrence), else normalized time. Followers fire notifies / root motion of the
  range they crossed. Blend space samples still share one normalized time.

## Retargeting **(contract)** — `Retargeting.ts`, `editor/content/retarget/`
- `IKRigDefinition` asset: `PreviewSkeletalMesh`, `RetargetRoot` (bone name), `RetargetChains[{ ChainName, StartBone, EndBone,
  IKGoalName }]`; `AutoCreateRetargetChains()` names chains Spine / Head / LeftArm / RightArm / LeftLeg / RightLeg (legs get IK
  goals) from bone names (`SideOf`).
- `IKRetargeter` asset: `SourceIKRigAsset`, `TargetIKRigAsset`, `ChainSettings[{ TargetChain, SourceChain, RotationMode
  (Interpolated / OneToOne / OneToOneReversed / None), bEnableIK }]`, `SourceRetargetPose` / `TargetRetargetPose` (`{ PoseName,
  RootTranslationOffset, BoneRotationOffsets[{ BoneName, Rotation (rotator) }] }`, local q' = q · offset), `ScaleHorizontal` /
  `ScaleVertical`.
- `FIKRetargetProcessor`: root = target retarget root + source root offset × (target / source root height); chain bone at
  normalized length t takes the source chain's CS rotation delta (slerped) × its retarget pose rotation, positions follow the
  target's bone lengths, other bones keep their retarget-pose local transforms; IK chains (≥ 3 bones) put the end bone at
  target root + (source end − source root) × scale (two-bone IK, end keeps its FK rotation). Allocation-free per frame.
- `AnimGraphNode_RetargetPoseFromMesh` (IKRetargeterAsset, bUseAttachedParent; Data SourceMeshComponentTag) /
  `FAnimNode_RetargetPoseFromMesh`; `RetargetAnimSequence` + the editor's Export Selected Animations (`<Anim>_<TargetSkeleton>` +
  `.uanim` in `<retargeter folder>/RetargetedAnimations`, notifies / sync markers / loop copied).
- `USkeleton.CompatibleSkeletons` (asset refs) + `IsCompatibleForEditor`: same-name skeletons share animations (sampled by bone
  name); pickers / Asset Browsers list them.

## Motion Matching (Pose Search) **(contract)** — `PoseSearch.ts`, `PoseSearchTrajectory.ts`, `PoseSearchNodes.ts`
UE 5.4's PoseSearch plugin, lite. Feature space = the mesh component space of the ROOT at the sampled time (root-locked
root-motion sequences): everything is relative to "now".
- **`PoseSearchSchema`** asset: `Skeleton`, `SampleRate` (30), `Trajectory: { Weight, Samples[{ Offset (s), Flags, Weight }] }`
  (UE's EPoseSearchTrajectoryFlags bits: Velocity 1, Position 2, VelocityDirection 4, FacingDirection 8, the XY variants 16 / 32 /
  64 / 128; default samples −0.4 PositionXY, 0 VelocityXY + FacingXY, +0.35 / +0.7 / +1 PositionXY + FacingXY), `Pose: { Weight,
  SampledBones[{ BoneName, Flags (Velocity 1, Position 2), Weight }] }`, `DataPreprocessor` (Normalize / NormalizeOnlyByDeviation /
  None). UE keeps channels as instanced UObjects; here they are two structs (same names inside). `GetLayout()` = feature groups
  (trajectory dims first: `TrajectoryDim`, then bones). The trajectory should outweigh the pose (`Pose.Weight` 0.3 in PSS_Bot):
  with equal weights the feet's velocities keep an idle character idle when the trajectory says "walk" unless the database has
  start clips matching both.
- **`PoseSearchDatabase`** asset: `Schema`, `AnimationAssets[{ AnimAsset (sequence, root motion), bEnabled, SamplingRange
  (FFloatInterval, 0/0 = all) }]`, `PoseSearchMode` (BruteForce / PCAKDTree + `NumberOfPrincipalComponents`,
  `KDTreeQueryNumNeighbors`), `ContinuingPoseCostBias` (−0.05), `BaseCostBias`, `LoopingCostBias` (−0.005). Mirroring and
  tags are not implemented.
- **Index** (`GetSearchIndex()`, never saved): built when every enabled sequence is loaded, cached by the versions of the db /
  schema / skeleton / sequences (compared in place, no allocation). Per pose (every 1/SampleRate s; loops don't sample their
  closing frame): `ExtractPoseSearchFeatures` with `FPoseSearchAssetSampler` — root relative transforms from the root TRACK
  (`Lock · Root(t)⁻¹Root(τ) · Lock⁻¹`; loops accumulate whole-cycle deltas, non-looping clips extrapolate the boundary velocity),
  facing = the delta rotation's X axis, velocities by central differences (h = 1/SampleRate), bone positions from the root-locked
  CS pose, bone velocities in the root(t) frame with root motion included (a planted foot ≈ 0). Normalization: mean per dim,
  one deviation per feature group (min 0.01), scale √weight / deviation. PCA KD Tree: covariance → cyclic Jacobi eigenvectors,
  K components, median-split KD-tree (leaf 8), k-NN by an explicit stack (no allocation), candidates re-ranked with the exact cost.
- **Search** (`Search(Index, Query, Out, ContinuingPoseIdx)`): cost = squared distance of normalized vectors + pose bias; the
  continuing pose gets ContinuingPoseCostBias and wins ties. Deterministic (`tests/pose-search.test.ts`).
- **Trajectory**: `FPoseSearchQueryTrajectory` (samples `{ Facing (mesh world rotation), Position (mesh world), AccumulatedSeconds }`,
  `GetSampleAtTime`), `FPoseSearchTrajectoryGenerator` (history ring at HistorySamplesPerSecond, prediction at
  PredictionSamplesPerSecond simulating the CMC: CalcVelocity-like friction towards the input acceleration, max speed, braking
  (friction × BrakingFrictionFactor + deceleration), yaw towards the velocity at RotationRate or the control yaw; duck-typed, reads
  `CMC.Acceleration`), `UCharacterTrajectoryComponent` (UE MotionTrajectory plugin: ticks TG_PrePhysics priority 15 = after the
  movement, before the mesh). The prediction follows the CURRENT input: turn clips match when the input direction changes.
- **`FAnimNode_MotionMatching`**: Database, BlendTime (0.2), MaxActiveBlends (4), SearchThrottleTime (0), PoseJumpThresholdTime
  (0.4), bShouldSearch, PlayRate; blend stack (newest grows linearly over BlendTime, older ones share the rest, zero-weight ones
  dropped); query = trajectory part (`BuildTrajectoryQuery`: samples → mesh space now) + the continuing pose's normalized row;
  root motion of the entries reported weighted (`RootMotionFromEverything` drives the capsule), notifies of the newest entry;
  `State` (CurrentSequence / Time / PoseIdx, costs, SearchCount, JumpCount, LastSearchMicros, AverageSearchMicros).
  **AnimBP node** `AnimGraphNode_MotionMatching`: pins `Database` (object PoseSearchDatabase), `BlendTime`; Data MaxActiveBlends,
  SearchThrottleTime, PoseJumpThresholdTime, bShouldSearch, PlayRate.
- **Editor** (`content/posesearch`): + Add ▸ Animation ▸ Pose Search Schema (Details editor) / Database (editor: animations list,
  Add Animation…, Remove, Build Index + stats, preview of the selected sequence, Search Preview of its pose; `window.__psd`).
- **Sample** (ThirdPerson, generator `templates/.generator/MotionMatchingSamples.ts`): `MM_*` clips baked from the Bot's in-place
  Idle / Walk / Run (pose blends + an integrated root track: loops 0 / 150 / 300 / 450 cm/s, starts / stops, ±90°/s turns), PSS_Bot
  (feet pos + vel, hips vel), PSD_Bot_Locomotion (12 clips, 598 poses × 33 dims), ABP_Bot_MotionMatching, BP_AICharacter_MM placed
  in the map; console `UseMotionMatching 1` on the player.
- **Cost** (Node, this machine): 598 poses brute force ≈ 40 µs / search; 1 980 poses × 30 dims: 95 µs brute force, 7 µs PCA KD-tree
  (K 6, 32 neighbours), index build 18 ms (+30 ms PCA / tree); 10 MM characters walking: 1.5 ms per world tick in total
  (movement + animation + search, 14.5 µs per search).
- **Packaged ThirdPerson** (`scripts/e2e/anim/anim-game.mjs`, real GPU; web 9.47 MB, Playable AppLovin 3.37 MB): desktop idle
  226 fps (World.Tick 0.52 ms), the player on motion matching 283 fps (0.70 ms), both dummies reacting 345 fps (0.67 ms), MM search
  ≈ 40 µs; emulated phone (CPU ×4) idle 71 fps (5.2 ms), player MM 80 fps (4.8 ms), dummies reacting 74 fps (6.1 ms), MM search
  ≈ 130 µs. Playable: phone 71 / 73 / 71 fps.

## Limits / later
Animation Blueprint extras still missing: Anim Node Functions (On Update bindings — pins bound to variables instead), layer function
parameters other than input poses, inertialization (relinks cross-fade), linked layers in child Blueprints overriding interface layers
partially, GetLinkedAnimLayerInstancesByGroup, custom transition blend graphs, notify events in the Event Graph, property access, pose watch;
IK Rig solvers (Full Body IK) and retarget pose auto-align; Foot
Placement is a simplified UE5 Foot Placement (no foot locking / plant prediction); imported LODs (generated ones only, see Renderer); animation compression (raw
keys, constant channels collapsed); morph target curves of clips are stored but not applied automatically.
