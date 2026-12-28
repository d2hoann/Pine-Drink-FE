import { Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { normalizeSearchText } from '../../../../shared/utils/normalize-search-text';
import { ToastService } from 'src/app/core/services/toast.service';
import { VoucherResponse } from '../../../vouchers/models/voucher.model';
import { VoucherService } from '../../../vouchers/services/voucher.service';
import { VoucherFilter } from '../../models/promotion.model';
import { formatPrice } from '../../../../shared/utils/format-money';
import { APP_LOCALE, SESSION_KEYS } from '../../../../core/constants/app.constants';

@Component({
  selector: 'app-promotions',
  templateUrl: './promotions.component.html',
  styleUrls: ['./promotions.component.scss']
})
export class PromotionsComponent implements OnInit, OnChanges, OnDestroy {
  @Input() compact = false;
  @Input() branchId = '';
  allVouchers: VoucherResponse[] = [];
  filteredVouchers: VoucherResponse[] = [];
  selectedFilter: VoucherFilter = 'all';
  copiedVoucherId: string | null = null;
  savedVoucherIds = new Set<string>();
  loading = true;
  errorMessage = '';
  hasBranch = false;
  private searchQuery = '';
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly voucherService: VoucherService,
    private readonly toast: ToastService
  ) {}

  ngOnInit(): void {
    if (!this.compact) {
      this.subscriptions.add(this.route.queryParamMap.subscribe(params => {
        this.searchQuery = normalizeSearchText((params.get('q') || '').trim());
        this.applyFilter();
      }));
    }
    try {
      const saved = JSON.parse(localStorage.getItem('pine_saved_vouchers') || '[]');
      this.savedVoucherIds = new Set(Array.isArray(saved) ? saved : []);
    } catch {
      this.savedVoucherIds = new Set();
    }
    this.loadVouchers();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['branchId'] && !changes['branchId'].firstChange) this.loadVouchers();
  }

  loadVouchers(): void {
    this.loading = true;
    this.errorMessage = '';
    const branchId = this.branchId || sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    this.hasBranch = !!branchId;
    if (!branchId) {
      this.loading = false;
      this.allVouchers = [];
      this.filteredVouchers = [];
      return;
    }

    this.voucherService.getAvailableForCustomer({
      branchId,
      page: 0,
      size: 100,
      sort: 'createdAt,desc'
    }, false).pipe(finalize(() => (this.loading = false))).subscribe({
      next: res => {
        this.allVouchers = res?.data?.content || [];
        this.applyFilter();
      },
      error: () => {
        this.allVouchers = [];
        this.filteredVouchers = [];
        this.errorMessage = 'Chưa tải được ưu đãi. Vui lòng thử lại.';
      }
    });
  }

  filterVouchers(type: VoucherFilter): void {
    this.selectedFilter = type;
    this.applyFilter();
  }

  applyFilter(): void {
    const vouchers = this.allVouchers.filter(voucher => !this.searchQuery ||
      normalizeSearchText([voucher.code, voucher.name, voucher.description].filter(Boolean).join(' ')).includes(this.searchQuery));
    if (this.selectedFilter === 'all') {
      this.filteredVouchers = vouchers;
      return;
    }
    if (this.selectedFilter === 'saved') {
      this.filteredVouchers = vouchers.filter(v => this.savedVoucherIds.has(v.id));
      return;
    }
    if (this.selectedFilter === 'expiring') {
      this.filteredVouchers = vouchers.filter(v => this.isExpiringSoon(v));
      return;
    }
    if (this.selectedFilter === 'percentage') {
      this.filteredVouchers = vouchers.filter(v => v.discountType === 'PERCENTAGE' || v.discountType === 'FIXED_AMOUNT');
      return;
    }
    if (this.selectedFilter === 'shipping') {
      this.filteredVouchers = vouchers.filter(v => v.discountType === 'FREE_SHIPPING');
    }
  }

  saveVoucher(voucher: VoucherResponse): void {
    this.savedVoucherIds.add(voucher.id);
    localStorage.setItem('pine_saved_vouchers', JSON.stringify([...this.savedVoucherIds]));
    this.copyVoucherCode(voucher);
    this.applyFilter();
  }

  isSaved(voucher: VoucherResponse): boolean {
    return this.savedVoucherIds.has(voucher.id);
  }

  copyVoucherCode(voucher: VoucherResponse): void {
    if (!navigator.clipboard) {
      this.toast.error('Bạn có thể chọn và sao chép mã trên thẻ ưu đãi.');
      return;
    }
    navigator.clipboard.writeText(voucher.code).then(() => {
      this.copiedVoucherId = voucher.id;
      this.toast.success(`Đã sao chép mã ${voucher.code}`);
      setTimeout(() => this.copiedVoucherId = null, 2000);
    }).catch(() => this.toast.error('Hãy chọn và sao chép mã trên thẻ ưu đãi.'));
  }

  readonly formatPrice = formatPrice;

  formatDate(dateString: string): string {
    const date = new Date(dateString);
    return date.toLocaleDateString(APP_LOCALE, { day: '2-digit', month: '2-digit' });
  }

  getDiscountText(voucher: VoucherResponse): string {
    switch (voucher.discountType) {
      case 'PERCENTAGE': return `-${voucher.discountValue}%`;
      case 'FIXED_AMOUNT': return `-${this.formatPrice(voucher.discountValue)}`;
      case 'FREE_SHIPPING': return 'Miễn phí giao hàng';
      default: return `-${this.formatPrice(voucher.discountValue)}`;
    }
  }

  getUsagePercentage(voucher: VoucherResponse): number {
    if (!voucher.usageLimit) return 0;
    return Math.min(100, (voucher.usedCount / voucher.usageLimit) * 100);
  }

  remainingCount(voucher: VoucherResponse): number {
    if (!voucher.usageLimit) return 999;
    return Math.max(0, voucher.usageLimit - voucher.usedCount);
  }

  isExpiringSoon(voucher: VoucherResponse): boolean {
    const endDate = new Date(voucher.endAt);
    const today = new Date();
    const daysUntilExpiry = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return daysUntilExpiry <= 7 && daysUntilExpiry > 0;
  }
}
