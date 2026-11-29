# Linh Thú Kỳ Đàm

Game săn bắt, cưỡi và chiến đấu cùng linh thú phong cách HD-2D (sprite 2D dựng đứng trong diorama 3D) chơi trực tiếp trên web, viết bằng Three.js + TypeScript + Vite.

- Thành an toàn Vân Lâm Thành, ba vùng tự do khám phá: Trúc Lâm Cốc, Độc Chiểu Trạch, Hỏa Diệm Sơn.
- Đánh yếu linh thú rồi ném bùa để bắt, ấp trứng, Linh Thú Viên tự sản xuất tài nguyên.
- Dắt 1 thú cưỡi + 2 thú chiến, chiến đấu thời gian thực, phụ bản nhiều đợt và trùm.
- Mỗi linh thú có tiềm năng, tính cách, thiên phú riêng; có bản dị sắc lấp lánh hiếm.
- Chợ giao dịch giữa người chơi, đấu trường linh thú, thấy người chơi khác online (API `/api/game`, Upstash Redis).

## Điều khiển
WASD di chuyển · Space/J đánh · Q/E tuyệt kỹ thú chiến · F tương tác/bắt · R cưỡi · B linh thú · M bản đồ · H hồi máu · N đồ giám · Esc đóng. Điện thoại có cần điều khiển cảm ứng.

## Chạy
```bash
npm install
npm run dev     # http://127.0.0.1:5188
npm run build
npm test
```
Biến môi trường máy chủ (tuỳ chọn): `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`. Không có thì API dùng bộ nhớ tạm.
