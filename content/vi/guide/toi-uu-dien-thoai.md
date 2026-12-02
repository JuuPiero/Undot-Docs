# Tối ưu cho điện thoại

Game Undot chạy trong trình duyệt của điện thoại và trong webview của mạng quảng cáo. Ba thứ quyết định trải nghiệm: **kích
thước tải về**, **thời gian tải** và **khung hình / giây**. Trang này tóm tắt các công cụ có sẵn và số đo thật của hai game mẫu.

## 1. Engine Scalability (chất lượng hình)

**Settings ▸ Engine Scalability Settings** (như UE): Low / Medium / High / Epic hoặc từng nhóm — Resolution Scale, Shadows,
Post Processing, Anti-Aliasing. **Game đóng gói tự chọn theo thiết bị**: máy tính = Epic, điện thoại / máy tính bảng =
**Medium** (71 % độ phân giải vẽ, 1 cascade bóng, không SSAO, FXAA nhẹ), máy yếu = Low. HUD / UMG luôn vẽ ở độ phân giải
đầy đủ nên chữ vẫn sắc.

- Thử trong editor: **Play ▸ Mobile Preview** (kích thước điện thoại, chuột = ngón tay) và console `scalability 1`.
- Cố định một mức: `Config/DefaultEngine.ini` ▸ `[ScalabilityGroups]` (`sg.ShadowQuality=1`...) hoặc tắt tự chọn bằng
  `r.Scalability.AutoDetect=0`.
- Console khi chơi: `scalability` in mức đang dùng; `r.ScreenPercentage 60` giảm độ phân giải vẽ.

## 2. Physics: Builtin thay cho Rapier

**Project Settings ▸ Physics ▸ Physics Backend**:

| Backend | Kích thước | Làm được |
|---|---|---|
| **Rapier** (mặc định của Third Person / First Person / Top Down) | ~4,1 MB | mô phỏng vật lý, lực, constraint, CCD |
| **Builtin** | ~40 KB | va chạm + trace / sweep / overlap: Character Movement (đi, nhảy, cầu thang, dốc, sàn di chuyển), Pawn, trigger, AI |

Bản build nói rõ khi Builtin là đủ: `ℹ Physics backend 'Builtin' would do (saves ~4.1 MB)`. Arena Run bỏ các thùng vật lý
của template rồi chuyển sang Builtin: bản web **9,45 MB → 5,31 MB**, lối chơi không đổi. Coin Rush dùng Builtin từ đầu
(template Blank).

## 3. Chỉ đóng gói thứ được dùng

Bản build đi theo tham chiếu (GUID / `/Game/...`) từ level, Config và code: asset không ai dùng không được đóng gói.
Báo cáo **Size by category** (Output Log, `Saved/BuildReport.json`, `PlayableReport.json`) chia code (PlayCanvas, Rapier,
Recast, engine, game) và content (level, mesh, texture, âm thanh, animation).

- Âm thanh: WAV mono 22 kHz cho hiệu ứng ngắn; bản build nén DEFLATE.
- Texture: dùng kích thước vừa đủ (512–1024 cho điện thoại).
- Recast (navigation) chỉ được đóng gói khi level có **Nav Mesh Bounds Volume**.
- Mạng quảng cáo giới hạn **5 MB** (AppLovin, Unity, Google...): bảng kích thước in ra từng mạng, cảnh báo khi vượt.

## 4. Đo trên điện thoại giả lập

Các script trong `scripts/e2e/games/` chạy game đóng gói trong Chrome headless với khung hình điện thoại (DPR 2,625, cảm ứng),
CPU chậm 4 lần (`--throttle 4`, CDP `Emulation.setCPUThrottlingRate`) và GPU thật (`--gpu`), rồi in thời gian tải, fps và mức
Scalability tự chọn:

```bash
node scripts/e2e/games/coinrush-play.mjs <CoinRush_AppLovin.html> out --gpu --throttle 4
node scripts/e2e/games/arenarun-play.mjs http://localhost:5334/ out --gpu --throttle 4 --measure
node scripts/e2e/games/arenarun-play.mjs http://localhost:5334/ out --gpu --desktop --measure
```

Số đo (11/2026, GTX 1650, Chrome headless; fps bị giới hạn bởi bộ đếm khung hình của Chrome headless chứ không phải vsync):

| Game | Bản build | Điện thoại giả lập (CPU ×4) | Máy tính (GPU) |
|---|---|---|---|
| Coin Rush (playable, Builtin) | AppLovin 1,22 MB · Google 1,07 MB · Unity 1,42 MB | tải 4,4 s · **68 fps** · Medium | tải 4,6 s · 149 fps · Epic |
| Arena Run (web, Builtin) | 5,31 MB | tải 10–13 s · ~31–37 fps vài giây đầu, **60–66 fps** ổn định · Medium | tải 8,5 s · 128–152 fps · Epic |

Điểm nóng tìm được khi đo Arena Run: **nav mesh được dựng ở truy vấn AI đầu tiên** (Behavior Tree tìm điểm tuần tra lúc
BeginPlay) — ~1,3 s trên điện thoại giả lập; cùng với việc biên dịch shader trong vài giây đầu đó là lý do khung hình thấp lúc
mới vào màn. Màn có AI nên đặt Nav Mesh Bounds Volume vừa đủ vùng đi lại.

## 5. Chạm và giao diện

- **Project Settings ▸ Input**: *Default Touch Interface* (joystick ảo của template; `None` khi game tự xử lý chạm như Coin
  Rush), *Use Mouse for Touch* (chuột = ngón tay khi thử trên máy tính), *Always Show Touch Interface*.
- Node Blueprint cho chạm: **InputTouch** (Pressed / Released / Moved), **Get Input Touch State**, **Get Hit Result Under
  Finger by Channel**; sự kiện **OnInputTouchBegin** của actor.
- UMG: neo widget theo góc / giữa màn hình để hợp cả dọc lẫn ngang; nút đủ lớn (≥ 100 px ở 1280 × 720) cho ngón tay.
- Playable Ads: **Orientation** (Portrait / Landscape) khoá hướng, hiện "Rotate your device" khi sai.
