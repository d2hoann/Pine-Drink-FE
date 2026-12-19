import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Subscription, catchError, concatMap, finalize, from, of, tap } from 'rxjs';

import { ApiErrorMessageService } from '../../../../core/services/api-error-message.service';
import { Branch } from '../../../branches/models/branch.model';
import { BranchService } from '../../../branches/services/branch.service';
import { DailyStock, DailyStockLog } from '../../models/daily-stock.model';
import { ProductSummary } from '../../models/product.model';
import { ProductVariantSummary } from '../../models/product-variant.model';
import { DailyStockService } from '../../services/daily-stock.service';
import { ProductVariantService } from '../../services/product-variant.service';

interface StockRow {
  variantId: string;
  productName: string;
  variantName: string;
  sizeLabel?: string;
  displayOrder?: number;
  productId?: string;
  stock?: DailyStock;
}

function dateInput(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

@Component({
  selector: 'app-daily-stocks-page',
  templateUrl: './daily-stocks-page.component.html',
  styleUrls: ['./daily-stocks-page.component.scss']
})
export class DailyStocksPageComponent implements OnInit, OnDestroy {
  readonly copyForm = this.formBuilder.nonNullable.group({
    sourceDate: ['', Validators.required],
    overwrite: [false],
    reason: ['', Validators.maxLength(255)]
  });

  branches: Branch[] = [];
  selectedBranchId = '';
  selectedDate = dateInput(new Date());
  selectedProductId = '';
  visibleRows: StockRow[] = [];
  page = 0;
  readonly pageSize = 20;
  draftsOnly = false;
  readonly drafts = new Map<string, string>();
  readonly rowErrors = new Map<string, string>();
  quickQuantity = '';
  reason = '';

  branchLoading = false;
  stockLoading = false;
  variantsLoading = false;
  saving = false;
  copyOpen = false;
  branchError = '';
  stockError = '';
  variantsError = '';
  saveError = '';
  copyError = '';
  successMessage = '';

  historyRow?: StockRow;
  logs: DailyStockLog[] = [];
  logLoading = false;
  logError = false;
  count = 0;
  totalQuota = 0;
  totalAvailable = 0;
  totalSold = 0;
  totalReserved = 0;

  private selectedProduct?: ProductSummary;
  private variants: ProductVariantSummary[] = [];
  private stocks = new Map<string, DailyStock>();
  private readonly subscriptions = new Subscription();
  private stockRequest?: Subscription;
  private variantRequest?: Subscription;
  private historyRequest?: Subscription;

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly branchService: BranchService,
    private readonly variantService: ProductVariantService,
    private readonly dailyStockService: DailyStockService,
    private readonly apiErrorMessage: ApiErrorMessageService
  ) {}

  ngOnInit(): void { this.loadBranches(); }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.stockRequest?.unsubscribe();
    this.variantRequest?.unsubscribe();
    this.historyRequest?.unsubscribe();
  }

  get selectedBranch(): Branch | undefined {
    return this.branches.find(branch => branch.id === this.selectedBranchId);
  }

  get today(): string { return dateInput(new Date()); }
  get isPastDate(): boolean { return this.selectedDate < this.today; }
  get contextLocked(): boolean { return this.saving || this.drafts.size > 0; }
  get hasContext(): boolean { return !!(this.selectedBranchId && this.selectedDate); }
  get totalPages(): number { return Math.ceil(this.count / this.pageSize); }
  get unfilledCount(): number {
    return this.variants.filter(variant => !this.stocks.has(variant.id) && !this.drafts.has(variant.id)).length;
  }
  get canApplyQuickQuantity(): boolean {
    return !this.saving && !this.stockLoading && !this.stockError && this.unfilledCount > 0 && this.isQuantity(this.quickQuantity);
  }

  loadBranches(): void {
    if (this.branchLoading) return;
    this.branchError = '';
    this.branchLoading = true;
    this.subscriptions.add(this.branchService.getActiveBranchOptions().pipe(
      finalize(() => this.branchLoading = false)
    ).subscribe({
      next: branches => {
        this.branches = branches;
        this.selectedBranchId = branches[0]?.id || '';
        this.loadStocks();
      },
      error: error => this.branchError = this.apiErrorMessage.resolve(error, 'Không tải được chi nhánh.')
    }));
  }

  changeContext(branchId: string, date: string): void {
    if (this.contextLocked || (branchId === this.selectedBranchId && date === this.selectedDate)) return;
    this.selectedBranchId = branchId;
    this.selectedDate = date;
    this.successMessage = '';
    this.saveError = '';
    this.quickQuantity = '';
    this.page = 0;
    this.stocks.clear();
    this.rebuildRows();
    this.loadStocks();
    this.loadVariants();
  }

  loadStocks(): void {
    this.stockRequest?.unsubscribe();
    this.stockError = '';
    if (!this.hasContext) return;

    this.stockLoading = true;
    this.stockRequest = this.dailyStockService.getByBranchAndDate(this.selectedBranchId, this.selectedDate).pipe(
      finalize(() => this.stockLoading = false)
    ).subscribe({
      next: stocks => {
        this.stocks = new Map(stocks.map(stock => [stock.variantId, stock]));
        this.rebuildRows();
      },
      error: error => this.stockError = this.apiErrorMessage.resolve(error, 'Không tải được tồn kho theo ngày.')
    });
  }

  selectProduct(productId: string, product?: ProductSummary): void {
    this.selectedProductId = productId;
    this.selectedProduct = product;
    this.draftsOnly = false;
    this.quickQuantity = '';
    this.page = 0;
    this.loadVariants();
  }

  loadVariants(): void {
    this.variantRequest?.unsubscribe();
    this.variants = [];
    this.variantsError = '';
    this.rebuildRows();
    if (!this.selectedProduct || this.selectedProduct.status === 'INACTIVE' || !this.hasContext || this.isPastDate) return;

    this.variantsLoading = true;
    this.variantRequest = this.variantService.getActiveVariants(this.selectedProduct.id, false).pipe(
      finalize(() => this.variantsLoading = false)
    ).subscribe({
      next: variants => {
        this.variants = variants.filter(variant => variant.status === 'ACTIVE');
        this.rebuildRows();
      },
      error: error => this.variantsError = this.apiErrorMessage.resolve(error, 'Không tải được biến thể của sản phẩm.')
    });
  }

  showDrafts(value: boolean): void {
    this.draftsOnly = value;
    this.page = 0;
    this.rebuildRows();
  }

  changePage(page: number): void {
    this.page = page;
    this.rebuildRows();
  }

  editQuantity(row: StockRow, value: string): void {
    if (this.saving || this.stockLoading || this.stockError) return;
    const quantity = value.trim();
    if (!quantity || (row.stock && this.isQuantity(quantity) && Number(quantity) === row.stock.dailyQuantity)) {
      this.drafts.delete(row.variantId);
      this.draftRows.delete(row.variantId);
    } else {
      this.drafts.set(row.variantId, quantity);
      this.draftRows.set(row.variantId, row);
    }
    this.rowErrors.delete(row.variantId);
    this.saveError = '';
    this.successMessage = '';
    if (this.draftsOnly && !this.drafts.has(row.variantId)) this.showDrafts(this.drafts.size > 0);
  }

  restoreQuantity(event: Event, row: StockRow): void {
    (event.target as HTMLInputElement).value = this.drafts.get(row.variantId) ?? String(row.stock?.dailyQuantity ?? '');
  }

  applyQuickQuantity(): void {
    if (!this.canApplyQuickQuantity || !this.selectedProduct) return;
    for (const variant of this.variants) {
      if (!this.stocks.has(variant.id) && !this.drafts.has(variant.id)) {
        this.drafts.set(variant.id, String(Number(this.quickQuantity)));
        this.draftRows.set(variant.id, this.variantRow(variant, this.selectedProduct));
      }
    }
    this.successMessage = '';
    this.quickQuantity = '';
    this.rebuildRows();
  }

  discardDrafts(): void {
    if (this.saving) return;
    this.drafts.clear();
    this.draftRows.clear();
    this.rowErrors.clear();
    this.draftsOnly = false;
    this.reason = '';
    this.saveError = '';
    this.rebuildRows();
  }

  private minimum(row: Pick<StockRow, 'stock'>): number {
    return (row.stock?.soldQuantity || 0) + (row.stock?.reservedQuantity || 0);
  }

  quantityError(row: Pick<StockRow, 'variantId' | 'stock'>): string {
    const value = this.drafts.get(row.variantId);
    if (value === undefined) return '';
    if (!this.isQuantity(value)) return 'Nhập số nguyên từ 0 đến 2.147.483.647.';
    const minimum = this.minimum(row);
    return Number(value) < minimum ? `Tối thiểu ${minimum} vì đã bán hoặc đang giữ.` : '';
  }

  saveQuotas(): void {
    if (!this.drafts.size || this.saving || this.stockLoading || this.stockError || !this.hasContext) return;
    const changes = Array.from(this.drafts, ([variantId, value]) => ({
      variantId,
      dailyQuantity: Number(value),
      stock: this.stocks.get(variantId)
    }));
    if (changes.some(change => this.quantityError(change) || (!change.stock && this.isPastDate))) {
      this.saveError = 'Kiểm tra số lượng ở các dòng đang sửa.';
      this.showDrafts(true);
      return;
    }

    const branchId = this.selectedBranchId;
    const stockDate = this.selectedDate;
    const customReason = this.reason.trim();
    this.saving = true;
    this.saveError = '';
    this.successMessage = '';
    let saved = 0;

    this.subscriptions.add(from(changes).pipe(
      concatMap(({ variantId, dailyQuantity, stock }) => {
        const reason = customReason || (stock ? 'Điều chỉnh hạn mức trong ngày' : 'Đặt hạn mức đầu ngày');
        const request = stock
          ? this.dailyStockService.updateQuota(stock.id, { dailyQuantity, reason })
          : this.dailyStockService.setQuota({ branchId, variantId, stockDate, dailyQuantity, reason });
        return request.pipe(
          tap(result => {
            this.stocks.set(variantId, result);
            this.drafts.delete(variantId);
            this.draftRows.delete(variantId);
            this.rowErrors.delete(variantId);
            saved++;
          }),
          catchError(error => {
            this.rowErrors.set(variantId, this.apiErrorMessage.resolve(error, 'Không lưu được hạn mức.'));
            return of(null);
          })
        );
      }),
      finalize(() => this.saving = false)
    ).subscribe({
      complete: () => {
        if (saved) this.successMessage = `Đã lưu ${saved} biến thể.`;
        if (this.drafts.size) {
          this.saveError = `Còn ${this.drafts.size} biến thể chưa lưu. Kiểm tra lỗi ở từng dòng rồi thử lại.`;
          this.showDrafts(true);
          this.loadStocks();
        } else {
          this.reason = '';
          this.showDrafts(false);
        }
      }
    }));
  }

  nextQuantity(event: Event): void {
    const input = event.target as HTMLInputElement;
    const next = input.closest('tr')?.nextElementSibling;
    const nextInput = next?.querySelector<HTMLInputElement>('.quantity-input');
    nextInput?.focus();
    nextInput?.select();
  }

  openCopyPanel(): void {
    if (!this.hasContext || this.isPastDate || this.contextLocked || this.stockLoading || this.stockError) return;
    const previous = new Date(this.selectedDate + 'T12:00:00');
    previous.setDate(previous.getDate() - 1);
    this.copyForm.reset({ sourceDate: dateInput(previous), overwrite: false, reason: '' });
    this.copyError = '';
    this.copyOpen = true;
  }

  closeCopyPanel(): void {
    if (!this.saving) this.copyOpen = false;
  }

  copyQuota(): void {
    if (!this.copyOpen || this.saving || !this.hasContext || this.isPastDate) return;
    const value = this.copyForm.getRawValue();
    if (this.copyForm.invalid || value.sourceDate === this.selectedDate) {
      this.copyError = 'Chọn ngày nguồn khác ngày đang xem.';
      return;
    }
    this.saving = true;
    this.copyError = '';
    this.successMessage = '';
    this.saveError = '';
    this.subscriptions.add(this.dailyStockService.copyQuota({
      branchId: this.selectedBranchId,
      sourceDate: value.sourceDate,
      targetDate: this.selectedDate,
      overwrite: value.overwrite,
      reason: value.reason.trim() || undefined
    }).pipe(finalize(() => this.saving = false)).subscribe({
      next: result => {
        this.successMessage = `Đã sao chép hạn mức · Thêm mới ${result.createdCount} · Cập nhật ${result.updatedCount} · Bỏ qua ${result.skippedCount}.`;
        this.copyOpen = false;
        this.loadStocks();
      },
      error: error => this.copyError = this.apiErrorMessage.resolve(error, 'Không sao chép được hạn mức.')
    }));
  }

  openHistory(row: StockRow): void {
    if (!row.stock) return;
    this.historyRequest?.unsubscribe();
    this.historyRow = row;
    this.logs = [];
    this.logError = false;
    this.logLoading = true;
    this.historyRequest = this.dailyStockService.getLogs(row.stock.id, 0, 20).pipe(
      finalize(() => this.logLoading = false)
    ).subscribe({
      next: page => this.logs = page.content,
      error: () => this.logError = true
    });
  }

  closeHistory(): void {
    this.historyRequest?.unsubscribe();
    this.historyRow = undefined;
  }

  stockLogReason(reason?: string | null): string {
    if (!reason) return 'Không có lý do';
    const translations: Record<string, string> = {
      'Set quota đầu ngày': 'Đặt hạn mức đầu ngày',
      'Điều chỉnh quota trong ngày': 'Điều chỉnh hạn mức trong ngày',
      'Copy quota from previous day': 'Sao chép hạn mức từ ngày trước'
    };
    const source = /^Copy quota from (\d{4})-(\d{2})-(\d{2})$/.exec(reason);
    return source ? `Sao chép hạn mức từ ngày ${source[3]}/${source[2]}/${source[1]}` : translations[reason] || reason;
  }

  trackRow(_: number, row: StockRow): string { return row.variantId; }
  trackBranch(_: number, branch: Branch): string { return branch.id; }
  trackLog(_: number, log: DailyStockLog): string { return log.id; }

  private rebuildRows(): void {
    const rows = new Map<string, StockRow>();
    this.totalQuota = this.totalAvailable = this.totalSold = this.totalReserved = 0;
    for (const stock of this.stocks.values()) {
      this.totalQuota += stock.dailyQuantity || 0;
      this.totalAvailable += stock.availableQuantity || 0;
      this.totalSold += stock.soldQuantity || 0;
      this.totalReserved += stock.reservedQuantity || 0;
      rows.set(stock.variantId, {
        variantId: stock.variantId,
        variantName: stock.variantName || 'Biến thể',
        productId: stock.productId,
        productName: stock.productName || stock.variantName || 'Sản phẩm',
        stock
      });
    }

    // Keep labels for unsaved variants when a user selects a different product.
    for (const draft of this.draftRows.values()) {
      if (this.drafts.has(draft.variantId) && !rows.has(draft.variantId)) rows.set(draft.variantId, draft);
    }

    if (this.selectedProduct) {
      for (const variant of this.variants) {
        rows.set(variant.id, this.variantRow(variant, this.selectedProduct));
      }
    }

    const filtered = Array.from(rows.values()).filter(row => this.draftsOnly
      ? this.drafts.has(row.variantId)
      : this.selectedProductId ? row.productId === this.selectedProductId : !!row.stock);
    filtered.sort((a, b) => a.productName.localeCompare(b.productName, 'vi')
      || ((a.displayOrder ?? Number.MAX_SAFE_INTEGER) - (b.displayOrder ?? Number.MAX_SAFE_INTEGER))
      || a.variantName.localeCompare(b.variantName, 'vi', { numeric: true }));
    this.count = filtered.length;
    this.page = Math.min(this.page, Math.max(0, this.totalPages - 1));
    this.visibleRows = filtered.slice(this.page * this.pageSize, (this.page + 1) * this.pageSize);
  }

  private readonly draftRows = new Map<string, StockRow>();

  private variantRow(variant: ProductVariantSummary, product: ProductSummary): StockRow {
    return {
      variantId: variant.id,
      productId: variant.productId,
      productName: product.name,
      variantName: variant.variantName,
      sizeLabel: variant.sizeLabel,
      displayOrder: variant.displayOrder,
      stock: this.stocks.get(variant.id)
    };
  }

  private isQuantity(value: string): boolean {
    return /^\d+$/.test(value) && Number(value) <= 2147483647;
  }
}
