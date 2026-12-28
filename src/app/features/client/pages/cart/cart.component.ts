import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';

import { Branch } from '../../../branches/models/branch.model';
import { BranchService } from '../../../branches/services/branch.service';
import { CreateOrderRequest } from '../../../orders/models/order.model';
import { OrderService } from '../../../orders/services/order.service';
import { PaymentService } from '../../../orders/services/payment.service';
import { VoucherResponse } from '../../../vouchers/models/voucher.model';
import { VoucherService } from '../../../vouchers/services/voucher.service';
import { CustomerAddressService } from 'src/app/features/client/services/customer-address.service';
import { CustomerAddress } from 'src/app/features/client/models/customer-address.model';
import { CartService } from '../../services/cart.service';
import { CartItem } from '../../models/cart.model';
import { BranchAvailabilityService } from '../../../branches/services/branch-availability.service';
import { DailyStockService } from '../../../products/services/daily-stock.service';
import { BranchProductAvailability } from '../../../branches/models/branch-availability.model';
import { DailyStock } from '../../../products/models/daily-stock.model';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap, tap } from 'rxjs/operators';
import { ToastNotificationService } from '../../../../core/services/toast.service';
import { ApiErrorMessageService } from '../../../../core/services/api-error-message.service';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { formatPrice } from '../../../../shared/utils/format-money';
import { OrderMode, toOrderMode } from '../../../../shared/utils/order-mode';
import { SESSION_KEYS } from '../../../../core/constants/app.constants';

@Component({
  selector: 'app-cart',
  templateUrl: './cart.component.html',
  styleUrls: ['./cart.component.scss']
})
export class CartComponent implements OnInit {
  cartItems: CartItem[] = [];
  availableVouchers: VoucherResponse[] = [];
  selectedVoucher: VoucherResponse | null = null;
  voucherCode: string = '';
  addresses: CustomerAddress[] = [];
  selectedAddressId = '';
  selectedBranch: Branch | null = null;
  orderType: OrderMode = toOrderMode(sessionStorage.getItem(SESSION_KEYS.orderMode));
  paymentMethod: 'COD' | 'CASH' | 'MOMO' = this.orderType === 'DELIVERY' ? 'COD' : 'CASH';
  note = '';
  loading = false;
  checkingOut = false;
  errorMessage = '';
  deliveryError = '';

  dailyStocks: DailyStock[] = [];
  branchProductAvailabilities: BranchProductAvailability[] = [];
  checkingAvailability = false;
  updatingItemId = '';

  subtotal: number = 0;
  shippingFee: number = 15000;
  discount: number = 0;
  total: number = 0;

  constructor(
    private readonly router: Router,
    private readonly cartService: CartService,
    private readonly voucherService: VoucherService,
    private readonly branchService: BranchService,
    private readonly addressService: CustomerAddressService,
    private readonly orderService: OrderService,
    private readonly paymentService: PaymentService,
    private readonly branchAvailabilityService: BranchAvailabilityService,
    private readonly dailyStockService: DailyStockService,
    private readonly toast: ToastNotificationService,
    private readonly apiErrorMessage: ApiErrorMessageService,
    private readonly confirmDialog: ConfirmDialogService
  ) { }

  ngOnInit(): void {
    this.loadBranch();
    this.loadAddresses();
    this.loadCart();
    this.loadVouchers();
  }

  loadCart(): void {
    const branchId = sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    if (!branchId) {
      this.cartItems = [];
      this.errorMessage = 'Vui lòng chọn chi nhánh trước khi xem giỏ hàng.';
      this.calculateTotal();
      return;
    }

    this.loading = true;
    this.checkingAvailability = true;
    this.errorMessage = '';

    this.cartService.getActiveCart(branchId).pipe(
      switchMap(cart => {
        this.cartItems = cart.items || [];

        if (this.cartItems.length === 0) {
          return of([[], []]);
        }

        const now = new Date();
        const offset = now.getTimezoneOffset() * 60000;
        const todayKey = new Date(now.getTime() - offset).toISOString().slice(0, 10);

        return forkJoin([
          this.branchAvailabilityService.getProductAvailabilities(branchId).pipe(
            catchError(() => of([] as BranchProductAvailability[]))
          ),
          this.dailyStockService.getPublicByBranchAndDate(branchId, todayKey).pipe(
            catchError(() => of([] as DailyStock[]))
          )
        ]);
      })
    ).subscribe({
      next: ([availabilities, stocks]: any) => {
        this.branchProductAvailabilities = availabilities as BranchProductAvailability[];
        this.dailyStocks = stocks as DailyStock[];

        this.loading = false;
        this.checkingAvailability = false;
        this.calculateTotal();
        this.cartService.syncCart(this.cartItems, branchId);
      },
      error: () => {
        this.cartItems = [];
        this.loading = false;
        this.checkingAvailability = false;
        this.errorMessage = 'Không tải được giỏ hàng. Vui lòng đăng nhập hoặc thử lại.';
        this.calculateTotal();
      }
    });
  }

  loadVouchers(): void {
    const branchId = sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    if (!branchId) {
      this.availableVouchers = [];
      return;
    }

    this.voucherService.getAvailableForCustomer({ branchId, page: 0, size: 3, sort: 'endAt,asc' }).subscribe({
      next: res => {
        this.availableVouchers = res.data?.content || [];
      },
      error: () => {
        this.availableVouchers = [];
      }
    });
  }

  loadBranch(): void {
    const branchId = sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    if (!branchId) return;

    this.branchService.getBranchById(branchId).subscribe({
      next: branch => {
        this.selectedBranch = branch;
        this.calculateTotal();
      },
      error: () => this.selectedBranch = null
    });
  }

  loadAddresses(): void {
    this.addressService.getAddresses().subscribe({
      next: addresses => {
        this.addresses = addresses || [];
        this.selectedAddressId = this.addresses.find(a => a.isDefault)?.id || this.addresses[0]?.id || '';
        this.calculateTotal();
      },
      error: () => this.addresses = []
    });
  }

  onOrderTypeChange(): void {
    sessionStorage.setItem(SESSION_KEYS.orderMode, this.orderType);
    // Keep current payment method if it's MOMO, otherwise use default
    if (this.paymentMethod !== 'MOMO') {
      this.paymentMethod = this.orderType === 'DELIVERY' ? 'COD' : 'CASH';
    }
    this.calculateTotal();
  }

  onAddressChange(): void {
    this.calculateTotal();
  }

  get selectedAddress(): CustomerAddress | null {
    return this.addresses.find(address => address.id === this.selectedAddressId) || null;
  }

  formatAddress(address: CustomerAddress): string {
    return [address.addressLine, address.ward, address.district, address.city]
      .filter(Boolean)
      .join(', ');
  }

  calculateTotal(): void {
    this.subtotal = this.cartItems.reduce((sum, item) => sum + item.totalPrice, 0);
    this.shippingFee = this.calculateDeliveryFee();
    this.discount = 0;

    if (this.selectedVoucher) {
      if (this.selectedVoucher.discountType === 'FREE_SHIPPING') {
        this.shippingFee = 0;
      } else if (this.selectedVoucher.discountType === 'PERCENTAGE') {
        this.discount = Math.min(
          (this.subtotal * this.selectedVoucher.discountValue) / 100,
          this.selectedVoucher.maxDiscountAmount || Infinity
        );
      } else if (this.selectedVoucher.discountType === 'FIXED_AMOUNT') {
        this.discount = this.selectedVoucher.discountValue;
      }
    }

    this.total = Math.max(0, this.subtotal + this.shippingFee - this.discount);
  }

  private calculateDeliveryFee(): number {
    this.deliveryError = '';
    if (this.orderType !== 'DELIVERY') return 0;
    if (this.subtotal >= 200000) return 0;

    const address = this.addresses.find(a => a.id === this.selectedAddressId);
    if (!this.selectedBranch || !address) return 15000;

    const branchLat = this.selectedBranch.latitude;
    const branchLng = this.selectedBranch.longitude;
    if (branchLat == null || branchLng == null || address.latitude == null || address.longitude == null) {
      this.deliveryError = 'Thiếu tọa độ chi nhánh hoặc địa chỉ giao hàng.';
      return 15000;
    }

    const distanceKm = this.haversineKm(branchLat, branchLng, address.latitude, address.longitude) * 1.25;
    if (distanceKm > 15) {
      this.deliveryError = 'Địa chỉ nằm ngoài phạm vi giao hàng 15km.';
    }

    return Math.round(10000 + distanceKm * 5000);
  }

  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const earthRadiusKm = 6371;
    const latDistance = this.toRadians(lat2 - lat1);
    const lonDistance = this.toRadians(lon2 - lon1);
    const startLat = this.toRadians(lat1);
    const endLat = this.toRadians(lat2);
    const a = Math.sin(latDistance / 2) ** 2
      + Math.cos(startLat) * Math.cos(endLat) * Math.sin(lonDistance / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadiusKm * c;
  }

  private toRadians(value: number): number {
    return value * Math.PI / 180;
  }

  updateQuantity(item: CartItem, change: number): void {
    if (this.updatingItemId) return;

    if (change > 0) {
      const stock = this.dailyStocks.find(s => s.variantId === item.variantId);
      if (stock) {
        const currentCartQty = this.cartItems
          .filter(i => i.variantId === item.variantId)
          .reduce((sum, i) => sum + i.quantity, 0);
        if (currentCartQty + change > Number(stock.availableQuantity)) {
          this.toast.warning('Không đủ số lượng sản phẩm để thêm thêm.');
          return;
        }
      }
    }

    const quantity = item.quantity + change;
    if (quantity < 1) {
      this.removeItem(item);
      return;
    }

    // Đơn được tạo từ giỏ trên server nên chỉ đổi số lượng hiển thị sau khi server đã lưu.
    this.updatingItemId = item.id;
    this.cartService.updateItemQuantity(item.id, quantity)
      .pipe(finalize(() => this.updatingItemId = ''))
      .subscribe({
        next: cart => {
          this.cartItems = cart.items || [];
          this.calculateTotal();
        },
        error: err => {
          this.toast.error(this.apiErrorMessage.resolve(err, 'Không thể đổi số lượng. Vui lòng thử lại.'));
        }
      });
  }

  removeItem(item: CartItem): void {
    this.cartService.removeItem(item.id).subscribe({
      next: cart => {
        this.cartItems = cart.items || [];
        this.calculateTotal();
      },
      error: err => {
        this.toast.error(this.apiErrorMessage.resolve(err, 'Không thể xóa sản phẩm khỏi giỏ hàng. Vui lòng thử lại.'));
      }
    });
  }

  applyVoucher(voucher?: VoucherResponse): void {
    const warnMinOrder = (minOrderAmount: number) =>
      this.toast.warning(`Đơn hàng tối thiểu ${this.formatPrice(minOrderAmount)} để áp dụng mã này`);

    if (voucher) {
      const minOrderAmount = voucher.minOrderAmount || 0;
      if (this.subtotal < minOrderAmount) {
        warnMinOrder(minOrderAmount);
        return;
      }
      this.selectedVoucher = voucher;
      this.voucherCode = voucher.code;
      this.calculateTotal();
      return;
    }

    const normalizedCode = this.voucherCode.trim().toUpperCase();
    if (!normalizedCode) {
      this.toast.warning('Vui lòng nhập mã giảm giá');
      return;
    }

    const foundVoucher = this.availableVouchers.find(v => v.code.toUpperCase() === normalizedCode);
    if (foundVoucher) {
      const minOrderAmount = foundVoucher.minOrderAmount || 0;
      if (this.subtotal < minOrderAmount) {
        warnMinOrder(minOrderAmount);
        return;
      }
      this.selectedVoucher = foundVoucher;
      this.voucherCode = foundVoucher.code;
      this.calculateTotal();
      return;
    }

    this.selectedVoucher = null;
    this.voucherCode = normalizedCode;
    this.discount = 0;
    this.calculateTotal();
    this.toast.info('Mã giảm giá sẽ được kiểm tra khi đặt hàng');
  }

  removeVoucher(): void {
    this.selectedVoucher = null;
    this.voucherCode = '';
    this.calculateTotal();
  }

  isItemOutOfStock(item: CartItem): boolean {
    if (item.available === false) return true;
    if (!item.productId || !item.variantId) return false;

    // Check branch availability
    const branchAvailability = this.branchProductAvailabilities.find(a => a.productId === item.productId);
    if (branchAvailability) {
      if (branchAvailability.status !== 'ACTIVE' || !branchAvailability.available) return true;
      const now = Date.now();
      const from = branchAvailability.availableFrom ? new Date(branchAvailability.availableFrom).getTime() : null;
      const to = branchAvailability.availableTo ? new Date(branchAvailability.availableTo).getTime() : null;
      if ((from && now < from) || (to && now > to)) return true;
    }

    // Check daily stock
    const stock = this.dailyStocks.find(s => s.variantId === item.variantId);
    if (!stock) return true; // If no stock defined for variant, assume out of stock
    return (Number(stock.availableQuantity) || 0) < item.quantity; // Not enough stock for cart quantity
  }

  get hasOutOfStockItems(): boolean {
    return this.cartItems.some(item => this.isItemOutOfStock(item));
  }

  proceedToCheckout(): void {
    if (this.updatingItemId) return;

    if (this.cartItems.length === 0) {
      this.toast.warning('Giỏ hàng trống');
      return;
    }

    if (this.hasOutOfStockItems) {
      this.toast.warning('Vui lòng loại bỏ hoặc giảm số lượng sản phẩm đã hết hàng trong giỏ trước khi đặt.');
      return;
    }

    const branchId = sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    if (!branchId) {
      this.toast.warning('Vui lòng chọn chi nhánh trước khi đặt hàng');
      return;
    }

    if (this.orderType === 'DELIVERY') {
      if (!this.selectedAddressId) {
        this.toast.warning('Vui lòng chọn địa chỉ giao hàng');
        return;
      }
      if (this.deliveryError) {
        this.toast.warning(this.deliveryError);
        return;
      }
    }

    const request: CreateOrderRequest = {
      branchId,
      orderType: this.orderType,
      paymentMethod: this.paymentMethod,
      deliveryAddressId: this.orderType === 'DELIVERY' ? this.selectedAddressId : undefined,
      note: this.note?.trim() || undefined,
      voucherCode: this.selectedVoucher?.code || this.voucherCode.trim() || undefined
    };

    this.confirmDialog.confirm({
      title: 'Xác nhận đặt hàng?',
      message: `Bạn sắp đặt đơn hàng ${this.orderType === 'DELIVERY' ? 'giao tận nơi' : 'nhận tại quán'} với tổng tiền ${this.formatPrice(this.total)}.`,
      description: this.paymentMethod === 'MOMO'
        ? 'Sau khi tạo đơn, hệ thống sẽ chuyển bạn sang trang thanh toán MoMo.'
        : 'Vui lòng kiểm tra lại thông tin đơn hàng trước khi xác nhận.',
      confirmText: 'Đặt hàng',
      cancelText: 'Kiểm tra lại',
      type: 'info',
      affectedItems: [
        `${this.cartItems.length} sản phẩm`,
        `Thanh toán: ${this.paymentMethod === 'MOMO' ? 'Ví MoMo' : (this.orderType === 'DELIVERY' ? 'COD' : 'Tại quầy')}`,
        ...(this.orderType === 'DELIVERY' ? [`Phí giao hàng: ${this.formatPrice(this.shippingFee)}`] : []),
        `Tổng tiền: ${this.formatPrice(this.total)}`
      ]
    }).subscribe((confirmed) => {
      if (!confirmed) return;
      this.createOrder(request);
    });
  }

  private createOrder(request: CreateOrderRequest): void {
    this.checkingOut = true;
    this.orderService.createOrder(request).subscribe({
      next: order => {
        // If MOMO payment is selected, redirect to MoMo payment gateway
        if (this.paymentMethod === 'MOMO') {
          this.handleMomoPayment(order.id, order.orderCode);
        } else {
          this.checkingOut = false;
          this.router.navigate(['/track-order', order.id]);
        }
      },
      error: err => {
        this.checkingOut = false;
        this.toast.error(this.apiErrorMessage.resolve(err, 'Không thể tạo đơn hàng. Vui lòng thử lại.'));
        // Giá hoặc món bán tại chi nhánh có thể vừa đổi, tải lại để khách thấy đúng giỏ hiện tại.
        this.loadCart();
      }
    });
  }

  continueShopping(): void {
    this.router.navigate(['/menu']);
  }

  handleMomoPayment(orderId: string, orderCode: string): void {
    const orderInfo = `Thanh toán đơn hàng ${orderCode}`;

    this.paymentService.createMomoPayment({
      orderId,
      orderInfo,
      extraData: ''
    }).subscribe({
      next: response => {
        this.checkingOut = false;
        if (response.resultCode === 0 && response.payUrl) {
          // Redirect to MoMo payment page
          window.location.href = response.payUrl;
        } else {
          this.toast.error('Không thể tạo thanh toán MoMo. Vui lòng thử lại hoặc chọn phương thức thanh toán khác.');
          this.router.navigate(['/track-order', orderId]);
        }
      },
      error: err => {
        this.checkingOut = false;
        this.toast.error(this.apiErrorMessage.resolve(err, 'Không thể kết nối đến MoMo. Vui lòng thử lại sau.'));
        this.router.navigate(['/track-order', orderId]);
      }
    });
  }

  readonly formatPrice = formatPrice;
}
