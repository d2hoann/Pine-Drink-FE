import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subscription, finalize } from 'rxjs';

import { AccessControlService } from '../../../../core/services/access-control.service';
import { ApiErrorMessageService } from '../../../../core/services/api-error-message.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downloadFile } from '../../../../shared/utils/download-file';
import { Branch } from '../../../branches/models/branch.model';
import { BranchService } from '../../../branches/services/branch.service';
import {
  BestSellerReport, RevenueReport, StatisticsReportKind, StatisticsReportParams, StatisticsReportRequest
} from '../../models/report.model';
import { ReportService } from '../../services/report.service';
import { DEFAULT_REPORT_PERIOD, getReportPeriod, getReportPeriodError } from '../../utils/report-period';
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
  readonly paramsForm: FormGroup;
  /** Tham số của số liệu đang hiển thị, tệp xuất ra dùng đúng tham số này. */
  params: StatisticsReportParams | null = null;
  isChoosingParams = false;
  paramsError: string | null = null;
  branches: Branch[] = [];
  revenue: RevenueReport | null = null;
  bestSellers: BestSellerReport | null = null;
  selectedFormat: 'PDF' | 'XLSX' = 'PDF';
  page = 0;
  size = 20;
  isLoading = false;
  loadError: string | null = null;
  isExporting = false;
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
    this.paramsForm = fb.group({
      branchId: [''],
      period: [''],
      fromDate: [''],
      toDate: [''],
      ...(this.kind === 'revenue' ? { groupBy: ['DAY'] } : { sortBy: ['QUANTITY'], limit: [10] })
    });
  }

  ngOnInit(): void {
    this.openParams();
    this.branchesRequest = this.branchService.getActiveBranchOptions().subscribe({
      next: branches => this.branches = branches,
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

  get branchName(): string {
    if (!this.params?.branchId) return 'Tất cả chi nhánh';
    return this.branches.find(branch => branch.id === this.params?.branchId)?.name || '';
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

  openParams(): void {
    this.paramsForm.reset(this.params ?? {
      branchId: '',
      ...getReportPeriod(DEFAULT_REPORT_PERIOD),
      groupBy: 'DAY',
      sortBy: 'QUANTITY',
      limit: 10
    });
    this.paramsError = null;
    this.isChoosingParams = true;
  }

  viewReport(): void {
    const params: StatisticsReportParams = this.paramsForm.value;
    this.paramsError = getReportPeriodError(params);
    if (this.paramsError) return;

    this.params = params;
    this.isChoosingParams = false;
    this.loadReport(params);
  }

  changePageSize(size: number | string): void {
    this.size = Number(size);
    this.page = 0;
  }

  exportReport(): void {
    if (!this.params || this.isExporting) return;
    const request = this.buildRequest(this.params);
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

  private loadReport(params: StatisticsReportParams): void {
    this.previewRequest?.unsubscribe();
    this.isLoading = true;
    this.loadError = null;
    this.revenue = null;
    this.bestSellers = null;
    this.page = 0;
    this.previewRequest = this.reportService.previewStatistics(this.kind, this.buildRequest(params))
      .pipe(finalize(() => this.isLoading = false))
      .subscribe({
        next: report => {
          if (this.kind === 'revenue') this.revenue = report as RevenueReport;
          else this.bestSellers = report as BestSellerReport;
        },
        error: error => this.loadError = this.apiErrorMessage.resolve(error, 'Không thể tải số liệu. Vui lòng thử lại.')
      });
  }

  private buildRequest({ period, ...params }: StatisticsReportParams): StatisticsReportRequest {
    return { ...params, branchId: params.branchId || null, fileFormat: this.selectedFormat };
  }
}
