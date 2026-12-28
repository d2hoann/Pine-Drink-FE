import { Component, OnDestroy, ViewChild } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Subscription, finalize, forkJoin } from 'rxjs';

import { PageResponse } from '../../../../shared/models/page-response.model';
import { ProductPickerComponent } from '../../components/product-picker/product-picker.component';
import { ProductVariantSummary } from '../../models/product-variant.model';
import { ProductVariantService } from '../../services/product-variant.service';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { ToastService } from '../../../../core/services/toast.service';
import { formatCurrency } from '../../../../shared/utils/format-money';
import { CARD_PAGE_SIZES, REQUIRED_FIELDS_MESSAGE } from '../../../../core/constants/app.constants';

@Component({
  selector: 'app-product-variants-page',
  templateUrl: './product-variants-page.component.html',
  styleUrls: ['./product-variants-page.component.scss']
})
export class ProductVariantsPageComponent implements OnDestroy {
  @ViewChild(ProductPickerComponent) private productPicker!: ProductPickerComponent;

  pageSize = 12;
  readonly pageSizeOptions = CARD_PAGE_SIZES;
  readonly defaultSizeSet = [
    { label: 'M', priceDelta: 0 },
    { label: 'L', priceDelta: 5000 },
    { label: 'XL', priceDelta: 10000 }
  ];

  readonly form = this.formBuilder.nonNullable.group({
    variantName: ['', [Validators.required, Validators.maxLength(100)]],
    sizeLabel: ['', [Validators.maxLength(30)]],
    priceDelta: [0, [Validators.min(0)]],
    displayOrder: [0, [Validators.min(0)]],
    status: ['ACTIVE' as ProductVariantSummary['status']]
  });

  selectedProductId = '';
  variants: ProductVariantSummary[] = [];
  pageData: PageResponse<ProductVariantSummary> = this.createEmptyPage();
  selectedVariant: ProductVariantSummary | null = null;
  loading = false;
  loadingDetail = false;
  saving = false;
  drawerOpen = false;
  errorMessage = '';

  private variantListRequest?: Subscription;
  private variantDetailRequest?: Subscription;

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly variantService: ProductVariantService,
    private readonly confirmDialog: ConfirmDialogService,
    private readonly toast: ToastService
  ) {}

  ngOnDestroy(): void {
    this.variantListRequest?.unsubscribe();
    this.variantDetailRequest?.unsubscribe();
  }

  get activeCount(): number {
    return this.variants.filter((variant) => variant.status === 'ACTIVE').length;
  }

  get inactiveCount(): number {
    return this.variants.filter((variant) => variant.status === 'INACTIVE').length;
  }

  get nextDisplayOrder(): number {
    const maxOrder = this.variants.reduce((max, variant) => Math.max(max, variant.displayOrder || 0), 0);
    return maxOrder + 1;
  }

  onProductChange(productId: string): void {
    this.variantDetailRequest?.unsubscribe();
    this.selectedProductId = productId;
    this.variants = [];
    this.pageData = this.createEmptyPage();
    this.closeDrawer();
    this.loadVariants(0);
  }

  openCreateDrawer(): void {
    if (!this.selectedProductId) {
      this.errorMessage = 'Vui lòng chọn sản phẩm trước khi tạo biến thể.';
      return;
    }

    this.selectedVariant = null;
    this.form.reset({ variantName: '', sizeLabel: '', priceDelta: 0, displayOrder: this.nextDisplayOrder, status: 'ACTIVE' });
    this.drawerOpen = true;
  }

  openEditDrawer(variant: ProductVariantSummary): void {
    if (!this.selectedProductId) { return; }

    this.variantDetailRequest?.unsubscribe();
    this.loadingDetail = true;
    this.errorMessage = '';
    this.variantDetailRequest = this.variantService.getVariant(this.selectedProductId, variant.id)
      .pipe(finalize(() => (this.loadingDetail = false)))
      .subscribe({
        next: (detail) => {
          this.selectedVariant = detail;
          this.form.reset({
            variantName: detail.variantName,
            sizeLabel: detail.sizeLabel || '',
            priceDelta: detail.priceDelta || 0,
            displayOrder: detail.displayOrder || 0,
            status: detail.status
          });
          this.drawerOpen = true;
        },
        error: () => {
          this.errorMessage = 'Không tải được chi tiết biến thể.';
        }
      });
  }

  closeDrawer(): void {
    if (this.saving) { return; }
    this.drawerOpen = false;
    this.selectedVariant = null;
  }

  saveVariant(): void {
    if (!this.selectedProductId || this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error(REQUIRED_FIELDS_MESSAGE);
      return;
    }

    const { status, ...payload } = this.form.getRawValue();
    this.saving = true;
    this.errorMessage = '';

    const request$ = this.selectedVariant
      ? this.variantService.updateVariant(this.selectedProductId, this.selectedVariant.id, { ...payload, status })
      : this.variantService.createVariant(this.selectedProductId, payload);

    request$
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.drawerOpen = false;
          this.loadVariants(this.pageData.page);
        },
        error: () => {
          this.errorMessage = 'Không lưu được biến thể. Vui lòng kiểm tra dữ liệu hoặc quyền thao tác.';
        }
      });
  }

  createDefaultSizeSet(): void {
    if (!this.selectedProductId) {
      this.errorMessage = 'Vui lòng chọn sản phẩm trước khi tạo các kích cỡ mẫu.';
      return;
    }

    const existingSizes = new Set(this.variants.map((variant) => (variant.sizeLabel || '').trim().toUpperCase()));
    const sizesToCreate = this.defaultSizeSet.filter((size) => !existingSizes.has(size.label));

    if (!sizesToCreate.length) {
      this.errorMessage = 'Sản phẩm này đã có đủ kích cỡ M, L và XL.';
      return;
    }

    const baseOrder = this.nextDisplayOrder;
    this.saving = true;
    this.errorMessage = '';

    forkJoin(sizesToCreate.map((size, index) => this.variantService.createVariant(this.selectedProductId, {
      variantName: `Kích cỡ ${size.label}`,
      sizeLabel: size.label,
      priceDelta: size.priceDelta,
      displayOrder: baseOrder + index
    })))
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => this.loadVariants(0),
        error: () => {
          this.errorMessage = 'Không tạo được bộ kích cỡ M/L/XL. Vui lòng thử lại.';
        }
      });
  }


  deleteVariant(variant: ProductVariantSummary): void {
    if (!this.selectedProductId) { return; }

    this.confirmDialog.confirm({
      title: 'Xác nhận xóa biến thể?',
      message: `Biến thể ${variant.variantName} sẽ bị xóa vĩnh viễn khỏi sản phẩm.`,
      description: 'Thao tác này không thể hoàn tác.',
      confirmText: 'Xóa vĩnh viễn',
      cancelText: 'Hủy',
      type: 'danger',
      affectedItems: [variant.variantName]
    }).subscribe((confirmed) => {
      if (!confirmed) return;

      this.loading = true;
      this.errorMessage = '';

      this.variantService.deleteVariant(this.selectedProductId, variant.id)
        .pipe(finalize(() => (this.loading = false)))
        .subscribe({
          next: () => {
            const page = this.variants.length === 1 && this.pageData.page > 0 ? this.pageData.page - 1 : this.pageData.page;
            this.loadVariants(page);
          }
        });
    });
  }

  refresh(): void {
    if (this.selectedProductId) {
      this.loadVariants(this.pageData.page);
    } else {
      this.errorMessage = '';
      this.productPicker.reload();
    }
  }

  changePage(page: number): void {
    if (page < 0 || page >= this.pageData.totalPages || page === this.pageData.page || this.loading) {
      return;
    }

    this.loadVariants(page);
  }

  changePageSize(size: number): void {
    this.pageSize = Number(size) || 12;
    this.loadVariants(0);
  }

  trackVariant(_: number, variant: ProductVariantSummary): string {
    return variant.id;
  }

  readonly formatCurrency = formatCurrency;

  private loadVariants(page = 0): void {
    this.variantListRequest?.unsubscribe();
    if (!this.selectedProductId) {
      this.pageData = this.createEmptyPage(page);
      this.variants = [];
      return;
    }

    this.loading = true;
    this.errorMessage = '';

    this.variantListRequest = this.variantService.getVariants(this.selectedProductId, page, this.pageSize)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (pageResponse) => {
          this.pageData = this.normalizePage(pageResponse, page);
          this.variants = this.pageData.content;
        },
        error: () => {
          this.pageData = this.createEmptyPage(page);
          this.variants = [];
          this.errorMessage = 'Không tải được biến thể sản phẩm.';
        }
      });
  }

  private normalizePage(pageResponse: PageResponse<ProductVariantSummary> | null | undefined, page: number): PageResponse<ProductVariantSummary> {
    if (!pageResponse) { return this.createEmptyPage(page); }

    const content = Array.isArray(pageResponse.content) ? pageResponse.content : [];
    return {
      content,
      page: pageResponse.page ?? page,
      size: pageResponse.size ?? this.pageSize,
      totalElements: pageResponse.totalElements ?? content.length,
      totalPages: pageResponse.totalPages ?? (content.length ? 1 : 0),
      first: pageResponse.first ?? page === 0,
      last: pageResponse.last ?? true
    };
  }

  private createEmptyPage(page = 0): PageResponse<ProductVariantSummary> {
    return {
      content: [],
      page,
      size: this.pageSize,
      totalElements: 0,
      totalPages: 0,
      first: page === 0,
      last: true
    };
  }
}
