# Làm game đầu tiên: Arena Run

Một màn chơi góc nhìn thứ ba dài 2–3 phút, xây trên template **Third Person**: nhặt đủ 5 viên gem, cổng của phòng đích mở ra,
chạy tới vạch đích trước khi robot tuần tra bắt được bạn (bị bắt: về điểm xuất phát, +5 giây). Thời gian tốt nhất được lưu
lại. Đầu màn có đoạn intro bằng Level Sequence; phím **P** (hoặc nút ❚❚ trên điện thoại) mở menu tạm dừng.

Project hoàn chỉnh: `samples/ArenaRun` (Project Browser ▸ **Samples ▸ Arena Run**). Các bước dưới đây được dựng lại tự động
bởi `scripts/e2e/games/arenarun.mjs` và chơi thử bởi `scripts/e2e/games/arenarun-play.mjs`.

| Thứ | Làm bằng |
|---|---|
| Bàn chơi | level `Arena` = bản sao của `ThirdPersonMap` (cầu thang, dốc, bục, sàn di chuyển) + phòng đích |
| Gem | actor **Arena Gem**, mỗi viên trỏ tới một dòng của Data Table `DT_ArenaGems` (màu, điểm, âm thanh) |
| Cổng | actor **Arena Gate**: Timeline chạy curve `C_GateOpen` (0 → 1 trong 1,5 s) đẩy hai cánh cửa |
| Robot | `BP_AICharacter` của template: Behavior Tree `BT_Patrol` (tuần tra, thấy người chơi thì đuổi) |
| Intro | Level Sequence `LS_Intro` (camera bay quanh bàn chơi, Camera Cut về người chơi) |
| Luật chơi, HUD | `AArenaGameMode` / `AArenaHUD` (TypeScript, `Source/ArenaRun/ArenaGame.ts`) |
| Best time | Save Game `UArenaSaveGame` ở slot `ArenaRun` (IndexedDB của trình duyệt) |

## 1. Tạo project

Project Browser ▸ **Games ▸ Third Person** ▸ tên `ArenaRun` ▸ Create. Bấm **Play** để thử template: nhân vật đi (WASD),
nhảy (Space), robot tuần tra, P mở menu tạm dừng.

## 2. Code của trò chơi (TypeScript = C++ của UE)

Tạo file `Source/ArenaRun/ArenaGame.ts` (hoặc **Tools ▸ New TypeScript Class**). Lưu file là editor tự nạp lại (Live Coding)
và các class mới xuất hiện trong **Place Actors** / bộ chọn class. Các phần chính:

```ts
@UCLASS({ Blueprintable: true, DisplayName: 'Arena Gem', Icon: 'gem' })
export class AArenaGem extends AActor {
  @UPROPERTY({ EditAnywhere: true, Category: 'Gem', Type: FDataTableRowHandle })
  Row = new FDataTableRowHandle();          // Details: Data Table + Row Name
  override BeginPlay(): void {
    const R = this.Row.GetRow<FPickupRow>('Gem');   // màu, điểm, âm thanh của dòng
    ...
  }
  override NotifyActorBeginOverlap(Other: AActor): void {
    UGameplayStatics.GetGameMode<AArenaGameMode>(this)?.AddGem(this.Points); ...
  }
}

@UCLASS({ Blueprintable: true, DisplayName: 'Arena Gate' })
export class AArenaGate extends AActor {
  @UPROPERTY({ EditAnywhere: true, Type: TObjectPtr(() => UCurveFloat) }) OpenCurve = null;
  Timeline = this.CreateDefaultSubobject(UTimelineComponent, 'Timeline');
  Open(): void { this.Timeline.PlayFromStart(); }   // OnUpdate: hai cánh cửa trượt ra theo giá trị của curve
}
```

`AArenaGameMode` (kế thừa game mode của template): đếm gem, khi đủ thì gọi `Open()` trên mọi cổng, đếm giờ sau intro,
robot (pawn không phải người chơi) lại gần dưới 1,3 m thì đưa người chơi về điểm xuất phát, tới đích thì lưu best time:

```ts
const Save = UGameplayStatics.LoadGameFromSlot(this, 'ArenaRun', 0) ?? UGameplayStatics.CreateSaveGameObject(UArenaSaveGame);
...
if (Save.BestTime <= 0 || this.Elapsed < Save.BestTime) Save.BestTime = this.Elapsed;
UGameplayStatics.SaveGameToSlot(Save, 'ArenaRun', 0);
```

Toàn bộ file: [samples/ArenaRun/Source/ArenaRun/ArenaGame.ts](../../samples/ArenaRun/Source/ArenaRun/ArenaGame.ts).
Muốn làm bằng Blueprint thay vì code: các bước giống hệt (Blueprint Class ▸ Actor, Timeline node, Get Data Table Row,
Save Game to Slot) — xem [Blueprint cơ bản](blueprint-co-ban.md).

## 3. Dữ liệu: Data Table, âm thanh, curve

1. **+ Add ▸ New Folder** `Arena`, vào thư mục.
2. Viết `DT_ArenaGems.csv`:

   ```
   ---,DisplayName,Score,Color,Sound
   Gem,Green Gem,1,"(R=0.1,G=1,B=0.3,A=1)",None
   BigGem,Purple Gem,2,"(R=0.7,G=0.2,B=1,A=1)",None
   ```

   **Import** ▸ chọn file ▸ cửa sổ **DataTable Options** ▸ Row Structure = **FPickupRow** ▸ Apply. Nhấp đúp `DT_ArenaGems` để sửa
   từng dòng (Sound = `S_coin`).
3. **Import** các file âm thanh (`coin.wav`, `crash.wav`, `door.wav`, `win.wav`).
4. **+ Add ▸ Miscellaneous ▸ Curve ▸ CurveFloat** → `C_GateOpen`; trong Curve Editor thêm khoá (0, 0) và (1.5, 1) (chuột giữa
   để thêm khoá, kéo để chỉnh).

![Data Table](images/ar-datatable.webp)

## 4. Level

1. Content Browser ▸ `ThirdPerson/Maps` ▸ chuột phải `ThirdPersonMap` ▸ **Duplicate** → `Arena`, nhấp đúp để mở.
2. Xoá thứ không cần (pickup, thùng vật lý, hiệu ứng mẫu): chọn trong Outliner ▸ Delete.
3. **Place Actors** (ô tìm kiếm) ▸ kéo **Arena Gem** vào 5 chỗ (một viên trên bục cầu thang, một sau dãy khối...), Details ▸
   **Row** ▸ Data Table = `DT_ArenaGems`, Row Name = `Gem` / `BigGem`.
4. Phòng đích: 3 Cube làm tường, **Arena Gate** ở cửa (Open Curve = `C_GateOpen`, Open Sound = `S_door`), **Arena Finish**
   bên trong.
5. Chọn `BP_AICharacter` ▸ **Ctrl+D** để có robot thứ hai, kéo sang phía bên kia.
6. **Window ▸ World Settings ▸ GameMode Override = ArenaGameMode**. Actor `LS_Intro` (Level Sequence, Auto Play) đã có sẵn từ
   bản sao — mở nó bằng nhấp đúp asset để sửa đường bay của camera trong **Sequencer**.
7. **Ctrl+S**.

![Arena](images/ar-level.webp)

## 5. Chơi thử và đóng gói

- **Play** (Alt+P). Thời gian / best / số gem hiện ở góc trái.
- **Project Settings ▸ Maps & Modes ▸ Game Default Map = Arena**; **Physics ▸ Physics Backend = Builtin** (không còn vật mô phỏng: bản web 9,45 → 5,31 MB, xem [Tối ưu cho điện thoại](toi-uu-dien-thoai.md)).
- **Platforms ▸ Web ▸ Package Project** → `Saved/StagedBuilds/Web` (đặt lên web server; trong editor
  **Platforms ▸ Web ▸ Open Last Build**).

![Trong game](images/ar-play.webp)

P mở menu tạm dừng của template (Resume / Settings / Quit):

![Pause](images/ar-pause.webp)

## Thử nghiệm tự động

```bash
node scripts/e2e/game/serve.mjs <project>/Saved/StagedBuilds/Web 5334
node scripts/e2e/games/arenarun-play.mjs http://localhost:5334/ e2e-arena [--gpu] [--throttle 4]
```

Kiểm tra: intro chạy (camera cine trước, rồi camera người chơi), W đi được, hai robot tuần tra, nhặt đủ gem, cổng mở theo
Timeline, về đích lưu best time, P mở menu tạm dừng, tải lại trang vẫn còn best time.
