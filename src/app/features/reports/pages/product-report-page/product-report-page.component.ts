import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';

import { AccessControlService } from '../../../../core/services/access-control.service';
import { ApiErrorMessageService } from '../../../../core/services/api-error-message.service';
import { ToastService } from '../../../../core/services/toast.service';
import { downloadFile } from '../../../../shared/utils/download-file';
import { loadAllPages } from '../../../../shared/utils/load-all-pages';
import { Category } from '../../../categories/models/category.model';
import { CategoryService } from '../../../categories/services/category.service';
import { ProductSummary } from '../../../products/models/product.model';
import { ProductService } from '../../../products/services/product.service';
import { ProductReportParams } from '../../models/report.model';
import { ReportService } from '../../services/report.service';
import { REPORT_PAGE_SIZES } from '../../../../core/constants/app.constants';

/** Báo cáo danh mục sản phẩm: chọn tham số, xem trước rồi xuất PDF. */
@Component({
  selector: 'app-product-report-page',
  templateUrl: './product-report-page.component.html',
  styleUrls: ['../reports-page/sales-detail-report.layout.scss']
})
export class ProductReportPageComponent implements OnInit, OnDestroy {
  readonly pageSizes = REPORT_PAGE_SIZES;
  readonly paramsForm: FormGroup;
  /** Tham số của số liệu đang hiển thị, tệp xuất ra dùng đúng tham số này. */
  params: ProductReportParams | null = null;
  isChoosingParams = false;
  /** Gồm cả danh mục đã tắt, vì báo cáo có thể cần sản phẩm của các danh mục đó. */
  categories: Category[] = [];
  rows: ProductSummary[] = [];
  page = 0;
  size = 20;
  totalElements = 0;
  totalPages = 0;
  isLoadingPreview = false;
  previewError: string | null = null;
  isExporting = false;
  private categoriesRequest?: Subscription;
  private previewRequest?: Subscription;

  constructor(
    fb: FormBuilder,
    private readonly reportService: ReportService,
    private readonly productService: ProductService,
    private readonly categoryService: CategoryService,
    private readonly accessControl: AccessControlService,
    private readonly toastService: ToastService,
    private readonly apiErrorMessage: ApiErrorMessageService
  ) {
    this.paramsForm = fb.group({ categoryId: [''], status: [''] });
  }

  ngOnInit(): void {
    this.openParams();
    this.categoriesRequest = loadAllPages(page => this.categoryService.getCategories(page, 100)).subscribe({
      next: categories => this.categories = categories,
      error: () => this.toastService.error('Không thể tải danh mục sản phẩm')
    });
  }

  ngOnDestroy(): void {
    this.categoriesRequest?.unsubscribe();
    this.previewRequest?.unsubscribe();
  }

  get canCreateReport(): boolean {
    return this.accessControl.can('REPORT_CREATE');
  }

  get categoryName(): string {
    if (!this.params?.categoryId) return 'Tất cả danh mục';
    return this.categories.find(category => category.id === this.params?.categoryId)?.name || '';
  }

  openParams(): void {
    this.paramsForm.reset(this.params ?? { categoryId: '', status: '' });
    this.isChoosingParams = true;
  }

  viewReport(): void {
    this.params = this.paramsForm.value;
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
    this.isExporting = true;
    this.reportService.exportProducts(this.params)
      .pipe(finalize(() => this.isExporting = false)).subscribe({
      next: response => {
        if (response.status === 202) {
          this.toastService.exportQueued();
        } else if (response.body?.size) {
          downloadFile(response.body, 'bao-cao-san-pham.pdf');
          this.toastService.success('Đã tải báo cáo xuống');
        }
      },
      error: error => this.toastService.error(this.apiErrorMessage.resolve(error, 'Không thể kết xuất báo cáo'))
    });
  }

  private loadPreview(page: number): void {
    if (!this.params) return;
    const { categoryId, status } = this.params;
    this.previewRequest?.unsubscribe();
    this.previewError = null;
    this.isLoadingPreview = true;
    this.previewRequest = this.productService.getProductSummaries(page, this.size, '', categoryId, status, false)
      .pipe(finalize(() => this.isLoadingPreview = false))
      .subscribe({
        next: result => {
          this.rows = result.content || [];
          this.page = page;
          this.totalElements = result.totalElements;
          this.totalPages = result.totalPages;
        },
        error: error => {
          this.rows = [];
          this.totalElements = 0;
          this.totalPages = 0;
          this.previewError = this.apiErrorMessage.resolve(error, 'Không thể tải số liệu. Vui lòng thử lại.');
        }
      });
  }
}
