export const HR_ROOT = '/admin/hr';

const attendancePermissions = ['ATTENDANCE_VIEW', 'ATTENDANCE_MANAGE'];
const payrollPermissions = ['PAYROLL_VIEW', 'PAYROLL_MANAGE'];
export const HR_PERMISSIONS = [...attendancePermissions, ...payrollPermissions];

export const HR_PAGES = {
  attendance: { module: 'attendance', path: 'attendance', label: 'Bảng chấm công', icon: 'calendar_month', permissions: attendancePermissions },
  summary: { module: 'attendance', path: 'summary', label: 'Tổng hợp công', icon: 'fact_check', permissions: attendancePermissions },
  settings: { module: 'attendance', path: 'settings', label: 'Thiết lập chấm công', icon: 'tune', permissions: attendancePermissions },
  rates: { module: 'payroll', path: 'rates', label: 'Đơn giá lương', icon: 'price_change', permissions: payrollPermissions },
  payroll: { module: 'payroll', path: 'payroll', label: 'Bảng lương', icon: 'payments', permissions: payrollPermissions },
  payments: { module: 'payroll', path: 'payments', label: 'Thanh toán lương', icon: 'receipt_long', permissions: payrollPermissions }
};

export type HrPage = keyof typeof HR_PAGES;

/** Các trang mở bằng danh sách bảng theo tháng, bảng cụ thể nằm ở đường dẫn con. */
export const HR_LIST_PAGES: HrPage[] = ['attendance', 'summary', 'payroll', 'payments'];

/** Đường dẫn mở thẳng bảng của một tháng, hoặc trang danh mục với phần thiết lập. */
export function hrDetailPath(page: HrPage): string {
  return HR_ROOT + '/' + HR_PAGES[page].path + (HR_LIST_PAGES.includes(page) ? '/detail' : '');
}
