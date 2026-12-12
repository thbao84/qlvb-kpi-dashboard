# Dashboard Theo Dõi Công Việc & KPI Cá Nhân (QLVB Quảng Trị)

Dự án bảng điều khiển theo dõi công việc hàng ngày cho **Trần Hoài Bảo** — Chuyên viên Phòng Văn hóa - Xã hội phường Đông Hà.

## Tính năng chính
- Tổng hợp **171 văn bản đến chờ xử lý** từ hệ thống QLVB Quảng Trị (`65` văn bản giao trực tiếp, `106` văn bản chuyển chung phòng).
- Gán tự động **13 mã KPI chuẩn** theo Biểu 3 Vị trí việc làm (`CX.CV.TTCDS` và `CX.CV.KHCN`).
- Hiển thị rõ **chỉ đạo của lãnh đạo**, **nội dung nhiệm vụ cụ thể**, **thời hạn xử lý** và **định mức giờ chuẩn**.
- Lọc nhanh theo phân công, mã KPI, vai trò (`XLC`/`PH`), trạng thái, tìm kiếm từ khóa và cho phép chỉnh sửa trực tiếp trạng thái/kết quả trên trình duyệt hoặc xuất file CSV/JSON.

## Cấu trúc dự án
- `index.html`: Giao diện chính gồm 3 tab (*Danh sách nhiệm vụ*, *Thống kê & Biểu đồ KPI*, *Danh mục 13 Mã KPI*).
- `assets/styles.css` & `assets/app.js`: Giao diện và logic xử lý dữ liệu, lọc, thống kê.
- `data/tasks.json`: Dữ liệu danh sách nhiệm vụ được trích xuất từ QLVB.
- `data/kpi-catalog.json`: Danh mục 13 mã KPI chuẩn từ Biểu 3.
