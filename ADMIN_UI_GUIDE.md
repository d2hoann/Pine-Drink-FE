# Giao diện quản trị Pine Drink

Áp dụng cho các màn hình trong `.admin-shell`. Bảng màu, cỡ chữ và khoảng cách dùng biến `--ui-*` từ `src/styles/_admin-tokens.scss`. Các lớp dùng chung nằm trong `src/styles/_admin-ui.scss`.

## Trang danh sách

- Dùng `app-card` với `app-page-header` làm thanh tiêu đề nền trắng, chữ in hoa 18 px. Đặt liên kết phụ bên phải bằng thuộc tính `actions`.
- Đặt thao tác chính, Làm mới và bộ lọc trong `[toolbar].ui-toolbar`. Dùng `.ui-field`, `.ui-input` và `app-combobox` cho bộ lọc. Giữ kiểu dữ liệu và binding của trường ngày.
- Dùng `.ui-summary` cho các số đếm. Ghi rõ giới hạn của số liệu nếu chỉ đếm dữ liệu trên trang hiện tại. Giữ thẻ chỉ số chính của Dashboard.
- Dùng `.ui-table` trong `.ui-table-wrap` để cuộn ngang trên màn nhỏ. Căn số sang phải bằng `.ui-td--numeric`. Dùng `app-status-badge` cho trạng thái chuẩn và `app-admin-pagination` ở cuối bảng.
- Dùng `app-empty-state` cho kết quả rỗng, `role="status"` khi tải và `.ui-alert--error` cho lỗi.

## Nút và hộp thoại

- Dùng nhãn ngắn như Thêm, Sửa, Xóa, Làm mới, Lọc, Lưu, Hủy và Kết xuất. Nút chỉ có biểu tượng cần `aria-label` và `title`.
- Dùng component nút native `button[appAdminAction]` cho thao tác admin, ví dụ `<button appAdminAction="save" type="submit">Lưu</button>`. Hàm `getAdminAction()` trong `shared/components/admin-action/admin-action.ts` tập trung nhãn mặc định, icon và màu cho từng loại thao tác.
- Dùng `[iconOnly]="true"` cho nút chỉ có biểu tượng, `[rowAction]="true"` cho nút trong hàng có thao tác click. Truyền nhãn động bằng `[aria-label]`, trạng thái bằng `[disabled]` và callback nghiệp vụ bằng `(click)`.
- Dùng `ui-modal` với tiêu đề, nội dung và chân hộp thoại. Đặt Hủy và Lưu ở bên phải. Giữ nguyên ràng buộc quyền, trạng thái vô hiệu hóa và hành vi đóng của biểu mẫu.

## Kiểm tra trước khi bàn giao

- Kiểm tra ở 1.366 px, 1.920 px và 375 px. Với dữ liệu mẫu, hàng đầu của bảng phải xuất hiện trong màn hình đầu tiên ở 1.366 × 768.
- Thử lọc, đặt lại, làm mới, phân trang, thao tác thêm/sửa và điều hướng bằng bàn phím. Thử các quyền hiện hành và thông báo lỗi ở những màn liên quan.
- Chạy `tsc -p tsconfig.app.json --noEmit` và build development. Đối chiếu ID, nhãn trợ năng và các binding với bản trước.
