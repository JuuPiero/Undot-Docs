# Gameplay framework, input and audio (`@undot/core`)

Files: `packages/core/src/GameFramework/*`, `packages/core/src/Input/*`, `packages/core/src/Audio/*`,
`packages/runtime/src/AudioDevice.ts`. Tests: `packages/core/tests/framework.test.ts`, `input.test.ts` (Node, no DOM).
Everything is UE-named and follows UE's flow; differences are listed at the end.

## 1. Play flow (`FrameworkHooks.ts` installs `UWorld.GameFramework`)

`World.StartPlay({ GameInstance?, bSpawnPlayer? })` (kernel) → physics scene → hooks:
1. **InitGame**: the game instance (`Options.GameInstance` or a new `UGameInstance`, `World._GameInstance`), the game
   mode class = `AWorldSettings.DefaultGameMode` ("GameMode Override") → `GConfig [/Script/EngineSettings.GameMapsSettings]
   GlobalDefaultGameMode` (class path, Blueprint ref `/Game/BP/BP_GM.BP_GM_C`, or `Class'…'` form) → `AGameModeBase`.
   The game mode is spawned (transient); its `PreInitializeComponents` spawns the game state; then `InitGame(MapName, Options)`.
2. **SpawnPlayActor** (skipped with `bSpawnPlayer: false` = Simulate): `ULocalPlayer` 0 → `GameMode.Login` (spawns
   `PlayerControllerClass`, pushes it to `World.PlayerControllerList`, `PC.SetPlayer` → `InitInputSystem` (UEnhancedPlayerInput,
   `PC_InputComponent0`, DefaultMappingContexts from DefaultInput.ini), the controller's `PostInitializeComponents` spawned
   its PlayerState + PlayerCameraManager) → a level pawn with `AutoPossessPlayer = Player0` is possessed → `PostLogin`
   (HUD via `ClientSetHUD(HUDClass)`, `HandleStartingNewPlayer` → `RestartPlayer` → `FindPlayerStart` (tag match, else
   first untagged `APlayerStart`) → `SpawnDefaultPawnAtTransform` (start location, start yaw only) → `Possess` →
   `ClientSetRotation` → `SetPlayerDefaults`).
3. `World.BeginPlay()` → `GameMode.StartPlay()` → `GameState.HandleBeginPlay()` → `World._NotifyBeginPlay()` (every actor).
4. Every frame `World.Tick`: TG_PrePhysics (player controllers first, `Priority -10`: input + rotation; pawns; movement
   components `+10`) → physics → TG_PostPhysics (spring arms) → timers → TG_PostUpdateWork → **PostTick**: every player
   camera manager `UpdateCamera(dt)`, audio listener = first player's camera.
5. `World.EndPlay()` → hooks.EndPlay clears controllers / game mode / game state references.

Possession: `AController.Possess(Pawn)` → `OnPossess` → `Pawn.PossessedBy`, control rotation = pawn rotation, `Pawn.Restart`;
`APlayerController.OnPossess` also sets the view target and calls `Pawn.PawnClientRestart` (creates
`PawnInputComponent0` of `OverrideInputComponentClass ?? UEnhancedInputComponent`, then `SetupPlayerInputComponent`).
Destroying a pawn unpossesses it (APawn.EndPlay).

## 2. Input

### Host contract (game player / editor PIE viewport)
Per **DOM event** (only while `PC._WantsGameInput()`):
| Event | Call |
|---|---|
| keydown (not repeat) / keyup | `PC.InputKey(FKeyFromDOMCode(e.code), IE_Pressed / IE_Released)`; key repeat → `IE_Repeat` |
| mousedown / mouseup | `PC.InputKey(FKeyFromDOMMouseButton(e.button), IE_Pressed / IE_Released)`; dblclick → `IE_DoubleClick` |
| mousemove | `PC.InputAxis(EKeys.MouseX, e.movementX)`, `PC.InputAxis(EKeys.MouseY, -e.movementY)` (**raw pixels, Y up**), `PC._SetMousePosition(offsetX, offsetY)` |
| wheel | `PC.InputAxis(EKeys.MouseWheelAxis, -Math.sign(e.deltaY))` and `InputKey(MouseScrollUp/Down, IE_Pressed)` + `IE_Released` |
| gamepad (poll each frame) | `FGamepadInputRouter.Update(navigator.getGamepads(), ControllerId → PC)` (core Input/Gamepad.ts): buttons → `InputKey` on change; sticks (`GamepadStandardAxes`, Y negated) and trigger values (`GamepadTriggerAxes`) → `InputAxis` **only when they change** (the touch interface drives the same keys); `Gamepad_LeftStick_Up…` virtual buttons; connection events; runtime `Input/WebGamepads.ts` |
| touch (pointer events of fingers; the mouse with Use Mouse for Touch) | offered first to `PC.VirtualJoystick.OnTouchStarted / Moved / Ended`; otherwise `PC.InputTouch(Finger, ETouchType.Began / Moved / Ended, LocationPx)` (finger = lowest free 0..9); compatibility mouse events after a finger are ignored; runtime `Input/ViewportTouchInput.ts` |
| each frame before the world ticks | `PC.VirtualJoystick.Layout(W, H, safe insets)` + `Tick(dt, PC)` (stick values → `InputAxis`, buttons → `InputKey`); `PC.CreateTouchInterface()` once the touch UI should show |
| blur / visibility hidden | `PC.FlushPressedKeys()` |
| resize | `PC._SetViewportSize(cssWidth, cssHeight)` |
| click on the viewport | if `PC.ShouldLockMouseToViewport()` → `canvas.requestPointerLock()`; release it when it turns false (`bShowMouseCursor`, `SetInputMode`) |

Events are buffered and processed at the controller's next tick (`ProcessPlayerInput`), so feed them any time.

### Evaluation (`Input/PlayerInput.ts`)
`UPlayerInput.ProcessInputStack(Stack, dt, bPaused)`: snapshot (pending → frame: pressed / released / repeat counts,
mouse deltas summed then reset, analog positions kept), AxisConfig processing (MouseX / MouseY sensitivity **0.07**,
stick dead zone 0.25 — UE's defaults; overridable with `+AxisConfig=(AxisKeyName="MouseX",AxisProperties=(Sensitivity=0.1))`),
Enhanced Input evaluation, then the input stack from the top: Enhanced bindings, legacy bindings; `bBlockInput` stops.
Stack = pawn's input component (bottom), then components pushed on the controller (`PushInputComponent`, by `Priority`;
the controller's own input component is pushed at InitInputSystem).

**Enhanced Input**: contexts by priority (high first); a mapped key of an action with `bConsumeInput` is hidden from
lower-priority contexts. Per mapping: key value (bool 0/1, 1D, 2D for `Mouse2D` / `Gamepad_Left2D`…) → mapping modifiers →
mapping triggers (none = "non-zero triggers"); per action: values combined (`TakeHighestAbsoluteValue` per component, or
`Cumulative`) → action modifiers → action triggers (if any: `min(mapping state, action state)` when mappings have triggers,
else the action state) → UE's transition table (None→Ongoing = Started, None→Triggered = Started+Triggered,
Ongoing→None = Canceled, Triggered→None = Completed, …). Bindings receive `(Value: FInputActionValue, Instance)`;
the value object is reused — copy it to keep it.
Triggers: Down, Pressed, Released, Hold (one-shot option), HoldAndRelease, Tap, Pulse. Modifiers: Negate, SwizzleAxis, Scalar,
DeadZone (Axial / Radial / UnscaledRadial), ScaleByDeltaTime, ResponseCurveExponential.
Touch: `Touch1..Touch10` are digital keys (Enhanced Input / action mappings); `UPlayerInput._Touch` (Input/Touch.ts) keeps finger
positions (`GetInputTouchState`), the frame's touch events for `BindTouch` bindings (IE_Pressed / IE_Released / IE_Repeat = moved)
and the pinch delta (`Gesture_Pinch`, Delta axis). With `bEnableTouchEvents` (default on) / `bEnableClickEvents` the controller
traces `CurrentClickTraceChannel` at the finger / cursor at its next input processing and calls the actor's
`NotifyActorOnInputTouchBegin / End` + `OnInputTouchBegin / End` (`NotifyActorOnClicked / OnReleased`). A finger lifted this
frame still counts for `GetHitResultUnderFinger` (a tap may start and end inside one slow frame).
Assets: `InputAction` / `InputMappingContext` (`.uasset.json`, instanced triggers / modifiers saved inline as
`{ "$class": "/Script/Engine.InputTriggerHold", … }`, keys saved by name).
Config (`DefaultInput.ini`):
```ini
[/Script/Engine.InputSettings]
bEnableLegacyInputScales=True            ; False → PC InputYawScale / InputPitchScale = 1 instead of 2.5 / -2.5
+ActionMappings=(ActionName="Jump",Key=SpaceBar)
+AxisMappings=(AxisName="MoveForward",Key=W,Scale=1.0)
[/Script/EnhancedInput.EnhancedInputDeveloperSettings]
+DefaultMappingContexts=(InputMappingContext="/Game/Input/IMC_Default",Priority=0)
```
Look convention = UE's: MouseY is positive when the mouse moves up; `AddPitchInput(v)` multiplies by `InputPitchScale` (−2.5),
so an IA_Look mapped to `Mouse2D` uses a **Negate (Y)** modifier exactly like UE's templates (mouse up → look up).
Mouse look speed = pixels × 0.07 × 2.5 ≈ 0.175°/px.

## 3. Rendering contract
- The view to render: `PC.PlayerCameraManager.GetCameraCacheView()` → `FMinimalViewInfo` (UE space: Location cm,
  Rotation, **horizontal** FOV degrees, ProjectionMode, OrthoWidth, AspectRatio / bConstrainAspectRatio). Updated in
  PostTick, i.e. after `World.Tick(dt)`; render after ticking.
- Screen fade: `PCM.FadeAmount` (0..1) with `PCM.FadeColor` — the host draws a full-screen quad.
- HUD: after rendering the scene, for each player controller `PC.MyHUD?._PostRender(CanvasImpl)` with a host
  implementation of `FCanvasImpl` (2D canvas over the game view, pixel coords top-left, linear colours), then
  `DrawOnScreenDebugMessages(CanvasImpl)` for `GEngine` messages and `GEngine.TickScreenMessages(RealDeltaSeconds)` once per frame.
- `FStatToggles.Has('fps' | 'unit')` (console `stat fps`) → the host draws its stats; `t.MaxFPS` console variable.
- Projection helpers (pure): `ProjectWorldToScreen(View, W, H, WorldPos, OutScreen, OutDepth?)`,
  `DeprojectScreenToWorld(View, W, H, X, Y, OutOrigin, OutDir)`; `PC.ProjectWorldLocationToScreen` /
  `DeprojectScreenPositionToWorld` / `GetHitResultUnderCursor` use them with the size from `_SetViewportSize`.

## 4. Session hooks the host installs
- `UGameInstance._TravelHandler = (MapRef, Options) => …` — `UGameplayStatics.OpenLevel` / console `open` (the host tears
  down the world, loads the map, calls `World.StartPlay({ GameInstance })` with the SAME game instance; `GI._SetWorld`).
- `UGameInstance._QuitHandler = () => …` — `QuitGame`, console `quit` / `exit` (PIE: stop playing).
- Audio: `GAudio.Device = new FWebAudioDevice()` (runtime) and `device.Unlock()` on the first user gesture; on PIE end
  `GAudio.Engine.StopAll()` + `GAudio.Device.StopAll()` (also resets runtime submix changes, activated reverbs, Audio Volumes).
  FrameworkHooks PostTick forwards the listener AND `SetListenerWorld(World, Pawn)` (occlusion traces). Sounds go through the audio engine (`GAudioEngine`, cues / attenuation /
  classes / mixes / concurrency — architecture.md §11); without a device they are silent but last their waves' Duration.
- Console line (editor Cmd box / `~`): `PC.ConsoleCommand(Line)` or `IConsoleManager.Get().ProcessUserConsoleInput(Line, World, PC)`;
  autocompletion: `GetAllConsoleObjectNames(Prefix, PC)`.

## 5. Classes (UE names)
Framework: `UGameInstance`, `ULocalPlayer`, `USubsystem` / `UGameInstanceSubsystem` / `ULocalPlayerSubsystem`, `AInfo`,
`AWorldSettings`, `AGameModeBase`, `AGameStateBase`, `APlayerState`, `AController`, `APlayerController`
(`FInputModeGameOnly / GameAndUI / UIOnly`), `APawn`, `ADefaultPawn` (`CollisionComponent0` sphere r35 `Pawn` profile,
`MovementComponent0` floating movement, `MeshComponent0` sphere mesh when `StaticMeshComponent` is registered,
DefaultPawn_* engine axis mappings), `ASpectatorPawn`, `APlayerStart` (`CollisionCapsule` r40 hh92), `ATargetPoint`,
`AHUD` + `UCanvas`, `APlayerCameraManager` (`FViewTargetTransitionParams`, blend functions, pitch limits, fades),
`UCameraComponent`, `ACameraActor` (`SceneComponent` + `CameraComponent`, AutoActivateForPlayer), `USpringArmComponent`
(socket `SpringEndpoint`, probe sweep on ECC_Camera when a physics scene exists, location / rotation lag), movement
components `UMovementComponent`, `UPawnMovementComponent`, `UFloatingPawnMovement`, `URotatingMovementComponent`,
`UProjectileMovementComponent`; statics `UGameplayStatics`, `UKismetSystemLibrary` (PrintString, traces with
`EDrawDebugTrace`), `IConsoleManager`. Audio: `USoundBase`, `USoundWave` (asset `SoundWave`), `UAudioComponent`,
`AAmbientSound` (`AudioComponent0`), `USoundCue` + `USoundNode*`, `USoundAttenuation`, `USoundClass`, `USoundMix`,
`USoundConcurrency`, `GAudio`, `GAudioEngine`, `FAudioDeviceInterface`; submixes / effects / Audio Volumes / occlusion (architecture.md §11
"Submixes"): `USoundSubmix`, `USubmixEffect*Preset`, `USourceEffect*Preset`, `USoundEffectSourcePresetChain`, `UReverbEffect`,
`AAudioVolume`, `UAudioMixerBlueprintLibrary`, `GSubmixRuntime`, `GetAudioSubmixSettings`.

## 6. Differences from UE / not done
- One local player per machine (split screen not done). Networking (replication, roles, RPCs, listen / dedicated servers, multiplayer
  PIE): [networking.md](networking.md) — `@undot/net` installs the API; the game framework parts (GameMode server-only, PreLogin /
  Login / PostLogin / Logout per connection, PlayerState / GameState replication, possession over the network) are there.
- No CheatManager, Matinee / camera shakes / camera modifiers, `UForceFeedbackEffect` assets (only `PlayDynamicForceFeedback`),
  Chorded / Combo triggers, player-mappable key settings, Flick / Rotate gestures, `EnableInput` on actors (use `PushInputComponent`),
  component-level click / touch events (`OnComponentClicked`), cursor-over events.
- Gamepads: a pad whose controller id has no local player drives the first player when there is exactly one (web: any pad works).
- `ACharacter` / `UCharacterMovementComponent` live in another module (physics-based walking).
- Subsystems are created lazily on first `GetSubsystem` (UE creates them at init). `UWorldSubsystem` = one per world (`World.GetSubsystem(Class)`, `OnWorldBeginPlay` for those alive at begin play, deinitialized by `CleanupWorld`).
- Game URL options: packaged games pass the page query (`?Level=3`, minus `map` / `nolock`) as the game mode's `OptionsString` (FWorldPlayOptions.Options → InitGame); read with `UGameplayStatics.ParseOption / HasOption / GetIntOption`. PIE passes none.
- World text: `UTextRenderComponent` / `ATextRenderActor` (UE names; faces +X, reads towards −Y, WorldSize = line height cm; drawn unlit / blended by render-playcanvas TextRenderProxy.ts from a canvas; `OutlineSize` / `OutlineColor` are an Undot extension for what UE does with a text material).
- Equal-magnitude conflicts in TakeHighestAbsoluteValue keep the first mapping's value (mapping order).
- KillZ is checked by movement components (like UE's CheckStillInWorld), not by a world scan.
- Spawn collision handling (`AdjustIfPossible…`) is not applied (pawns spawn exactly at the player start).
- Audio: cue timing uses the wall clock (Delay / Looping run while paused); no MetaSounds; submix limits in architecture.md §11.
