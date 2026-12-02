# Bắt đầu nhanh

Hướng dẫn này đưa bạn từ lúc cài đặt tới lúc chạy thử một project trong editor của Undot. Undot làm theo cách làm việc của
Unreal Engine 5: nếu bạn đã quen UE thì phần lớn menu, phím tắt và tên gọi đều giống.

## 1. Cài đặt

- Node.js 22 trở lên, Chrome hoặc Edge bản mới (cần WebGL 2).
- Ở thư mục gốc của repo:

```bash
npm install
npm run editor          # mở Project Browser ở http://localhost:5270
```

## 2. Tạo project

Trong **Project Browser** chọn **Games ▸ Third Person** (hoặc Blank, First Person, Top Down), đặt **Project Location** và
**Project Name** rồi bấm **Create**. Hoặc dùng dòng lệnh:

```bash
node scripts/undot.mjs create ../MyGame --template ThirdPerson
node scripts/undot.mjs editor ../MyGame
```

Muốn mở ngay một game mẫu hoàn chỉnh? Xem [samples/](../../samples/README.md): **CoinRush** (playable ad) và **ArenaRun**
(màn chơi góc nhìn thứ ba).

## 3. Làm quen với editor

![Level Editor](images/editor-overview.webp)

| Khu vực | Dùng để |
|---|---|
| **Viewport** | xem và sắp xếp level. Giữ chuột phải + W A S D để bay, W / E / R đổi gizmo di chuyển / xoay / co giãn |
| **Outliner** | danh sách actor trong level |
| **Details** | thuộc tính của actor / component đang chọn |
| **Content Browser** | asset của project. Mở bằng **Content Drawer** (Ctrl+Space) ở thanh trạng thái, bấm **Dock in Layout** để gắn cố định |
| **Place Actors** | **Window ▸ Place Actors**: kéo hình khối, đèn, volume... vào viewport |
| **Play** (Alt+P) | chơi thử ngay trong editor (Play In Editor). Esc để dừng |

Mọi thao tác đều có **Undo** (Ctrl+Z) và **Save** (Ctrl+S lưu level, Ctrl+Shift+S lưu tất cả).

## 4. Thêm thứ đầu tiên

1. **Content Browser ▸ + Add ▸ Blueprint Class ▸ Actor**, đặt tên `BP_Spinner`, nhấp đúp để mở.
2. **Components ▸ + Add ▸ Static Mesh**, trong Details chọn **Static Mesh = Cube**.
3. **+ Add ▸ Rotating Movement**.
4. **Compile**, **Save**, kéo `BP_Spinner` từ Content Browser vào viewport.
5. **Play**: khối lập phương tự quay.

Tiếp theo: [Blueprint cơ bản](blueprint-co-ban.md) → [Làm game đầu tiên](lam-game-dau-tien.md) →
[Làm Playable Ad](lam-playable-ad.md) → [Tối ưu cho điện thoại](toi-uu-dien-thoai.md).

## 5. Đóng gói

**Platforms ▸ Web ▸ Package Project** tạo game web tĩnh ở `Saved/StagedBuilds/Web` (đặt lên web server bất kỳ). Với
plugin **Playable Ads** bật (Edit ▸ Plugins) có thêm **Platforms ▸ Playable Ads** cho quảng cáo chơi được.
