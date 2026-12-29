/** Các giá trị dùng chung toàn ứng dụng. */
export const APP_LOCALE = 'vi-VN';
export const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';

// Nhóm vai trò
export const ADMIN_ROLES = ['ADMIN', 'MANAGER'];
export const STAFF_ROLES = ['ADMIN', 'MANAGER', 'DELIVERY'];

// Số dòng mỗi trang để người dùng chọn
export const TABLE_PAGE_SIZES = [5, 10, 20, 50];
export const CARD_PAGE_SIZES = [6, 12, 24, 48];
export const REPORT_PAGE_SIZES = [10, 20, 50, 100];

/** Khoảng ngày dài nhất của một báo cáo, giống Constants.java của backend. */
export const MAX_REPORT_RANGE_DAYS = 366;

// Dung lượng tệp tải lên
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_EXCEL_BYTES = 3 * 1024 * 1024;

/** Header chỉ dùng trong frontend, ErrorInterceptor đọc rồi gỡ ra trước khi gửi đi. */
export const SKIP_LOADING_HEADER = 'X-Skip-Loading';
export const SKIP_ERROR_TOAST_HEADER = 'X-Skip-Error-Toast';
/** Gắn vào request để không che màn hình trong lúc tải. */
export const SKIP_LOADING = { [SKIP_LOADING_HEADER]: 'true' };
/** Gắn vào request khi màn hình tự hiện lỗi. */
export const SKIP_ERROR_TOAST = { [SKIP_ERROR_TOAST_HEADER]: 'true' };

/** Tên các giá trị nhớ trong sessionStorage. */
export const SESSION_KEYS = {
  branchId: 'selectedBranchId',
  branchName: 'selectedBranchName',
  orderMode: 'selectedOrderMode',
  registerEmail: 'pendingRegisterEmail'
};

/** Quy tắc nhập liệu, giống với Constants.java của backend. */
export const PATTERNS = {
  username: /^[a-zA-Z0-9_]+$/,
  phone: /^[0-9]{10,20}$/,
  otp: /^[0-9]{6}$/,
  password: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/
};

export const REQUIRED_FIELDS_MESSAGE = 'Vui lòng điền đầy đủ thông tin bắt buộc.';
