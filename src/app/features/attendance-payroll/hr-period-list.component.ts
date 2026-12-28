import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin, of, Subscription } from 'rxjs';

import { ToastService } from '../../core/services/toast.service';
import { ApiError } from '../../shared/models/api-error.model';
import { SharedModule } from '../../shared/shared.module';
import {
  AttendanceMode, AttendancePayrollService, BranchOption, Entry, MonthView, PayrollLine, PayrollPayment, PeriodFilter, PeriodListType,
  PeriodOverview
} from './attendance-payroll.service';
import { HR_PAGES, hrDetailPath, HrPage } from './hr-navigation';
import { APP_LOCALE } from '../../core/constants/app.constants';

interface DayColumn {
  date: string;
  number: number;
  weekday: string;
  weekend: boolean;
}

interface CalendarRow {
  name: string;
  code: string;
  cells: Map<string, string>;
  total: string;
}

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Đang mở', CLOSED: 'Đã chốt', DRAFT: 'Nháp', CONFIRMED: 'Đã xác nhận',
  UNPAID: 'Chưa trả', PARTIAL: 'Trả một phần', PAID: 'Đã trả đủ'
};

const emptyView = (): PeriodFilter => ({ branchId: '', from: '', to: '', status: '', page: 0, size: 10 });

/** Bộ lọc và trang đang xem của từng màn, giữ lại để quay về đúng chỗ sau khi mở một bảng. */
const savedViews: Partial<Record<HrPage, PeriodFilter>> = {};

/** Danh sách bảng theo tháng ở trên, chi tiết của bảng đang chọn ở dưới. */
@Component({
  selector: 'app-hr-period-list',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './hr-period-list.component.html',
  styleUrls: ['./hr-period-list.component.scss']
})
export class HrPeriodListComponent implements OnInit, OnDestroy {
  readonly page: HrPage;
  readonly statusLabels = STATUS_LABELS;
  readonly pageSizes = [10, 20, 50];
  /** Số cột của dòng trống dùng để kẻ ô kín phần còn lại của bảng. */
  readonly listColumns: unknown[];
  readonly detailColumns: unknown[];

  view: PeriodFilter;
  showFilter = false;
  branches: BranchOption[] = [];
  periods: PeriodOverview[] = [];
  totalItems = 0;
  totalPages = 0;
  loading = false;
  error = '';

  selected?: PeriodOverview;
  monthView?: MonthView;
  detailError = '';
  modes: AttendanceMode[] = [];
  mode: AttendanceMode = 'HOUR';
  days: DayColumn[] = [];
  calendarRows: CalendarRow[] = [];

  private paidByLine = new Map<string, number>();
  private listRequest?: Subscription;
  private detailRequest?: Subscription;

  constructor(
    private readonly api: AttendancePayrollService,
    private readonly toast: ToastService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {
    this.page = this.route.snapshot.data['page'] as HrPage;
    this.view = savedViews[this.page] ?? emptyView();
    this.showFilter = this.isFiltered;
    this.listColumns = Array(this.page === 'attendance' ? 9 : this.page === 'summary' ? 8 : 7);
    this.detailColumns = Array(this.page === 'summary' ? 10 : this.page === 'payroll' ? 9 : 6);
  }

  ngOnInit(): void {
    void this.initialize();
  }

  ngOnDestroy(): void {
    this.listRequest?.unsubscribe();
    this.detailRequest?.unsubscribe();
  }

  get title(): string { return HR_PAGES[this.page].label; }
  get isPayrollPage(): boolean { return this.page === 'payroll' || this.page === 'payments'; }
  get isFiltered(): boolean { return !!(this.view.branchId || this.view.from || this.view.to || this.view.status); }
  get canAdd(): boolean {
    return (this.page === 'attendance' || this.page === 'payroll') && this.manageableBranches.length > 0;
  }

  get statusOptions(): string[] {
    if (this.page === 'payments') return ['UNPAID', 'PARTIAL', 'PAID'];
    return this.page === 'payroll' ? ['DRAFT', 'CONFIRMED'] : ['OPEN', 'CLOSED'];
  }

  get openLabel(): string {
    const period = this.selected;
    if (!period || !this.canManage(period.branchId)) return 'Xem';
    if (this.page === 'summary') return period.status === 'OPEN' ? 'Đối chiếu và chốt công' : 'Xem';
    if (this.page === 'payments') return this.statusOf(period) === 'PAID' ? 'Xem' : 'Thanh toán';
    return ['OPEN', 'DRAFT'].includes(this.statusOf(period)) ? 'Sửa' : 'Xem';
  }

  async initialize(): Promise<void> {
    try {
      const branches = await firstValueFrom(this.api.branches());
      this.branches = branches.filter(branch =>
        HR_PAGES[this.page].permissions.some(permission => branch.permissions.includes(permission)));
      if (!this.branches.some(branch => branch.id === this.view.branchId)) this.view.branchId = '';
      this.loadPage(this.view.page);
    } catch (error) {
      this.error = this.message(error as ApiError);
    }
  }

  loadPage(page: number): void {
    this.view.page = page;
    savedViews[this.page] = this.view;
    this.loading = true;
    this.error = '';
    this.listRequest?.unsubscribe();
    this.listRequest = this.api.periods(this.listType, this.view).subscribe({
      next: result => {
        this.loading = false;
        this.periods = result.content;
        this.totalItems = result.totalElements;
        this.totalPages = result.totalPages;
        this.selectFromUrl();
      },
      error: (error: ApiError) => {
        this.loading = false;
        this.periods = [];
        this.totalItems = 0;
        this.error = this.message(error);
        this.select(undefined);
      }
    });
  }

  changePageSize(size: number): void {
    this.view.size = size;
    this.loadPage(0);
  }

  resetFilters(): void {
    this.view = { ...emptyView(), size: this.view.size };
    this.loadPage(0);
  }

  select(period: PeriodOverview | undefined): void {
    if (period && period === this.selected) return;
    this.selected = period;
    this.monthView = undefined;
    this.detailError = '';
    this.modes = [];
    this.calendarRows = [];
    this.detailRequest?.unsubscribe();
    if (!period) return;

    this.days = this.daysOf(this.monthOf(period));
    // Giữ dòng đang chọn trên đường dẫn để quay lại đúng dòng sau khi mở bảng.
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { branchId: period.branchId, month: this.monthOf(period) }, replaceUrl: true
    });
    const payrollId = this.page === 'payments' ? period.payroll?.id : undefined;
    this.detailRequest = forkJoin({
      // Không che màn hình khi tải để bấm đúp vào dòng vẫn mở được bảng.
      monthView: this.api.month(period.branchId, this.monthOf(period), false),
      payments: payrollId ? this.api.payments(payrollId) : of([])
    }).subscribe({
      next: result => this.showDetail(result.monthView, result.payments),
      error: (error: ApiError) => this.detailError = this.message(error)
    });
  }

  open(period: PeriodOverview | undefined): void {
    if (period) this.openDetail(period.branchId, this.monthOf(period));
  }

  /** Mở màn lập bảng cho tháng gần nhất chưa có bảng. */
  async add(): Promise<void> {
    try {
      if (this.page === 'payroll') await this.addPayroll();
      else await this.addAttendance();
    } catch (error) {
      this.toast.error(this.message(error as ApiError));
    }
  }

  setMode(mode: AttendanceMode): void {
    this.mode = mode;
    this.buildCalendar();
  }

  statusOf(period: PeriodOverview): string {
    if (this.page === 'payments' && period.payroll) {
      if (period.payroll.paid >= period.payroll.total) return 'PAID';
      return period.payroll.paid > 0 ? 'PARTIAL' : 'UNPAID';
    }
    return this.page === 'payroll' && period.payroll ? period.payroll.status : period.status;
  }

  paid(line: PayrollLine): number { return this.paidByLine.get(line.id) ?? 0; }

  duration(minutes: number): string {
    const rest = minutes % 60;
    return Math.floor(minutes / 60) + ' giờ' + (rest ? ' ' + rest + ' phút' : '');
  }

  private get listType(): PeriodListType {
    if (this.page === 'payroll') return 'PAYROLL';
    return this.page === 'payments' ? 'PAYMENT' : 'ATTENDANCE';
  }

  private get manageableBranches(): BranchOption[] {
    return this.branches.filter(branch => (!this.view.branchId || branch.id === this.view.branchId) && this.canManage(branch.id));
  }

  private canManage(branchId: string): boolean {
    const permission = this.isPayrollPage ? 'PAYROLL_MANAGE' : 'ATTENDANCE_MANAGE';
    return this.branches.find(branch => branch.id === branchId)?.permissions.includes(permission) ?? false;
  }

  /** Lập lương cho kỳ mới nhất đã chốt công mà chưa có bảng lương. */
  private async addPayroll(): Promise<void> {
    const filter = { ...emptyView(), branchId: this.view.branchId, size: 100 };
    const pending = await firstValueFrom(this.api.periods('PAYROLL_PENDING', filter));
    const period = pending.content.find(item => this.canManage(item.branchId));
    if (period) this.open(period);
    else this.toast.info('Chưa có kỳ công đã chốt nào cần lập bảng lương. Hãy chốt công trước.');
  }

  /** Mở tháng đầu tiên chưa có bảng chấm công, tính từ tháng này. */
  private async addAttendance(): Promise<void> {
    const branches = this.manageableBranches;
    const branch = branches.find(item => item.id === this.selected?.branchId) ?? branches[0];
    const filter = { ...emptyView(), branchId: branch.id, from: this.monthFromNow(0), size: 100 };
    const opened = await firstValueFrom(this.api.periods('ATTENDANCE', filter));
    const months = opened.content.map(period => this.monthOf(period));
    let offset = 0;
    while (months.includes(this.monthFromNow(offset))) offset++;
    // Bảng mới nằm ở đầu danh sách nên quay về trang đầu, bỏ bộ lọc.
    savedViews[this.page] = emptyView();
    this.openDetail(branch.id, this.monthFromNow(offset));
  }

  // Chọn lại dòng ghi trên đường dẫn, nếu không có thì chọn dòng đầu.
  private selectFromUrl(): void {
    const query = this.route.snapshot.queryParamMap;
    const period = this.periods.find(item =>
      item.branchId === query.get('branchId') && this.monthOf(item) === query.get('month'));
    this.select(period ?? this.periods[0]);
  }

  private showDetail(monthView: MonthView, payments: PayrollPayment[]): void {
    this.monthView = monthView;
    this.paidByLine = new Map();
    for (const payment of payments) {
      this.paidByLine.set(payment.lineId, (this.paidByLine.get(payment.lineId) ?? 0) + payment.amount);
    }
    const used = monthView.entries.map(entry => entry.mode ?? 'HOUR');
    this.modes = (['HOUR', 'SESSION'] as AttendanceMode[]).filter(mode => used.includes(mode));
    if (!this.modes.includes(this.mode)) this.mode = this.modes[0] ?? 'HOUR';
    this.buildCalendar();
  }

  /** Gom các ca theo nhân viên, mỗi nhân viên là một dòng của lưới ngày. */
  private buildCalendar(): void {
    const byEmployee = new Map<string, Entry[]>();
    for (const entry of this.monthView?.entries ?? []) {
      if ((entry.mode ?? 'HOUR') !== this.mode) continue;
      byEmployee.set(entry.employeeId, [...(byEmployee.get(entry.employeeId) ?? []), entry]);
    }
    this.calendarRows = [...byEmployee.values()].map(entries => ({
      name: entries[0].employeeName,
      code: entries[0].externalCode,
      cells: new Map(this.days.map(day => [day.date, this.cellText(entries.filter(entry => entry.workDate === day.date))])),
      total: this.mode === 'SESSION'
        ? entries.reduce((sum, entry) => sum + (entry.sessionUnits ?? 0), 0).toLocaleString(APP_LOCALE) + ' buổi'
        : this.duration(entries.reduce((sum, entry) => sum + entry.workMinutes, 0))
    })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  private cellText(entries: Entry[]): string {
    if (!entries.length) return '';
    if (this.mode === 'SESSION') return entries.map(entry => entry.symbolCode).join(', ');
    const minutes = entries.reduce((sum, entry) => sum + entry.workMinutes, 0);
    return minutes ? Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') : 'Vắng';
  }

  private daysOf(monthText: string): DayColumn[] {
    const [year, month] = monthText.split('-').map(Number);
    return Array.from({ length: new Date(year, month, 0).getDate() }, (_, index) => {
      const weekday = new Date(year, month - 1, index + 1).getDay();
      return {
        date: monthText + '-' + String(index + 1).padStart(2, '0'),
        number: index + 1,
        weekday: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][weekday],
        weekend: weekday === 0 || weekday === 6
      };
    });
  }

  private openDetail(branchId: string, month: string): void {
    void this.router.navigate([hrDetailPath(this.page)], { queryParams: { branchId, month } });
  }

  private monthOf(period: PeriodOverview): string { return period.month.slice(0, 7); }

  private monthFromNow(offset: number): string {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
  }

  private message(error?: ApiError): string {
    return error?.fieldErrors?.[0]?.message || error?.message || 'Không thể tải dữ liệu. Hãy thử lại.';
  }
}
