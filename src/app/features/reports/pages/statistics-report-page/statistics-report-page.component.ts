import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subscription, finalize } from 'rxjs';

import { AccessControlService } from '../../../../core/services/access-control.service';
import { ApiErrorMessageService } from '../../../../core/services/api-error-message.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downloadFile } from '../../../../shared/utils/download-file';
import { Branch } from '../../../branches/models/branch.model';
import { BranchService } from '../../../branches/services/branch.service';
import { BestSellerReport, RevenueReport, StatisticsReportKind, StatisticsReportRequest } from '../../models/report.model';
import { ReportService } from '../../services/report.service';
import { REPORT_PAGE_SIZES } from '../../../../core/constants/app.constants';

/** Báo cáo tổng hợp bán hàng: doanh thu theo chi nhánh hoặc sản phẩm bán chạy, tùy theo route. */
@Component({
  selector: 'app-statistics-report-page',
  templateUrl: './statistics-report-page.component.html',
  styleUrls: ['../reports-page/sales-detail-report.layout.scss']
})
export class StatisticsReportPageComponent implements OnInit, OnDestroy {
  readonly pageSizes = REPORT_PAGE_SIZES;
  readonly kind: StatisticsReportKind = this.route.snapshot.data['kind'];
  readonly title = this.kind === 'revenue' ? 'Báo cáo doanh thu theo chi nhánh' : 'Báo cáo sản phẩm bán chạy';
  readonly today = this.toDateInput(new Date());
  readonly filterForm: FormGroup;
  branches: Branch[] = [];
  revenue: RevenueReport | null = null;
  bestSellers: BestSellerReport | null = null;
  selectedFormat: 'PDF' | 'XLSX' = 'PDF';
  page = 0;
  size = 20;
  isLoading = false;
  loadError: string | null = null;
  isExporting = false;
  /** Bộ lọc của số liệu đang hiển thị, tệp xuất ra dùng đúng bộ lọc này. */
  applied: StatisticsReportRequest | null = null;
  private branchesRequest?: Subscription;
  private previewRequest?: Subscription;

  constructor(
    fb: FormBuilder,
    private readonly route: ActivatedRoute,
    private readonly reportService: ReportService,
    private readonly branchService: BranchService,
    private readonly accessControl: AccessControlService,
    private readonly toastService: ToastService,
    private readonly apiErrorMessage: ApiErrorMessageService
  ) {
    this.filterForm = fb.group({
      branchId: [''],
      fromDate: ['', Validators.required],
      toDate: ['', Validators.required],
      ...(this.kind === 'revenue' ? { groupBy: ['DAY'] } : { sortBy: ['QUANTITY'], limit: [10] })
    });
  }

  ngOnInit(): void {
    this.branchesRequest = this.branchService.getActiveBranchOptions().subscribe({
      next: branches => this.branches = branches,
      error: () => this.toastService.error('Không thể tải danh sách chi nhánh')
    });
    this.resetFilter();
  }

  ngOnDestroy(): void {
    this.branchesRequest?.unsubscribe();
    this.previewRequest?.unsubscribe();
  }

  get canCreateReport(): boolean {
    return this.accessControl.can('REPORT_CREATE');
  }

  get rowCount(): number {
    return (this.revenue ?? this.bestSellers)?.rows.length ?? 0;
  }

  get totalPages(): number {
    return Math.ceil(this.rowCount / this.size);
  }

  get revenueRows(): RevenueReport['rows'] {
    return this.revenue?.rows.slice(this.page * this.size, (this.page + 1) * this.size) ?? [];
  }

  get bestSellerRows(): BestSellerReport['rows'] {
    return this.bestSellers?.rows.slice(this.page * this.size, (this.page + 1) * this.size) ?? [];
  }

  resetFilter(): void {
    const now = new Date();
    this.filterForm.reset({
      branchId: '',
      fromDate: this.toDateInput(new Date(now.getFullYear(), now.getMonth(), 1)),
      toDate: this.today,
      groupBy: 'DAY',
      sortBy: 'QUANTITY',
      limit: 10
    });
    this.applyFilter();
  }

  applyFilter(): void {
    const filters = this.filterForm.value;
    if (this.filterForm.invalid || filters.fromDate > filters.toDate) {
      this.toastService.warning('Vui lòng chọn khoảng ngày hợp lệ');
      return;
    }
    const request: StatisticsReportRequest = { ...filters, branchId: filters.branchId || null, fileFormat: 'PDF' };
    this.previewRequest?.unsubscribe();
    this.isLoading = true;
    this.loadError = null;
    this.previewRequest = this.reportService.previewStatistics(this.kind, request)
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: report => {
          this.applied = request;
          this.page = 0;
          this.revenue = this.kind === 'revenue' ? report as RevenueReport : null;
          this.bestSellers = this.kind === 'revenue' ? null : report as BestSellerReport;
        },
        error: error => {
          this.applied = null;
          this.revenue = null;
          this.bestSellers = null;
          this.loadError = this.apiErrorMessage.resolve(error, 'Không thể tải số liệu. Vui lòng thử lại.');
        }
      });
  }

  changePageSize(size: number | string): void {
    this.size = Number(size);
    this.page = 0;
  }

  exportReport(): void {
    if (!this.applied || this.isExporting) return;
    const request = { ...this.applied, fileFormat: this.selectedFormat };
    this.isExporting = true;
    this.reportService.exportStatistics(this.kind, request)
      .pipe(finalize(() => this.isExporting = false))
      .subscribe({
        next: file => {
          const name = this.kind === 'revenue' ? 'doanh-thu-chi-nhanh' : 'san-pham-ban-chay';
          downloadFile(file, `${name}-${request.fromDate}-${request.toDate}.${request.fileFormat.toLowerCase()}`);
          this.toastService.success('Đã tải báo cáo xuống');
        },
        error: error => this.toastService.error(this.apiErrorMessage.resolve(error, 'Không thể kết xuất báo cáo'))
      });
  }

  private toDateInput(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
