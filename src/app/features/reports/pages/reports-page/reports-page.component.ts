import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';

import { AccessControlService } from '../../../../core/services/access-control.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downloadFile } from '../../../../shared/utils/download-file';
import { Branch } from '../../../branches/models/branch.model';
import { BranchService } from '../../../branches/services/branch.service';
import { SalesDetailReportRequest, SalesDetailReportRow, SalesReportParams } from '../../models/report.model';
import { ReportService } from '../../services/report.service';
import { DEFAULT_REPORT_PERIOD, getReportPeriod, getReportPeriodError } from '../../utils/report-period';
import { APP_LOCALE, REPORT_PAGE_SIZES } from '../../../../core/constants/app.constants';

@Component({
  selector: 'app-reports-page',
  templateUrl: './reports-page.component.html',
  styleUrls: ['./sales-detail-report.layout.scss']
})
export class ReportsPageComponent implements OnInit, OnDestroy {
  readonly pageSizes = REPORT_PAGE_SIZES;
  readonly paramsForm: FormGroup;

  /** Tham số của số liệu đang hiển thị, tệp xuất ra dùng đúng tham số này. */
  params: SalesReportParams | null = null;
  isChoosingParams = false;
  paramsError: string | null = null;

  branches: Branch[] = [];
  rows: SalesDetailReportRow[] = [];
  selectedFormat: 'PDF' | 'XLSX' = 'PDF';

  page = 0;
  size = 20;
  totalElements = 0;
  totalPages = 0;
  isLoadingPreview = false;
  previewError: string | null = null;
  isExporting = false;

  private branchesRequest?: Subscription;
  private previewRequest?: Subscription;

  constructor(
    fb: FormBuilder,
    private readonly reportService: ReportService,
    private readonly branchService: BranchService,
    private readonly accessControl: AccessControlService,
    private readonly toastService: ToastService
  ) {
    this.paramsForm = fb.group({ branchId: [''], period: [''], fromDate: [''], toDate: [''], product: [null] });
  }

  ngOnInit(): void {
    this.openParams();
    this.branchesRequest = this.branchService.getActiveBranchOptions().subscribe({
      next: (branches) => {
        this.branches = branches;
        if (!this.paramsForm.value.branchId) this.paramsForm.patchValue({ branchId: branches[0]?.id || '' });
      },
      error: () => this.toastService.error('Không thể tải danh sách chi nhánh')
    });
  }

  ngOnDestroy(): void {
    this.branchesRequest?.unsubscribe();
    this.previewRequest?.unsubscribe();
  }

  get canCreateReport(): boolean {
    return this.accessControl.can('REPORT_CREATE');
  }

  get reportTotal(): number {
    return Number(this.rows[0]?.reportTotal || 0);
  }

  get branchName(): string {
    return this.branches.find((branch) => branch.id === this.params?.branchId)?.name || '';
  }

  openParams(): void {
    this.paramsForm.reset(this.params ?? {
      branchId: this.branches[0]?.id || '',
      ...getReportPeriod(DEFAULT_REPORT_PERIOD),
      product: null
    });
    this.paramsError = null;
    this.isChoosingParams = true;
  }

  viewReport(): void {
    const params: SalesReportParams = this.paramsForm.value;
    this.paramsError = params.branchId ? getReportPeriodError(params) : 'Vui lòng chọn chi nhánh.';
    if (this.paramsError) return;

    this.params = params;
    this.isChoosingParams = false;
    this.loadPreview(0);
  }

  goToPage(page: number): void {
    if (page < 0 || page >= this.totalPages || page === this.page || this.isLoadingPreview) return;
    this.loadPreview(page);
  }

  changePageSize(size: number | string): void {
    this.size = Number(size);
    this.loadPreview(0);
  }

  exportReport(): void {
    if (!this.params || this.isExporting) return;

    const request = this.buildRequest(this.params);
    this.isExporting = true;
    this.reportService.exportSalesDetail(request)
      .pipe(finalize(() => (this.isExporting = false)))
      .subscribe({
        next: (response) => {
          if (response.status === 202) {
            this.toastService.exportQueued();
          } else if (response.body?.size) {
            downloadFile(response.body, `bang-ke-chi-tiet-ban-hang.${request.fileFormat.toLowerCase()}`);
            this.toastService.success('Đã tải báo cáo xuống');
          }
        },
        error: (error) => this.toastService.error(this.errorMessage(error, 'Không thể kết xuất báo cáo'))
      });
  }

  formatDate(value: string): string {
    return value ? new Date(value).toLocaleString(APP_LOCALE) : '—';
  }

  orderTypeLabel(value: string): string {
    return value === 'DELIVERY' ? 'Giao hàng' : 'Tại quầy';
  }

  private loadPreview(page: number): void {
    if (!this.params) return;

    this.previewRequest?.unsubscribe();
    this.previewError = null;
    this.isLoadingPreview = true;
    this.previewRequest = this.reportService.previewSalesDetail(this.buildRequest(this.params), page, this.size)
      .pipe(finalize(() => (this.isLoadingPreview = false)))
      .subscribe({
        next: (result) => {
          this.rows = result.content || [];
          this.page = result.page;
          this.size = result.size;
          this.totalElements = result.totalElements;
          this.totalPages = result.totalPages;
        },
        error: (error) => {
          this.rows = [];
          this.totalElements = 0;
          this.totalPages = 0;
          this.previewError = this.errorMessage(error, 'Không thể tải số liệu. Vui lòng thử lại.');
        }
      });
  }

  private buildRequest(params: SalesReportParams): SalesDetailReportRequest {
    return {
      branchId: params.branchId,
      fromDate: params.fromDate,
      toDate: params.toDate,
      productId: params.product?.id || null,
      fileFormat: this.selectedFormat
    };
  }

  private errorMessage(error: unknown, fallback: string): string {
    const response = error as { message?: string; error?: { message?: string } } | null;
    return response?.error?.message || response?.message || fallback;
  }
}
