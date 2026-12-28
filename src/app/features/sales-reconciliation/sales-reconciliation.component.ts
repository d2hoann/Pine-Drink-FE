import { Component, OnDestroy, OnInit } from '@angular/core';
import { Observable, Subject, finalize, takeUntil } from 'rxjs';

import { TABLE_PAGE_SIZES } from '../../core/constants/app.constants';
import { AccessControlService } from '../../core/services/access-control.service';
import { ApiErrorMessageService } from '../../core/services/api-error-message.service';
import { ToastService } from '../../core/services/toast.service';
import { downloadFile } from '../../shared/utils/download-file';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.service';
import { ApiError } from '../../shared/models/api-error.model';
import { PageResponse } from '../../shared/models/page-response.model';
import { SharedModule } from '../../shared/shared.module';
import {
  BranchOption, CashClosing, Channel, ChannelTotal, ClosedChannel, ClosingFileFormat, DailyReconciliation, ReconciliationPayment,
  RECONCILIATION_CHANNEL_LABELS, SalesReconciliationService
} from './sales-reconciliation.service';

type View = 'reconciliation' | 'closing' | 'history';

@Component({
  selector: 'app-sales-reconciliation',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './sales-reconciliation.component.html',
  styleUrls: ['./sales-reconciliation.component.scss']
})
export class SalesReconciliationComponent implements OnInit, OnDestroy {
  private readonly destroyed = new Subject<void>();
  readonly labels = RECONCILIATION_CHANNEL_LABELS;
  readonly channels = Object.keys(this.labels) as Channel[];
  readonly today = this.dateInput(new Date());
  readonly canExport = this.accessControl.canAll(['REPORT_CREATE', 'REPORT_VIEW']);
  readonly tabs: { id: View; label: string }[] = [
    { id: 'reconciliation', label: 'Bảng đối soát' },
    { id: 'closing', label: 'Phiếu chốt quỹ' },
    { id: 'history', label: 'Lịch sử chốt quỹ' }
  ];

  view: View = 'reconciliation';
  branches: BranchOption[] = [];
  branchId = '';
  date = this.today;
  fromDate = this.today.slice(0, 8) + '01';
  toDate = this.today;
  appliedRange: { branchId: string; fromDate: string; toDate: string } | null = null;
  daily: DailyReconciliation | null = null;
  payments: PageResponse<ReconciliationPayment> | null = null;
  history: PageResponse<CashClosing> | null = null;
  readonly pageSizes = TABLE_PAGE_SIZES;
  paymentPageSize = 20;
  historyPageSize = 20;
  openingCash: number | null = 0;
  actualAmounts: Partial<Record<Channel, number | null>> = {};
  note = '';
  loading = false;
  exporting = false;
  error = '';
  feedback = '';

  constructor(
    private readonly service: SalesReconciliationService,
    private readonly confirmation: ConfirmDialogService,
    private readonly accessControl: AccessControlService,
    private readonly toastService: ToastService,
    private readonly apiErrorMessage: ApiErrorMessageService
  ) {}

  ngOnInit(): void {
    this.request(this.service.branches(), branches => {
      this.branches = branches;
      this.branchId = branches[0]?.id || '';
    }, 'Không thể tải chi nhánh.', () => this.reload());
  }

  ngOnDestroy(): void {
    this.destroyed.next();
    this.destroyed.complete();
  }

  get branch(): BranchOption | undefined {
    return this.branches.find(branch => branch.id === this.branchId);
  }

  get closing(): CashClosing | null {
    return this.daily?.closing || null;
  }

  get txCount(): number {
    return this.daily?.totals.reduce((sum, row) => sum + row.transactionCount, 0) || 0;
  }

  get txAmount(): number {
    return this.daily?.totals.reduce((sum, row) => sum + row.paidAmount, 0) || 0;
  }

  get historyRangeApplied(): boolean {
    return this.appliedRange?.branchId === this.branchId
      && this.appliedRange.fromDate === this.fromDate && this.appliedRange.toDate === this.toDate;
  }

  changeView(view: View): void {
    if (view === this.view) return;
    this.view = view;
    this.reload();
  }

  reload(): void {
    if (!this.branchId || this.loading) return;
    this.feedback = '';
    if (this.view === 'history') {
      this.loadHistory(0);
      return;
    }
    this.daily = null;
    this.payments = null;
    if (!this.date || this.date > this.today) return;
    this.request(this.service.overview(this.branchId, this.date), result => {
      this.daily = result;
      this.openingCash = result.closing?.openingCash ?? 0;
      this.actualAmounts = Object.fromEntries(result.closing?.channels.map(row => [row.channel, row.actualAmount]) || []);
      this.note = result.closing?.note || '';
    }, 'Không thể tải số liệu đối soát.', () => {
      if (this.view === 'reconciliation' && this.txCount > 0) this.loadPayments(0);
    });
  }

  loadPayments(page: number): void {
    this.request(this.service.payments(this.branchId, this.date, page, this.paymentPageSize),
      rows => (this.payments = rows), 'Không thể tải chi tiết giao dịch.');
  }

  loadHistory(page: number): void {
    if (!this.fromDate || !this.toDate || this.fromDate > this.toDate || this.toDate > this.today) {
      this.error = 'Vui lòng chọn khoảng ngày hợp lệ.';
      return;
    }
    this.request(this.service.history(this.branchId, this.fromDate, this.toDate, page, this.historyPageSize), rows => {
      this.history = rows;
      this.appliedRange = { branchId: this.branchId, fromDate: this.fromDate, toDate: this.toDate };
    }, 'Không thể tải lịch sử chốt quỹ.');
  }

  openClosing(closing: CashClosing): void {
    this.date = closing.businessDate;
    this.changeView('closing');
  }

  total(channel: Channel): ChannelTotal | undefined {
    return this.daily?.totals.find(row => row.channel === channel);
  }

  savedChannel(channel: Channel): ClosedChannel | undefined {
    return this.closing?.channels.find(row => row.channel === channel);
  }

  statusLabel(closing: CashClosing | null): string {
    return closing?.status === 'APPROVED' ? 'Đã duyệt' : closing ? 'Chờ duyệt' : 'Chưa lập phiếu';
  }

  channelLabel(method: string): string {
    return method === 'VNPAY_QR' ? this.labels.VNPAY : this.labels[method as Channel] || method;
  }

  expected(channel: Channel): number {
    return (this.total(channel)?.paidAmount || 0) + (channel === 'CASH' ? this.openingCash || 0 : 0);
  }

  difference(channel: Channel): number | null {
    const actual = this.actualAmounts[channel];
    return actual == null ? null : Math.round((actual - this.expected(channel)) * 100) / 100;
  }

  cash(closing: CashClosing) {
    return closing.channels.find(row => row.channel === 'CASH');
  }

  differenceCount(closing: CashClosing): number {
    return closing.channels.filter(row => row.difference !== 0).length;
  }

  submit(): void {
    if (!this.daily || this.loading || this.openingCash == null || !this.branch?.canSubmit) return;
    const actualAmounts: Partial<Record<Channel, number>> = {};
    for (const channel of this.channels) {
      const value = this.actualAmounts[channel];
      if (value != null) actualAmounts[channel] = value;
    }
    this.feedback = '';
    this.request(this.service.submit(this.branchId, this.date, {
      basisToken: this.daily.basisToken, openingCash: this.openingCash, actualAmounts,
      note: this.note, version: this.closing?.version ?? null
    }), closing => this.updateClosing(closing, 'Đã gửi duyệt phiếu chốt quỹ.'), 'Không thể gửi duyệt phiếu.');
  }

  approve(): void {
    const version = this.closing?.version;
    if (version == null || !this.branch?.canApprove || this.loading || this.daily?.transactionsChanged) return;
    this.confirmation.confirm({
      title: 'Duyệt chốt quỹ',
      message: 'Sau khi duyệt, số liệu trên phiếu sẽ được khóa.',
      confirmText: 'Duyệt phiếu'
    }).pipe(takeUntil(this.destroyed)).subscribe(confirmed => {
      if (!confirmed) return;
      this.feedback = '';
      this.request(this.service.approve(this.branchId, this.date, version),
        closing => this.updateClosing(closing, 'Đã duyệt và khóa phiếu chốt quỹ.'), 'Không thể duyệt phiếu.');
    });
  }

  export(format: ClosingFileFormat): void {
    const isHistory = this.view === 'history';
    if (this.exporting || this.loading || (isHistory && !this.historyRangeApplied)) return;
    const fromDate = isHistory ? this.fromDate : this.date;
    const toDate = isHistory ? this.toDate : this.date;
    this.error = '';
    this.exporting = true;
    this.service.export(this.branchId, fromDate, toDate, format).pipe(
      takeUntil(this.destroyed), finalize(() => (this.exporting = false))
    ).subscribe({
      next: response => {
        if (response.status === 202) {
          this.toastService.exportQueued();
        } else if (response.body?.size) {
          downloadFile(response.body, `chot-quy-${fromDate}.${format.toLowerCase()}`);
          this.toastService.success('Đã tải báo cáo xuống');
        }
      },
      error: async (error: ApiError) => {
        // Request tải tệp trả lỗi dưới dạng Blob nên phải đọc ra mới có câu báo lỗi.
        let detail = {};
        try {
          detail = JSON.parse(await error.blob?.text() ?? '{}');
        } catch {
          // Nội dung không phải JSON thì dùng câu báo theo mã HTTP.
        }
        this.error = this.apiErrorMessage.resolve({ ...error, ...detail }, 'Không thể xuất tệp chốt quỹ.');
      }
    });
  }

  private updateClosing(closing: CashClosing, feedback: string): void {
    if (this.daily) {
      this.daily = { ...this.daily, closing, transactionsChanged: false };
      this.feedback = feedback;
    }
  }

  private request<T>(request: Observable<T>, onSuccess: (result: T) => void, errorMessage: string, afterSuccess?: () => void): void {
    this.loading = true;
    this.error = '';
    let succeeded = false;
    request.pipe(takeUntil(this.destroyed), finalize(() => {
      this.loading = false;
      if (succeeded) afterSuccess?.();
    })).subscribe({
      next: result => {
        succeeded = true;
        onSuccess(result);
      },
      error: (error: ApiError) => (this.error = this.apiErrorMessage.resolve(error, errorMessage))
    });
  }

  private dateInput(date: Date): string {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0')].join('-');
  }
}
