# Làm Playable Ad: Coin Rush

*Playable ad* là quảng cáo chơi được (~30 giây) chạy trong một file HTML duy nhất, mở trong ứng dụng của mạng quảng cáo
(AppLovin, Google Ads, Unity Ads...). Hướng dẫn này làm lại game mẫu **Coin Rush** từng bước trong editor: quả bóng tự lăn
trên đường băng, ngón tay kéo sang trái / phải để lái, ăn xu, tránh khối đỏ, hết giờ hoặc va chạm thì hiện **end card** với
nút **INSTALL NOW**.

Project hoàn chỉnh: `samples/CoinRush` (Project Browser ▸ **Samples ▸ Coin Rush**, hoặc
`node scripts/undot.mjs create ../MyCoinRush --template CoinRush`). Toàn bộ các bước dưới đây được kiểm thử tự động bằng
`node scripts/e2e/games/coinrush.mjs http://localhost:<port>/ <thư mục ảnh>` (editor thật, chuột / bàn phím thật).

| | |
|---|---|
| Template | **Blank** (physics **Builtin**: chỉ phát hiện va chạm, ~12 KB thay vì Rapier ~4 MB) |
| Logic | 100 % Blueprint (không cần TypeScript) |
| Kích thước | AppLovin 1,22 MB · Google 1,07 MB · Unity 1,42 MB (giới hạn 5 MB) |

## 1. Project và plugin

1. Project Browser ▸ **Games ▸ Blank** ▸ Create (tên `CoinRush`).
2. **Edit ▸ Plugins ▸ Playable Ads ▸ Enabled** ▸ **Restart Now**. Plugin thêm nhóm node **Playable Ads** (Install App, On Game
   End...) và nền tảng **Platforms ▸ Playable Ads**.
3. **Content Drawer ▸ Dock in Layout**, **+ Add ▸ New Folder** `CoinRush`, nhấp đúp để vào.

![Plugins](images/cr-plugins.webp)

## 2. Quả bóng: BP_Ball (Pawn)

**+ Add ▸ Blueprint Class ▸ Pawn** → `BP_Ball`.

**Components** (+ Add, gõ tên mới ngay sau khi thêm):

| Component | Cha | Details |
|---|---|---|
| Sphere Collision `Collision` | (gốc) | Sphere Radius 50, Collision Presets **Pawn** |
| Static Mesh `Mesh` | Collision | Static Mesh **Sphere**, Collision **NoCollision** |
| Spring Arm `SpringArm` | Collision | Rotation Y (pitch) −30, Target Arm Length 900, Do Collision Test ✗ |
| Camera `Camera` | SpringArm | (camera treo ở đầu cần) |

**My Blueprint ▸ Variables +**: `Speed` (Float, mặc định 1200), `Acceleration` (25), `TrackHalfWidth` (380), `TargetY`,
`bAlive` (Boolean, ✓). **Compile** trước khi nhập giá trị mặc định.

**Event Tick** — xem chi tiết từng node trong [Blueprint cơ bản ▸ Ví dụ 1](blueprint-co-ban.md#ví-dụ-1--bp_ball-lăn-về-phía-trước-ngón-tay-lái-sang-trái--phải):
ngón tay (Get Input Touch State) → vị trí ngang mong muốn (Map Range Clamped × TrackHalfWidth) → AddActorWorldOffset có
**Sweep** (không xuyên tường) → mesh lăn (Add Local Rotation) → tăng tốc.

![Event Tick](images/bp-ball-tick.webp)

## 3. Âm thanh và hiệu ứng

- **Import** (thanh công cụ Content Browser) → chọn `coin.wav`, `crash.wav` (file của bạn; game mẫu dùng âm tổng hợp bởi
  `scripts/e2e/games/gen-sounds.mjs`, CC0) → asset `S_coin`, `S_crash`.
- Chuột phải `S_coin` ▸ **Create Cue** → `S_coin_Cue` (tương tự `S_crash_Cue`).
- **+ Add ▸ FX ▸ Niagara System ▸ Simple Sprite Burst** → `NS_CoinBurst`. Trong Niagara Editor: **Emitter State ▸ Loop
  Behavior = Once** (bắn một lần rồi tự huỷ), **Initialize Particle ▸ Uniform Sprite Size** 12–24.

![Niagara](images/cr-niagara.webp)

## 4. Game Mode và giao diện

1. **+ Add ▸ Blueprint Class ▸ Game Mode Base** → `BP_CoinRushGameMode`; biến `Coins` (Integer), `TimeLeft` (Float 30),
   `bEnded`, `bCrashed`; **Class Defaults ▸ Default Pawn Class = BP_Ball**.
2. **+ Add ▸ User Interface ▸ Widget Blueprint** → `WBP_HUD`: Canvas Panel, hai Text (`CoinsText` góc trái, `TimeText` neo góc
   phải, Justification Right). Text ▸ **Bind ▸ Create Binding**: Get Game Mode → Cast To BP_CoinRushGameMode → Format Text
   `Coins: {Coins}` (TimeText dùng **Ceil** của TimeLeft).
3. `WBP_EndCard`: Border nền tối (neo kéo giãn toàn màn hình, màu `000000B4`), `TitleText` + `ScoreText` (Is Variable ✓),
   hai Button (bỏ **Size To Content**, 560 × 120, neo giữa) chứa Text *INSTALL NOW* / *PLAY AGAIN*.
   - InstallButton ▸ Details ▸ **On Clicked +** → **Install App** (Playable Ads).
   - RetryButton ▸ **On Clicked +** → **On Game Retry** → **Open Level (by Name)** `Main`.
   - **Event Construct**: Cast game mode → `ScoreText` = `{Coins} coins`; nếu `bCrashed` thì `TitleText` = *OUCH!*.
4. Graph của game mode: BeginPlay → **Create Widget** (WBP_HUD) → **Add To Viewport**; custom event **AddCoin** (Coins + 1);
   custom event **EndGame** (một lần: dừng bóng, Create Widget WBP_EndCard, **On Game End**); Tick đếm ngược TimeLeft.

![End card](images/cr-endcard-designer.webp)

## 5. Đồng xu và chướng ngại

- `BP_Coin` (Actor): Sphere Collision `Trigger` (bán kính 80, **OverlapAllDynamic**) + Static Mesh `Coin` (Cylinder, Rotation
  X 90, Scale 0,8 / 0,8 / 0,15, Materials ▸ + ▸ `MI_Master_Gold`) + **Rotating Movement**. Graph: ActorBeginOverlap → Cast To
  BP_Ball → Cast To BP_CoinRushGameMode → **AddCoin** → Spawn System at Location (NS_CoinBurst) → Play Sound 2D → DestroyActor.
- `BP_Obstacle`: Box Collision `Trigger` + Cube `MI_Master_Red`; overlap → Set **bCrashed** → Play Sound 2D (S_crash_Cue) →
  **EndGame**.

## 6. Level

Trong `Main`: chọn **Floor** ▸ Location X 24000, Scale 500 / 10 / 1 (đường băng 500 m). **Window ▸ Place Actors ▸ Cube** kéo vào
làm hai tường bên. Kéo `BP_Coin` từ Content Browser vào viewport, đặt Location, rồi **Ctrl+D** nhân bản dọc đường băng (game mẫu
có 51 đồng xu theo hàng zig-zag và 16 chướng ngại). **Ctrl+S**.

![Level](images/cr-level.webp)

## 7. Project Settings

- **Maps & Modes ▸ Default GameMode = BP_CoinRushGameMode**.
- **Input ▸ Use Mouse for Touch ✓** (chuột cũng lái được khi xem trên máy tính), **Default Touch Interface = None** (không
  hiện joystick ảo).
- **Platforms ▸ Playable Ads**: App Store URL, Google Play URL, **Orientation = Portrait**, **Ad Networks**: AppLovin, Unity
  Ads, Google Ads.

![Playable Ads settings](images/cr-settings-playable.webp)

## 8. Đóng gói và thử

**Platforms ▸ Playable Ads ▸ Package Project ▸ All Selected Networks**. Kết quả trong
`Saved/StagedBuilds/Playable/CoinRush/`:

| File | Mạng | Kích thước | Giới hạn |
|---|---|---|---|
| `CoinRush_AppLovin.html` | AppLovin (base122) | 1,22 MB | 5 MB |
| `CoinRush_Unity.html` | Unity Ads (base64) | 1,42 MB | 5 MB |
| `CoinRush_Google.zip` | Google Ads (`index.html` + `ad.size`) | 1,07 MB | 5 MB |
| `CoinRush_Preview.html` | không SDK, mở bằng `file://` | 1,22 MB | |

Thử trên điện thoại giả lập (412 × 915, chạm thật, SDK MRAID giả, không request mạng):

```bash
node scripts/e2e/games/coinrush-play.mjs Saved/StagedBuilds/Playable/CoinRush/CoinRush_AppLovin.html e2e-play [--throttle 4] [--gpu]
```

Kiểm tra: game chạy, ngón tay lái bóng, ăn xu, end card hiện, chạm **INSTALL NOW** gọi `mraid.open(<store>)` (Google:
`ExitApi.exit()`, Preview: mở URL store).

![Trên điện thoại](images/cr-phone.webp) ![End card](images/cr-phone-endcard.webp)

## Ghi chú cho từng mạng

- **Install App** luôn đi qua API của mạng (không tự mở URL) — đó là điều kiện duyệt của AppLovin / Unity / ironSource.
- **On Game End** báo cho mạng là màn chơi đã xong (Mintegral, ironSource, Vungle cần).
- Game tự dừng khi quảng cáo bị ẩn và tắt tiếng theo mạng; âm thanh được mở ở lần chạm đầu tiên.
- Muốn nhỏ hơn: xem [Tối ưu cho điện thoại](toi-uu-dien-thoai.md) (Builtin physics, chỉ dùng asset cần thiết, nén âm thanh).
