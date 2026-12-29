import { MAX_REPORT_RANGE_DAYS } from '../../../core/constants/app.constants';
import { ReportPeriodParams } from '../models/report.model';

const DAY_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_REPORT_PERIOD = 'THIS_MONTH';
/** Người dùng tự nhập từ ngày, đến ngày. */
export const CUSTOM_REPORT_PERIOD = 'CUSTOM';

export const REPORT_PERIODS = [
  { value: 'TODAY', label: 'Hôm nay' },
  { value: 'THIS_WEEK', label: 'Tuần này' },
  { value: 'LAST_WEEK', label: 'Tuần trước' },
  { value: DEFAULT_REPORT_PERIOD, label: 'Tháng này' },
  { value: 'LAST_MONTH', label: 'Tháng trước' },
  { value: 'THIS_QUARTER', label: 'Quý này' },
  { value: 'LAST_QUARTER', label: 'Quý trước' },
  { value: 'THIS_YEAR', label: 'Năm nay' },
  { value: 'LAST_YEAR', label: 'Năm trước' },
  { value: CUSTOM_REPORT_PERIOD, label: 'Tùy chọn' }
];

/** Đổi ngày sang dạng yyyy-MM-dd của ô nhập ngày, tính theo giờ trên máy. */
export function toDateInput(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Từ ngày, đến ngày của kỳ báo cáo. Kỳ đang diễn ra chỉ tính đến hôm nay. */
export function getReportPeriod(period: string): ReportPeriodParams {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const monday = today.getDate() - (today.getDay() + 6) % 7;
  const quarter = month - month % 3;
  const range = (from: Date, to: Date) => ({ period, fromDate: toDateInput(from), toDate: toDateInput(to) });

  // Ngày 0 của một tháng là ngày cuối của tháng liền trước.
  switch (period) {
    case 'TODAY': return range(today, today);
    case 'THIS_WEEK': return range(new Date(year, month, monday), today);
    case 'LAST_WEEK': return range(new Date(year, month, monday - 7), new Date(year, month, monday - 1));
    case 'LAST_MONTH': return range(new Date(year, month - 1, 1), new Date(year, month, 0));
    case 'THIS_QUARTER': return range(new Date(year, quarter, 1), today);
    case 'LAST_QUARTER': return range(new Date(year, quarter - 3, 1), new Date(year, quarter, 0));
    case 'THIS_YEAR': return range(new Date(year, 0, 1), today);
    case 'LAST_YEAR': return range(new Date(year - 1, 0, 1), new Date(year, 0, 0));
    default: return range(new Date(year, month, 1), today);
  }
}

/** Câu báo lỗi của khoảng ngày, hoặc null nếu hợp lệ. */
export function getReportPeriodError({ fromDate, toDate }: ReportPeriodParams): string | null {
  if (!fromDate || !toDate) return 'Vui lòng chọn từ ngày và đến ngày.';
  if (fromDate > toDate) return 'Từ ngày phải nhỏ hơn hoặc bằng đến ngày.';
  if (toDate > toDateInput(new Date())) return 'Đến ngày không được sau hôm nay.';
  if ((Date.parse(toDate) - Date.parse(fromDate)) / DAY_MS > MAX_REPORT_RANGE_DAYS) {
    return `Khoảng ngày tối đa là ${MAX_REPORT_RANGE_DAYS} ngày.`;
  }
  return null;
}
