const ADMIN_ACTIONS = {
  add: { label: 'Thêm', icon: 'add', variant: 'add' },
  view: { label: 'Xem', icon: 'visibility', variant: 'default' },
  edit: { label: 'Sửa', icon: 'edit', variant: 'default' },
  delete: { label: 'Xóa', icon: 'delete', variant: 'danger' },
  save: { label: 'Lưu', icon: 'save', variant: 'primary' },
  cancel: { label: 'Hủy', icon: '', variant: 'default' },
  close: { label: 'Đóng', icon: 'close', variant: 'default' },
  refresh: { label: 'Làm mới', icon: 'refresh', variant: 'default' },
  filter: { label: 'Lọc', icon: 'filter_alt', variant: 'primary' },
  reset: { label: 'Xóa bộ lọc', icon: 'filter_alt_off', variant: 'default' },
  copy: { label: 'Sao chép', icon: 'content_copy', variant: 'default' },
  download: { label: 'Tải tệp', icon: 'download', variant: 'default' },
  export: { label: 'Kết xuất', icon: 'download', variant: 'primary' },
  retry: { label: 'Thử lại', icon: 'replay', variant: 'default' },
  upload: { label: 'Chọn ảnh', icon: 'add_photo_alternate', variant: 'default' },
  lock: { label: 'Khóa', icon: 'lock', variant: 'warning' },
  unlock: { label: 'Mở khóa', icon: 'lock_open', variant: 'default' },
  showPassword: { label: 'Hiện mật khẩu', icon: 'visibility', variant: 'default' },
  hidePassword: { label: 'Ẩn mật khẩu', icon: 'visibility_off', variant: 'default' },
  print: { label: 'In', icon: 'print', variant: 'default' },
  confirm: { label: 'Xác nhận', icon: 'check_circle', variant: 'primary' },
  back: { label: 'Quay lại', icon: 'arrow_back', variant: 'default' },
  history: { label: 'Lịch sử', icon: 'history', variant: 'default' },
  import: { label: 'Nhập dữ liệu', icon: 'upload_file', variant: 'default' },
  settings: { label: 'Thiết lập', icon: 'settings', variant: 'default' },
  calculate: { label: 'Tính', icon: 'calculate', variant: 'primary' },
  payment: { label: 'Xác nhận thanh toán', icon: 'payments', variant: 'primary' },
  today: { label: 'Hôm nay', icon: 'today', variant: 'default' },
  more: { label: 'Thao tác khác', icon: 'more_vert', variant: 'default' }
} as const;

export type AdminAction = keyof typeof ADMIN_ACTIONS;

export function getAdminAction(action: AdminAction) {
  return ADMIN_ACTIONS[action];
}
