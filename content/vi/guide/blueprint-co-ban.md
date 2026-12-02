# Blueprint cơ bản

Blueprint là cách lập trình bằng node của Undot, giống Blueprint của Unreal Engine 5: tên node, màu chân (pin), phím tắt
và cách nối dây đều theo UE. Các ví dụ dưới đây lấy từ game mẫu **CoinRush** ([samples/CoinRush](../../samples/README.md)).

## Tạo Blueprint

**Content Browser ▸ + Add ▸ Blueprint Class** mở cửa sổ **Pick Parent Class**:

| Lớp cha | Khi nào dùng |
|---|---|
| Actor | vật đặt trong level: đồng xu, chướng ngại, cửa |
| Pawn | thứ người chơi điều khiển (không có di chuyển kiểu nhân vật): quả bóng của CoinRush |
| Character | nhân vật đi / nhảy (Character Movement) |
| Game Mode Base | luật chơi: điểm, thời gian, pawn mặc định, HUD |
| Player Controller | xử lý input chung của người chơi |

Tên asset mới đang ở chế độ đổi tên: gõ tên rồi Enter, nhấp đúp để mở **Blueprint Editor**.

## Blueprint Editor

![Blueprint Editor](images/bp-ball-components.webp)

- **Components** (trái trên): cây component. **+ Add** thêm Sphere Collision, Static Mesh, Spring Arm, Camera... Component
  con của **Spring Arm** treo ở đầu cần (camera đi theo sau pawn).
- **My Blueprint** (trái dưới): **Variables** (biến của Blueprint — mỗi component cũng là một biến, nhóm *Component*),
  **Functions**, **Macros**, **Event Dispatchers**.
- **Details** (phải): thuộc tính của component / biến / node đang chọn. Biến mới: đặt **Variable Type**, bấm **Compile** rồi
  nhập **Default Value**.
- **Event Graph** (giữa): nơi đặt node.

## Thao tác trên graph

| Làm gì | Cách làm |
|---|---|
| Thêm node | chuột phải vào chỗ trống ▸ gõ tên (*branch*, *print string*, *get actor location*...) ▸ Enter |
| Thêm node nối sẵn | kéo dây từ một chân ra chỗ trống ▸ menu chỉ còn các node hợp với chân đó |
| Nối dây | kéo từ chân ra sang chân vào. Kiểu khác nhau (int → float) thì editor tự chèn node chuyển đổi |
| Get / Set biến | gõ *get speed* / *set speed*, hoặc kéo biến từ My Blueprint vào graph |
| Gọi hàm của Blueprint khác | kéo từ chân *As BP_...* của node **Cast To** ▸ chọn hàm / custom event (vd. **AddCoin** của game mode) |
| Custom Event | chuột phải ▸ **Add Custom Event...** ▸ đặt tên ngay (hoặc Details ▸ Name) |
| Di chuyển / xoá | kéo tiêu đề node; Delete; Ctrl+C / Ctrl+V; Ctrl+Z |
| Pan / zoom | giữ chuột phải kéo; lăn chuột |

Sau khi sửa: **Compile** (F7) rồi **Save**. Bấm **Play** sẽ tự compile các Blueprint đang sửa.

## Ví dụ 1 — BP_Ball: lăn về phía trước, ngón tay lái sang trái / phải

![Event Tick của BP_Ball](images/bp-ball-tick.webp)

```
Event Tick
  → Branch (Condition = bAlive)
  → Branch (Condition = Get Input Touch State(Finger 0).Is Currently Pressed)
      True → Set TargetY = Map Range Clamped(Location X, 0 … Viewport Size X, -1 … 1) × TrackHalfWidth
  → AddActorWorldOffset(Delta Location = Make Vector(Speed × Delta, F Interp To(Y → TargetY) − Y, 0), Sweep ✓)
  → Mesh ▸ Add Local Rotation (Make Rotator(Pitch = −Speed × Delta × 1.146))   // quả bóng lăn
  → Set Speed = Speed + Acceleration × Delta
```

Các node dùng ở đây: **Get Player Controller**, **Get Input Touch State** (kéo từ chân Player Controller), **Get Viewport
Size**, **Map Range Clamped**, **F Interp To**, **Get Actor Location** + **Break Vector**, **Make Vector**,
**AddActorWorldOffset**, **Get World Delta Seconds**.

> Bật **Project Settings ▸ Input ▸ Use Mouse for Touch** để chuột cũng là "ngón tay 0" khi chơi trên máy tính.

Các sự kiện bàn phím / chạm có node riêng: chuột phải ▸ **Input ▸ Keyboard Events ▸ P** (Pressed / Released, tuỳ chọn
*Execute when Paused* cho menu tạm dừng), **Input ▸ Touch ▸ InputTouch** (Pressed / Released / Moved, Location, Finger Index).

## Ví dụ 2 — BP_Coin: va chạm → cộng điểm, hiệu ứng, âm thanh

![BP_Coin](images/bp-coin.webp)

```
Event ActorBeginOverlap (Other Actor)
  → Cast To BP_Ball (Object = Other Actor)
  → Cast To BP_CoinRushGameMode (Object = Get Game Mode) → AddCoin
  → Spawn System at Location (NS_CoinBurst, Get Actor Location)
  → Play Sound 2D (S_coin_Cue)
  → DestroyActor
```

Component **Trigger** (Sphere Collision, profile *OverlapAllDynamic*) phát sự kiện overlap; **Rotating Movement** làm đồng
xu tự quay mà không cần node nào.

## Ví dụ 3 — Game Mode: luật chơi

```
Event BeginPlay → Create Widget (Class = WBP_HUD) → Add To Viewport
AddCoin (Custom Event)  → Set Coins = Coins + 1
EndGame (Custom Event)  → Branch(bEnded) False → Set bEnded ✓ → Get Player Pawn → Cast To BP_Ball → Set bAlive ✗
                         → Create Widget (WBP_EndCard) → Add To Viewport → On Game End   (Playable Ads)
Event Tick → Branch(bEnded) False → Set TimeLeft = TimeLeft − Delta → Branch(TimeLeft ≤ 0) → EndGame
```

**Class Defaults ▸ Default Pawn Class = BP_Ball**, rồi **Project Settings ▸ Maps & Modes ▸ Default GameMode** (hoặc World
Settings ▸ GameMode Override của một level).

## Widget (UMG)

**+ Add ▸ User Interface ▸ Widget Blueprint**. Trong **Designer**: kéo **Canvas Panel**, rồi **Text** / **Button** từ
Palette vào Hierarchy; Details ▸ Anchors, Position, Size, Font. Thuộc tính có nút **Bind ▸ Create Binding** để tính giá trị
mỗi frame (vd. `Coins: {Coins}` bằng **Format Text**). Sự kiện của nút: chọn nút ▸ Details ▸ **On Clicked +**.

## Gỡ lỗi

- **Print String** in lên màn hình và Output Log.
- F9 đặt breakpoint; khi Play, editor dừng ở node và cho xem giá trị chân.
- Lỗi compile hiện trong **Compiler Results**; bấm vào để tới node lỗi.
