# Networking (UE-style replication) — `packages/net` (`@undot/net`) + core declarations

UE's model, UE names: a server owns the truth (listen server = a player hosts, dedicated server = Node, no rendering);
clients get replicated actors / properties and call RPCs. Clean-room: implemented from UE's documented behaviour.

## 0. Tick order audit (ROADMAP item 19 prerequisite)
What runs in what order inside `UWorld.Tick(dt)` (core/Engine/World.ts), and what is deterministic:
1. **`NetDriver.TickDispatch`** — received packets are processed first (properties, RepNotifies, RPCs, spawns /
   destroys), before anything ticks. Also runs before the client's world has begun play (only dispatch / flush happen).
2. Tick groups `TG_PrePhysics` → physics step → `TG_DuringPhysics` → `TG_PostPhysics` → timers → `TG_PostUpdateWork`.
   Inside a group: stable sort by `FTickFunction.Priority` (player controllers −10 first: input + control rotation;
   movement components +10), ties in **registration order** = BeginPlay order = level actor order, then spawn order.
   Functions registered while a group runs tick from the next frame; unregistered ones leave holes (no reordering).
   Timers fire in insertion order. → Deterministic for a given sequence of spawns / inputs / dt.
3. `GameFramework.PostTick` (camera managers of every player controller — the server uses them for relevancy view
   points — audio listener), level streaming.
4. **`NetDriver.TickFlush`** — the server replicates actors (after gameplay and cameras updated) and sends RPCs queued
   this frame; clients send their Server RPCs / moves; pings.
Non-deterministic inputs: variable `dt` per machine, `Math.random`, physics sub-stepping of variable frames, overlap
event order of the physics provider. Networking therefore does **not** rely on lockstep determinism: the server is
authoritative, clients are corrected (character moves: `ServerMove` checks + `ClientAdjustPosition`).
RPCs are written immediately when called (they reach the peer before this frame's property updates, like UE).

## 1. Where things live
- **core** declares the API only (zero cost when stripped): `Engine/NetTypes.ts` (ENetRole, ENetMode, ENetDormancy,
  ELifetimeCondition, FLifetimeProperty, `DOREPLIFETIME*`, `FNetDriverInterface`), interface merges on `AActor`,
  `UActorComponent`, `UWorld` (Actor.ts / ActorComponent.ts / World.ts: `bReplicates`, `HasAuthority()`, `NetDriver`...),
  `UPROPERTY` options `Replicated` / `ReplicatedUsing`, `UFUNCTION` options `Server` / `Client` / `NetMulticast` /
  `Reliable` / `Unreliable` / `WithValidation`, `UClass._OnClassReady` (RPC wrapping hook), `UWorld.Tick` calls the
  driver. Core semantics changed for UE parity: `AController.IsLocalController()` (standalone: always true),
  `APawn.IsLocallyControlled()` = controller is local (AI included); actors spawned during `StartPlay` (game mode,
  game state, players) are transient.
- **`@undot/net`** implements it: `EngineNet.ts` (prototype methods, late "Replication" UPROPERTYs with UE defaults —
  pawns / controllers / player & game states replicate, `PlayerState` NetUpdateFrequency 1, `AInfo` 10 —, engine
  replicated members, engine RPCs, client possession, Blueprint metadata), `NetDriver.ts` (UNetDriver,
  UNetConnection, FActorChannel, NetGUIDs, RPC routing + thunks), `Replication.ts` (FRepLayout, conditions),
  `CharacterMovementNet.ts`, `Transport.ts` (loopback, WebSocket client, emulation), `NetSession.ts` (connect /
  start server helpers, console), `BlueprintNet.ts` (Switch Has Authority node), `NetArchive.ts` (wire values).
- runtime `NetGame.ts`: the packaged game's net host (`?connect=`, `open <address>`, travel, failures).

## 2. API (UE names)
Actor: `bReplicates`, `bReplicateMovement`, `bAlwaysRelevant`, `bOnlyRelevantToOwner`, `bNetUseOwnerRelevancy`,
`bNetLoadOnClient`, `NetUpdateFrequency`, `NetCullDistanceSquared`, `NetDormancy`, `GetLocalRole/GetRemoteRole`,
`HasAuthority`, `GetNetMode`, `SetReplicates`, `SetReplicateMovement`, `SetAutonomousProxy`, `GetLifetimeReplicatedProps`,
`PreReplication`, `OnRep_ReplicatedMovement`, `PostNetInit`, `ForceNetUpdate`, `SetNetDormancy`, `FlushNetDormancy`,
`IsNetRelevantFor` (UE's default rules), `GetNetOwner`, `GetNetConnection`, `TearOff`. Component: `SetIsReplicated(ByDefault)`,
`GetOwnerRole`. World: `GetNetMode`, `ServerTravel`. GameMode: `PreLogin(Options, Address, UniqueId) → error|''`,
`Login` names the player from `?Name=`, `PostLogin`, `Logout`. PlayerController: `NetConnection`, `ClientTravel`,
engine RPCs `ClientSetHUD`, `ClientSetRotation`, `ClientRestart`, `ServerUpdateControlRotation` (Undot: aim). KismetSystemLibrary:
`IsServer`, `IsDedicatedServer`, `IsStandalone`.
- Replicated properties: `@UPROPERTY({ Replicated: true })` / `{ ReplicatedUsing: 'OnRep_X' }` (OnRep receives the old
  value); conditions with `DOREPLIFETIME_CONDITION` in `GetLifetimeReplicatedProps` (a marked property that is not
  listed replicates with COND_None — UE would assert). Conditions: None, InitialOnly, OwnerOnly, SkipOwner,
  SimulatedOnly, AutonomousOnly, SimulatedOrPhysics, InitialOrOwner, Custom (`DOREPLIFETIME_ACTIVE_OVERRIDE`), Never.
- RPCs: `@UFUNCTION({ Server: true, Reliable: true, WithValidation: true })`; the method body (or
  `<Name>_Implementation` when defined) is the implementation, `<Name>_Validate` returning false kicks the caller.
  Routing like UE: Server RPC from the owning client → server (others dropped with "No owning connection"); Client
  RPC on the server → owning client (unowned / host-owned → runs on the server); NetMulticast on the server → server +
  every connection with the actor open (Reliable opens it for relevant connections); any RPC in standalone runs locally.
  Arguments: numbers, strings, bools, arrays, maps, registered structs (by name), classes (path), assets (ref),
  actors / components (NetGUID or level name).
- Engine replicated members (not UPROPERTYs, `RegisterNetProperty`): `AActor.bHidden`, `AController.Pawn/PlayerState`,
  `APawn.Controller/PlayerState/RemoteViewPitch`, `AGameStateBase._bReplicatedHasBegunPlay` (clients begin play when it
  arrives), `ACharacter.ReplicatedMovementMode/bIsCrouched`; PlayerState `PlayerName/Score/PlayerId/bIsSpectator`.

## 3. Driver behaviour
- Login: client `Hello(version, ?options)` → server `PreLogin` → `Welcome(map, time, destroyed level actors)` → client
  host loads the map (`FNetGameHost.LoadClientWorld`) → `Join` → `Login` (PC with `NetConnection`, autonomous) → `PostLogin`.
- Replication (server, TickFlush): per replicated actor per joined connection: relevancy (`IsNetRelevantFor` from the
  connection's camera view point, owners always), NetUpdateFrequency (new connections open at once), dormancy
  (DormantAll: no updates until `FlushNetDormancy`; Initial level actors open no channel), channel shadow state →
  only changed values (`ValuesEqual`), role per connection (AutonomousProxy only for the owner), owner changes,
  movement (`ReplicatedMovement`, COND_SimulatedOrPhysics, unreliable while changing + a final reliable copy).
  Channels close (no destroy) after `RelevantTimeout` (5 s) of irrelevance; spawned copies are destroyed on clients then.
- References: level actors by key (`GetActorKey`), others by NetGUID; values read before their actor arrived are
  re-applied when it does (UE's unmapped GUIDs). Level actors with `bReplicates` are simulated proxies on clients;
  `bNetLoadOnClient=false` ones are destroyed at load and spawned by replication.
- Disconnect: server destroys the player's pawn, `GameMode.Logout`, destroys the controller; clients get
  `OnNetworkFailure` (game: back to the default map with a message).

## 3a. Character movement (CharacterMovementNet.ts — UE's CMC networking)
- Autonomous proxy: `ClientPredictedTick` reads the pending input vector / jump / crouch, runs the normal tick
  (prediction), stores an `FSavedMove` (time stamp, dt, input, control rotation, end location) and sends
  `ServerMove(TimeStamp, Dt, Input, ControlPitch, ControlYaw, Flags, End)` (unreliable, one per frame).
- Server: `ServerMove` re-simulates through the component's own (unwrapped) tick with the input injected into the pawn's
  input vector — the same code as the client, so unobstructed moves agree exactly; error > `MaxClientPositionError` (5 cm)
  → `ClientAdjustPosition` (reliable, ≤ 10 / s), else the move is acknowledged (`ClientAckGoodMove`, unreliable, ≤ 10 / s).
  Late (older time stamp) moves are dropped; move time is bounded by real time + 0.25 s (speed hack guard). The server's
  own tick does not move remote players' characters.
- Correction: the client takes the server state, drops acknowledged moves and replays the rest (`SavedMoves`).
  `NumCorrections` counts them. Autonomous proxies snap (like UE without listen-server smoothing).
- Simulated proxies: `ReplicatedMovement` + `ReplicatedMovementMode` + `bIsCrouched`; the capsule snaps, the mesh keeps a
  world offset decaying over `NetworkSimulatedSmoothLocationTime` (0.1 s; > 140 cm = teleport, not smoothed) — visuals
  must hang from the character's Mesh (samples/NetArena attaches its body to it); between updates the capsule is
  extrapolated along the replicated velocity for `NetworkMaxExtrapolationTime` (0.25 s).
- Not done: move combining / compression, root motion over the network, based movement (platforms) corrections,
  `bServerAcceptClientAuthoritativePosition`, network smoothing on listen servers.

## 4. Wire format
Packet = 1 byte (1 reliable / 0 unreliable) + messages `[u8 type][payload]` (NetArchive: LEB128 varints, f32/f64,
UTF-8 strings, tagged JSON-like values). Types: Hello, Welcome, Failure, Join, Open, Update, Close, CloseStatic, RPC,
Movement, Travel, Ping, Pong. Property values travel in their PropertyIO JSON form (ref context rewrites actors).
Packets split at 48 KB. Protocol version `NET_PROTOCOL_VERSION`.

## 5. Build stripping
`virtual:undot/net` exports `NetGame` (runtime NetGame.ts → @undot/net) when buildPlan `NET_USAGE_RE` matches shipped
levels / assets / Config / Source, else `NetGame = null`; Project Settings ▸ Networking ▸ Networking in Packaged Game
(`[/Script/Engine.NetworkSettings] PackagedGameNetworking=Auto|Always|Never`). Every API name @undot/net installs on
engine classes must be in `NET_USAGE_RE`. Measured (Blank web build): +751 B raw / +194 B gzip for the core
declarations and hooks (ThirdPerson +751 B / +217 B gzip); Playable AppLovin +267 B. A networked game pays
+71.9 KB raw / +22.3 KB gzip (samples/NetArena web build, Auto vs Never).

## 5a. Transports, dedicated server
- `FLoopbackListener` (`loopback://name`, PIE / tests), `FWebSocketTransport` (browser / Node client), Node
  `FWebSocketListener` (`@undot/net/node`: HTTP server — WebSocket upgrades = connections, `/signal` = WebRTC signaling
  rooms, optional static folder = the web client). Addresses: `127.0.0.1:7777`, `ws://…`, `loopback://…`, `webrtc://…`
  (`IsServerAddress`, `ParseServerURL`, default port 7777).
- `UDedicatedServer` (`packages/net/src/node/DedicatedServer.ts`): GConfig, registry, physics / navigation ready, map
  loaded (sub-levels and payloads through a `fetch` that reads the file root), `StartServer(NM_DedicatedServer)`,
  `StartPlay({ bSpawnPlayer: false })`, fixed-rate ticks (60 Hz, `--tickrate`), stdin console, `ServerTravel` keeps the
  socket and notifies clients (they reconnect).
- Build target `server` (built-in, runtime/vite/buildTargets.ts + serverBundle.ts): web client into `Client/` + one
  bundled `server.mjs` (esbuild, platform node, physics backend / navigation as the plan says, game Source registered).
  `node server.mjs [--port 7777] [--map X] [--no-static]`; players open `http://host:7777/?connect=host:7777[&name=Bob]`.
- `node scripts/undot.mjs server <project> [--port] [--map] [--static dir|none]` (runtime/vite/serverDev.ts): same
  server on the project's own files (registry scanned at start, `Intermediate/Server/server-dev.mjs`).

## 6. Limitations / differences
No bandwidth limit / priority queue, no replication graph, no seamless travel (ServerTravel = clients reconnect),
no replicated sub-objects other than components present on both sides, attachment replication not done, DefaultPawn's
floating movement is not networked (use characters), no push model (every replicated property is compared), no
replays.
