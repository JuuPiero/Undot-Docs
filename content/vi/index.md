---
title: Giới thiệu
description: Undot là game engine chạy trên web với concept, giao diện và API giống Unreal Engine 5.
---

# Undot

<p class="lead">Game engine chạy trên trình duyệt, được xây theo workflow và API của Unreal Engine 5. Viết gameplay bằng TypeScript, dựng level trên web, render bằng PlayCanvas và build thành game web tĩnh hoặc Playable Ad.</p>

Undot không dùng mã nguồn, logo, mesh, icon hay starter asset của Epic. Engine triển khai khái niệm tương đương UE5 bằng TypeScript, PlayCanvas và giao diện Slate-like riêng.

## Có gì trong Undot

| Mảng | Nội dung |
|---|---|
| Editor | Level Editor trên trình duyệt: Viewport, Outliner, Details, Place Actors, World Settings, Content Browser/Drawer, Undo History, Output Log, Project Settings và PIE. |
| Hệ tọa độ | UE: X forward, Y right, Z up, centimet, `FRotator(Pitch, Yaw, Roll)` theo độ. PlayCanvas được cô lập trong backend render. |
| Scripting | `AActor`, `UActorComponent`, `USceneComponent`, decorator `@UCLASS`, `@UPROPERTY`, `@UFUNCTION`, Live Coding và Gameplay Framework kiểu UE. |
| Gameplay | GameMode, GameState, Controller, Pawn, Character, Character Movement, Camera, Spring Arm, HUD, timers, traces và delegates. |
| Blueprint | Graph editor, components, Event Graph, Construction Script, function, variable, Event Dispatcher, macro, interface và Blueprint debugger. |
| Asset | `.uproject`, `.ini`, `.uasset.json`, `.umap.json`, GUID, UE package path, Static Mesh, Texture, Material, Blueprint, Data Table và Save Game. |
| Vật lý | Rapier 3D mặc định và physics Builtin thuần JS cho game không cần mô phỏng rigid body đầy đủ. |
| Render | Static mesh GLB/glTF, PBR, light, shadow, sky/height fog, Post Process Volume và mesh proxy. |
| Nội dung | Animation Blueprint, Sequencer, Niagara-style effects, AI/Navigation, Landscape, World Partition, UMG, Niagara và hệ phần mở rộng plugin. |
| Build | Web tĩnh, asset stripping theo tham chiếu, build target có thể mở rộng cho các nền tảng khác. |

## Bắt đầu từ đâu

<div class="cards">
  <a href="#/guide/bat-dau-nhanh"><strong>Bắt đầu nhanh</strong><span>Cài đặt, tạo project, mở editor và build lần đầu.</span></a>
  <a href="#/guide/blueprint-co-ban"><strong>Blueprint cơ bản</strong><span>Dựng logic bằng node, biến, sự kiện và Widget.</span></a>
  <a href="#/guide/lam-game-dau-tien"><strong>Làm game đầu tiên</strong><span>Xây màn Arena Run hoàn chỉnh bằng data, Timeline và AI.</span></a>
  <a href="#/guide/lam-playable-ad"><strong>Làm Playable Ad</strong><span>Dựng Coin Rush và đóng gói quảng cáo chơi được.</span></a>
  <a href="#/ai/architecture"><strong>Kiến trúc</strong><span>Cấu trúc repo, contract file, toạ độ, render và package.</span></a>
  <a href="#/ai/api/"><strong>API reference</strong><span>Danh mục public API được sinh từ TypeScript.</span></a>
</div>

## Ví dụ nhỏ

```ts Source/MyGame/MyActor.ts
import {
  AActor,
  FVector,
  UCLASS,
  UPROPERTY,
  UFUNCTION,
} from '@undot/core';

@UCLASS({ Blueprintable: true })
export class ASpinnerActor extends AActor {
  @UPROPERTY({ EditAnywhere: true, Category: 'Spin' })
  Speed = 90;

  override Tick(DeltaSeconds: number): void {
    super.Tick(DeltaSeconds);
    this.AddActorWorldRotation(
      new FVector(0, 0, this.Speed * DeltaSeconds),
      false,
    );
  }

  @UFUNCTION({ CallInEditor: true })
  ResetSpin(): void {
    this.SetActorRotation(new FVector(0, 0, 0));
  }
}
```

Lưu file trong `Source/` để kích hoạt Live Coding. Class mới xuất hiện trong Place Actors và có thể dùng trong Blueprint.

## Project mẫu

- **CoinRush**: playable ad điều khiển bằng ngón tay, HUD, end card, save state và build quảng cáo.
- **ArenaRun**: Third Person game với gem Data Table, cửa Timeline, Behavior Tree, Level Sequence và best time.

::: tip Tìm kiếm nhanh
Bấm <kbd>Ctrl</kbd> + <kbd>K</kbd> hoặc <kbd>/</kbd> để tìm API, component và chủ đề trong tài liệu.
:::
