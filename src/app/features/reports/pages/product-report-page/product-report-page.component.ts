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
import { ReportService } from '../../services/report.service';
import { REPORT_PAGE_SIZES } from '../../../../core/constants/app.constants';

/** Báo cáo danh mục sản phẩm: xem trước theo bộ lọc và xuất PDF. */
@Component({
  selector: 'app-product-report-page',
  templateUrl: './product-report-page.component.html',
  styleUrls: ['../reports-page/sales-detail-report.layout.scss']
})
export class ProductReportPageComponent implements OnInit, OnDestroy {
  readonly pageSizes = REPORT_PAGE_SIZES;
  readonly filterForm: FormGroup;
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
  /** Bộ lọc của dữ liệu đang hiển thị, tệp xuất ra dùng đúng bộ lọc này. */
  private appliedFilters = { categoryId: '', status: '' };

  constructor(
    fb: FormBuilder,
    private readonly reportService: ReportService,
    private readonly productService: ProductService,
    private readonly categoryService: CategoryService,
    private readonly accessControl: AccessControlService,
    private readonly toastService: ToastService,
    private readonly apiErrorMessage: ApiErrorMessageService
  ) {
    this.filterForm = fb.group({ categoryId: [''], status: [''] });
  }

  ngOnInit(): void {
    this.categoriesRequest = loadAllPages(page => this.categoryService.getCategories(page, 100)).subscribe({
      next: categories => this.categories = categories,
      error: () => this.toastService.error('Không thể tải danh mục sản phẩm')
    });
    this.applyFilter();
  }

  ngOnDestroy(): void {
    this.categoriesRequest?.unsubscribe();
    this.previewRequest?.unsubscribe();
  }

  get canCreateReport(): boolean {
    return this.accessControl.can('REPORT_CREATE');
  }

  applyFilter(): void {
    const { categoryId, status } = this.filterForm.value;
    this.appliedFilters = { categoryId: categoryId || '', status: status || '' };
    this.loadPreview(0);
  }

  resetFilter(): void {
    this.filterForm.reset({ categoryId: '', status: '' });
    this.applyFilter();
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
    if (this.isExporting) return;
    this.isExporting = true;
    this.reportService.exportProducts(this.appliedFilters)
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
    const { categoryId, status } = this.appliedFilters;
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
          this.previewError = this.apiErrorMessage.resolve(error, 'Không thể tải dữ liệu xem trước. Vui lòng thử lại.');
        }
      });
  }
}
