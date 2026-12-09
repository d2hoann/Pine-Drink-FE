import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';

import { PageResponse } from '../../../../shared/models/page-response.model';
import { Order, OrderStatus, PaymentMethod, TimelineStatus } from '../../models/order.model';
import { OrderRealtimeEnvelope } from '../../models/order-realtime.model';
import { OrderRealtimeService } from '../../services/order-realtime.service';
import { OrderService } from '../../services/order.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { PromptDialogService } from '../../../../shared/components/prompt-dialog/prompt-dialog.service';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { PaymentService } from '../../services/payment.service';
import { normalizeSearchText } from '../../../../shared/utils/normalize-search-text';

@Component({
  selector: 'app-order-list',
  templateUrl: './order-list.component.html',
  styleUrls: ['./order-list.component.scss']
  // We can write the custom CSS directly in order-list.component.scss
})
export class OrderListComponent implements OnInit, OnDestroy {
  viewMode: 'table' | 'kanban' = 'table'; // Kept for compatibility, though we don't use it anymore
  isDrawerOpen = false; // Kept for compatibility
  isLoading = false;
  loadError = '';
  selectedOrder: Order | null = null;
  activeTab: OrderStatus | 'ALL' = 'ALL';
  showTimelineDrawer = false;
  searchQuery = '';
  selectedDate = '';
  recordingPaymentOrderId: string | null = null;

  private readonly subscriptions = new Subscription();
  private readonly subscribedBranchIds = new Set<string>();
  private readonly STORAGE_KEY = 'pine_drink_read_orders';
  
  readOrderIds = new Set<string>();
  stats: any[] = []; // Replaced by simpler stats representation if needed
  orders: Order[] = [];
  paginatedOrders: Order[] = [];
  allOrders: Order[] = [];
  currentPage = 1;
  pageSize = 8;
  
  pageData: PageResponse<Order> = {
    content: [], page: 0, size: 10, totalElements: 0, totalPages: 0, first: true, last: true
  };

  get totalPages(): number {
    return Math.ceil(this.orders.length / this.pageSize) || 1;
  }

  readonly tabs: { label: string; value: OrderStatus | 'ALL'; count: number }[] = [
    { label: 'Tất cả', value: 'ALL', count: 0 },
    { label: 'Đang chờ', value: 'PENDING', count: 0 },
    { label: 'Đã xác nhận', value: 'CONFIRMED', count: 0 },
    { label: 'Đang pha chế', value: 'PREPARING', count: 0 },
    { label: 'Đã chuẩn bị', value: 'READY', count: 0 },
    { label: 'Đang giao', value: 'DELIVERING', count: 0 },
    { label: 'Hoàn tất', value: 'COMPLETED', count: 0 },
    { label: 'Đã hủy', value: 'CANCELLED', count: 0 },
    { label: 'Đã từ chối', value: 'REJECTED', count: 0 }
  ];

  constructor(
    private readonly orderService: OrderService,
    private readonly orderRealtimeService: OrderRealtimeService,
    private readonly toastService: ToastService,
    private readonly authService: AuthService,
    private readonly promptDialog: PromptDialogService,
    private readonly paymentService: PaymentService,
    private readonly confirmDialog: ConfirmDialogService
  ) {}

  ngOnInit(): void {
    this.loadReadOrders();
    this.listenOrderRealtime();
    this.subscribeStaffBranches();
    this.refreshData();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.subscribedBranchIds.forEach(branchId => this.orderRealtimeService.unsubscribeBranchOrders(branchId));
    this.subscribedBranchIds.clear();
  }

  loadReadOrders(): void {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      if (data) {
        this.readOrderIds = new Set<string>(JSON.parse(data));
      }
    } catch (e) {
      console.error('Error loading read orders', e);
    }
  }

  saveReadOrders(): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(Array.from(this.readOrderIds)));
    } catch (e) {
      console.error('Error saving read orders', e);
    }
  }

  markAsRead(orderId: string): void {
    if (!this.readOrderIds.has(orderId)) {
      this.readOrderIds.add(orderId);
      this.saveReadOrders();
    }
  }

  refreshData(): void {
    this.isLoading = true;
    this.loadError = '';
    // Fetch all orders (page 0, size 200) to filter locally and keep counts accurate
    this.orderService.getOrders(0, 200, 'ALL').pipe(
      finalize(() => this.isLoading = false)
    ).subscribe({
      next: (response) => {
        this.pageData = response;
        this.allOrders = (response.content ?? [])
          .map(o => this.normalizeOrder(o))
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        // Initialize readOrderIds on first load so old orders aren't all highlighted
        if (this.readOrderIds.size === 0 && this.allOrders.length) {
          this.allOrders.forEach(o => this.readOrderIds.add(o.id));
          this.saveReadOrders();
        }

        this.applyLocalFilters();
        this.subscribeLoadedBranches();
        this.updateStats();

        // Keep selectedOrder in sync with refreshed data
        if (this.selectedOrder) {
          const fresh = this.allOrders.find(o => o.id === this.selectedOrder!.id);
          if (fresh) {
            this.selectedOrder = fresh;
          }
        }
      },
      error: (error) => {
        console.error('Load orders failed', error);
        this.allOrders = [];
        this.applyLocalFilters();
        this.loadError = 'Không tải được danh sách đơn hàng. Vui lòng thử lại.';
        this.toastService.error('Không tải được danh sách đơn hàng');
      }
    });
  }

  toggleView(mode: 'table' | 'kanban'): void {
    this.viewMode = mode;
  }

  onTabChange(tab: OrderStatus | 'ALL'): void {
    this.activeTab = tab;
    this.applyLocalFilters();
  }

  onSearch(event: Event): void {
    this.searchQuery = (event.target as HTMLInputElement).value;
    this.applyLocalFilters();
  }

  onFilterChange(filters: any): void {
    this.searchQuery = (filters?.keyword ?? filters?.search ?? '').toString();
    this.applyLocalFilters();
  }

  onDateFilterChange(event: Event): void {
    this.selectedDate = (event.target as HTMLInputElement).value;
    this.applyLocalFilters();
  }

  filterToday(): void {
    this.selectedDate = this.toDateInputValue(new Date());
    this.applyLocalFilters();
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.selectedDate = '';
    this.activeTab = 'ALL';
    this.applyLocalFilters();
  }

  applyLocalFilters(): void {
    let filtered = this.allOrders;

    const keyword = normalizeSearchText(this.searchQuery.trim());
    if (keyword) {
      filtered = filtered.filter(o =>
        [o.orderCode, o.customerName, o.customerPhone, o.branchName]
          .filter(Boolean)
          .some(val => normalizeSearchText(val!).includes(keyword))
      );
    }

    if (this.selectedDate) {
      filtered = filtered.filter(o => this.toDateInputValue(o.createdAt) === this.selectedDate);
    }

    this.tabs.forEach(tab => {
      tab.count = tab.value === 'ALL' ? filtered.length : filtered.filter(o => o.status === tab.value).length;
    });
    if (this.activeTab !== 'ALL') {
      filtered = filtered.filter(o => o.status === this.activeTab);
    }

    this.orders = filtered;
    this.currentPage = 1;
    this.updatePaginatedOrders();
  }

  updatePaginatedOrders(): void {
    const start = (this.currentPage - 1) * this.pageSize;
    this.paginatedOrders = this.orders.slice(start, start + this.pageSize);
  }

  goToOrderPage(page: number): void {
    const nextPage = page + 1;
    if (nextPage >= 1 && nextPage <= this.totalPages && nextPage !== this.currentPage) {
      this.currentPage = nextPage;
      this.updatePaginatedOrders();
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
      this.updatePaginatedOrders();
    }
  }

  prevPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
      this.updatePaginatedOrders();
    }
  }

  private toDateInputValue(value: string | Date | null | undefined): string {
    if (!value) {
      return '';
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  openDetail(order: Order): void {
    this.markAsRead(order.id);
    this.orderService.getOrderById(order.id).subscribe({
      next: (detail) => {
        this.selectedOrder = this.normalizeOrder(detail);
        this.isDrawerOpen = true;
      },
      error: () => {
        this.selectedOrder = order;
        this.isDrawerOpen = true;
      }
    });
  }

  closeDrawer(): void {
    this.isDrawerOpen = false;
  }

  clearSelection(): void {
    this.selectedOrder = null;
    this.showTimelineDrawer = false;
  }

  toggleTimelineDrawer(): void {
    this.showTimelineDrawer = !this.showTimelineDrawer;
  }

  onStatusChange({ order, status }: { order: Order; status: OrderStatus }): void {
    // Used by status transitions. We call updateOrderStatusWithReason
    this.updateOrderStatusWithReason(order, status);
  }

  updateOrderStatusWithReason(order: Order, status: OrderStatus, reason?: string): void {
    const paymentMethod = status === 'COMPLETED' && !this.isOrderPaid(order)
      ? order.paymentMethod
      : undefined;

    this.orderService.updateOrderStatus(order.id, status, reason, paymentMethod).subscribe({
      next: (updatedOrder) => {
        const existingOrder = this.allOrders.find(o => o.id === order.id) ?? order;
        const normalized = this.isOrderPaid(existingOrder)
          ? this.markOrderAsPaid(this.normalizeOrder(updatedOrder), existingOrder.paymentMethod)
          : this.normalizeOrder(updatedOrder);
        this.allOrders = this.allOrders.map(o => o.id === order.id ? normalized : o);
        this.applyLocalFilters();
        if (this.selectedOrder?.id === order.id) {
          this.selectedOrder = normalized;
        }
        this.updateStats();
        this.toastService.success(`Đã cập nhật trạng thái đơn sang ${status}`);
      },
      error: (error) => {
        console.error('Update order status failed', error);
        this.toastService.error('Không thể cập nhật trạng thái đơn hàng');
      }
    });
  }

  handlePrimaryAction(order: Order): void {
    if (!this.canAdvanceOrder(order)) {
      this.toastService.warning('Vui lòng chọn phương thức và xác nhận thanh toán trước.');
      return;
    }

    const nextStatus = this.getNextStatus(order);
    if (nextStatus === 'COMPLETED' && this.isCashOnDelivery(order) && !this.isOrderPaid(order)) {
      this.confirmDialog.confirm({
        title: 'Xác nhận đã giao hàng và thu tiền?',
        message: `Chỉ hoàn tất đơn ${order.orderCode || order.id} sau khi đã thu đủ ${Number(order.totalAmount || 0).toLocaleString('vi-VN')} đ từ khách.`,
        confirmText: 'Đã giao và thu đủ tiền',
        cancelText: 'Chưa thu tiền'
      }).subscribe(confirmed => {
        if (confirmed) this.updateOrderStatusWithReason(order, nextStatus);
      });
      return;
    }
    if (nextStatus) {
      this.updateOrderStatusWithReason(order, nextStatus);
    }
  }

  handleSecondaryAction(order: Order): void {
    if (order.status === 'PENDING') {
      this.promptDialog.prompt({
        title: 'Nhập lý do từ chối đơn',
        message: `Đơn ${order.orderCode || order.id} sẽ được chuyển sang trạng thái từ chối.`,
        label: 'Lý do từ chối',
        placeholder: 'Ví dụ: Hết món / ngoài khu vực giao',
        confirmText: 'Từ chối đơn',
        cancelText: 'Hủy',
        type: 'danger'
      }).subscribe((reason) => {
        if (reason !== null) {
          this.updateOrderStatusWithReason(order, 'REJECTED', reason.trim());
        }
      });
    } else if (['CONFIRMED', 'PREPARING', 'READY', 'DELIVERING'].includes(order.status)) {
      this.promptDialog.prompt({
        title: 'Nhập lý do hủy/từ chối đơn',
        message: `Đơn ${order.orderCode || order.id} sẽ được chuyển sang trạng thái từ chối.`,
        label: 'Lý do hủy/từ chối',
        placeholder: 'Ví dụ: Khách yêu cầu hủy',
        confirmText: 'Xác nhận',
        cancelText: 'Đóng',
        type: 'warning'
      }).subscribe((reason) => {
        if (reason !== null) {
          this.updateOrderStatusWithReason(order, 'REJECTED', reason.trim());
        }
      });
    } else if (order.status === 'COMPLETED') {
      this.printReceipt(order);
    }
  }

  confirmCounterPayment(order: Order, method: PaymentMethod): void {
    if (this.recordingPaymentOrderId || this.isOrderPaid(order)) {
      return;
    }

    if (!this.canRecordOfflinePayment(order)) {
      this.toastService.warning('Phương thức thanh toán này không thể xác nhận thủ công.');
      return;
    }

    this.recordingPaymentOrderId = order.id;
    this.paymentService.recordOfflinePayment({
      orderId: order.id,
      paymentMethod: method
    }).pipe(finalize(() => this.recordingPaymentOrderId = null)).subscribe({
      next: (transaction) => {
        const normalized = this.markOrderAsPaid(order, transaction.paymentMethod || method);

        this.allOrders = this.allOrders.map(o => o.id === order.id ? normalized : o);
        this.applyLocalFilters();
        this.selectedOrder = normalized;

        this.toastService.success(`Đã xác nhận thanh toán ${Number(transaction.amount || normalized.totalAmount || 0).toLocaleString('vi-VN')} đ qua ${this.getPaymentMethodLabel(normalized.paymentMethod)}`);
      },
      error: (error) => {
        console.error('Record offline payment failed', error);
        this.toastService.error('Không thể xác nhận thanh toán. Vui lòng thử lại.');
      }
    });
  }

  isOrderPaid(order: Order): boolean {
    return (order.paymentStatus || '').toUpperCase() === 'PAID';
  }

  canRecordOfflinePayment(order: Order): boolean {
    const method = (order.paymentMethod || '').toUpperCase();
    return ['CASH', 'COD', 'BANK_TRANSFER'].includes(method);
  }

  isCashOnDelivery(order: Order): boolean {
    return (order.paymentMethod || '').toUpperCase() === 'COD';
  }

  needsUpfrontPayment(order: Order): boolean {
    return !this.isCashOnDelivery(order) && !this.isOrderPaid(order);
  }

  canAdvanceOrder(order: Order): boolean {
    return !this.needsUpfrontPayment(order) && this.getNextStatus(order) !== null;
  }

  getPaymentMethodLabel(method?: string): string {
    switch ((method || '').toUpperCase()) {
      case 'CASH': return 'Tiền mặt';
      case 'MOMO': return 'MoMo';
      case 'VNPAY': return 'VNPay';
      case 'VNPAY_QR': return 'VNPay QR';
      case 'BANK_TRANSFER': return 'Chuyển khoản';
      case 'COD': return 'Thanh toán khi nhận hàng';
      default: return 'Chưa xác định';
    }
  }

  getPaymentHint(order: Order): string {
    if (this.isOrderPaid(order)) {
      return `Đã thanh toán qua ${this.getPaymentMethodLabel(order.paymentMethod)}`;
    }

    if (this.isCashOnDelivery(order)) {
      return 'Có thể xác nhận, pha chế và giao hàng trước khi thu tiền. Khi khách nhận hàng, thu đủ tiền rồi hoàn tất đơn.';
    }

    if (this.needsUpfrontPayment(order)) {
      return this.canRecordOfflinePayment(order)
        ? 'Xác nhận thanh toán thực tế qua hệ thống trước khi xác nhận đơn.'
        : 'Đang chờ cổng thanh toán xác nhận, không thể xác nhận thủ công.';
    }

    return 'Đơn chưa ghi nhận thanh toán.';
  }

  private markOrderAsPaid(order: Order, method: PaymentMethod): Order {
    const paidAt = new Date().toISOString();
    const timeline = order.timeline ?? [];
    const hasPaidEvent = timeline.some(step => step.status === 'PAID');

    return {
      ...order,
      paymentMethod: method,
      paymentStatus: 'PAID',
      timeline: hasPaidEvent ? timeline : [
        {
          status: 'PAID',
          time: paidAt,
          note: `Đã thanh toán qua ${this.getPaymentMethodLabel(method)}`
        },
        ...timeline
      ]
    };
  }

  getStagesForOrder(order: Order): { label: string; value: TimelineStatus }[] {
    const isDelivery = order.type === 'DELIVERY';
    const baseStages: { label: string; value: TimelineStatus }[] = [
      { label: 'Tạo đơn', value: 'PENDING' },
      ...(!this.isCashOnDelivery(order) ? [{ label: 'Thanh toán', value: 'PAID' as const }] : []),
      { label: 'Xác nhận', value: 'CONFIRMED' },
      { label: 'Pha chế', value: 'PREPARING' },
      { label: 'Sẵn sàng', value: 'READY' }
    ];

    return [
      ...baseStages,
      ...(isDelivery ? [{ label: 'Đang giao', value: 'DELIVERING' as const }] : []),
      ...(this.isCashOnDelivery(order) ? [{ label: 'Thu tiền', value: 'PAID' as const }] : []),
      { label: 'Hoàn tất', value: 'COMPLETED' }
    ];
  }

  isStepCompleted(order: Order, stepValue: TimelineStatus): boolean {
    if (stepValue === 'PAID') {
      return this.isOrderPaid(order);
    }

    const stages = this.getStagesForOrder(order).map(s => s.value);
    const currentIndex = stages.indexOf(order.status);
    const stepIndex = stages.indexOf(stepValue);
    if (currentIndex === -1 || stepIndex === -1) return false;
    return stepIndex <= currentIndex;
  }

  getStageProgressPercent(order: Order): number {
    const stages = this.getStagesForOrder(order);
    const currentIndex = stages.findIndex(s => s.value === order.status);
    if (currentIndex === -1) return 0;
    if (currentIndex === stages.length - 1) return 100;
    return (currentIndex / (stages.length - 1)) * 100;
  }

  getPrimaryActionLabel(order: Order): string {
    if (this.needsUpfrontPayment(order)) {
      return 'Chưa thể xác nhận - cần thanh toán';
    }

    switch (order.status) {
      case 'PENDING':
        return 'Xác nhận đơn';
      case 'CONFIRMED':
        return 'Bắt đầu pha chế';
      case 'PREPARING':
        return 'Đánh dấu sẵn sàng';
      case 'READY':
        return order.type === 'DELIVERY' ? 'Bắt đầu giao' : 'Hoàn tất đơn';
      case 'DELIVERING':
        return this.isCashOnDelivery(order) && !this.isOrderPaid(order) ? 'Đã giao và thu tiền' : 'Hoàn tất đơn';
      default:
        return '';
    }
  }

  getNextStatus(order: Order): OrderStatus | null {
    switch (order.status) {
      case 'PENDING':
        return 'CONFIRMED';
      case 'CONFIRMED':
        return 'PREPARING';
      case 'PREPARING':
        return 'READY';
      case 'READY':
        return order.type === 'DELIVERY' ? 'DELIVERING' : 'COMPLETED';
      case 'DELIVERING':
        return 'COMPLETED';
      default:
        return null;
    }
  }

  getTypeIcon(type?: string): string {
    switch (type) {
      case 'DELIVERY': return 'moped';
      case 'PICKUP': return 'shopping_bag';
      case 'WALK_IN': return 'table_restaurant';
      default: return 'help';
    }
  }

  getItemsBrief(order: Order): string {
    if (order.itemsPreview) {
      return order.itemsPreview;
    }

    if (!order.items || order.items.length === 0) {
      return 'Chưa có món';
    }

    const firstItem = order.items[0];
    const itemName = firstItem.name || firstItem.productName || 'Món';
    const restCount = order.items.length - 1;
    let brief = `${itemName} x${firstItem.quantity}`;
    if (restCount > 0) {
      brief += ` and ${restCount} other item${restCount > 1 ? 's' : ''}`;
    }
    return brief;
  }

  getTableNumber(order: Order): string {
    if (!order.note) return 'Nhận tại quầy';
    const match = order.note.match(/(?:table|bàn)\s*#?(\d+)/i);
    return match ? match[1] : 'Nhận tại quầy';
  }

  getRelativeTime(createdAt: string): string {
    if (!createdAt) return '';
    const created = new Date(createdAt).getTime();
    const now = new Date().getTime();
    const diffMs = now - created;
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return 'Vừa xong';
    if (diffMins < 60) return `${diffMins} phút trước`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} giờ trước`;
    return new Date(createdAt).toLocaleDateString('vi-VN');
  }

  copyToClipboard(text: string): void {
    navigator.clipboard.writeText(text).then(() => {
      this.toastService.success('Đã sao chép mã đơn hàng');
    }).catch(() => {
      this.toastService.error('Không thể sao chép mã đơn hàng');
    });
  }

  printReceipt(order: Order): void {
    const printContent = this.generateReceiptHtml(order);
    const win = window.open('', '_blank');
    if (win) {
      win.document.title = `Hóa đơn ${order.orderCode}`;
      win.document.body.innerHTML = printContent;
      win.document.close();
      win.print();
    } else {
      this.toastService.error('Không thể mở cửa sổ in hóa đơn');
    }
  }

  generateReceiptHtml(order: Order): string {
    const itemsHtml = order.items.map(item => `
      <tr>
        <td>${item.name} x${item.quantity}</td>
        <td style="text-align: right;">${item.totalPrice.toLocaleString('vi-VN')} đ</td>
      </tr>
      ${item.toppings.length ? `
        <tr>
          <td colspan="2" style="font-size: 11px; color: #666; padding-left: 10px;">
            + ${item.toppings.map(t => t.name || t.toppingName).join(', ')}
          </td>
        </tr>
      ` : ''}
    `).join('');

    return `
      <html>
      <head>
        <style>
          body { font-family: monospace; padding: 20px; max-width: 300px; margin: 0 auto; color: #000; }
          .center { text-align: center; }
          .bold { font-weight: bold; }
          .divider { border-top: 1px dashed #000; margin: 10px 0; }
          table { width: 100%; border-collapse: collapse; }
          td { padding: 4px 0; vertical-align: top; }
        </style>
      </head>
      <body>
        <div class="center">
          <h3>PINE DRINK</h3>
          <p>${order.branchName || 'Chi nhánh'}</p>
          <p>Mã đơn: ${order.orderCode}</p>
          <p>${order.createdAt}</p>
        </div>
        <div class="divider"></div>
        <p><span class="bold">Khách hàng:</span> ${order.customerName || 'Khách vãng lai'}</p>
        <p><span class="bold">Type:</span> ${order.type}</p>
        <div class="divider"></div>
        <table>
          ${itemsHtml}
        </table>
        <div class="divider"></div>
        <table>
          <tr><td>Tạm tính:</td><td style="text-align: right;">${(order.subtotal || 0).toLocaleString('vi-VN')} đ</td></tr>
          <tr><td>Giảm giá:</td><td style="text-align: right;">-${(order.discount || 0).toLocaleString('vi-VN')} đ</td></tr>
          ${order.deliveryFee ? `<tr><td>Phí giao hàng:</td><td style="text-align: right;">${(order.deliveryFee || 0).toLocaleString('vi-VN')} đ</td></tr>` : ''}
          <tr class="bold"><td>Tổng cộng:</td><td style="text-align: right;">${(order.totalAmount || 0).toLocaleString('vi-VN')} đ</td></tr>
        </table>
        <div class="divider"></div>
        <div class="center">
          <p>Payment: ${order.paymentMethod} (${order.paymentStatus})</p>
          <p>Thank you for choosing Pine Drink!</p>
        </div>
      </body>
      </html>
    `;
  }

  private listenOrderRealtime(): void {
    this.subscriptions.add(
      this.orderRealtimeService.orderEvents$.subscribe(event => this.applyRealtimeEvent(event))
    );

    this.subscriptions.add(
      this.orderRealtimeService.errors$.subscribe(error => console.warn('[Order realtime]', error))
    );

    this.subscriptions.add(
      this.authService.currentUser$.subscribe(() => this.subscribeStaffBranches())
    );

    this.orderRealtimeService.connect();
  }

  private subscribeLoadedBranches(): void {
    this.allOrders
      .map(order => order.branchId)
      .filter((branchId): branchId is string => !!branchId)
      .forEach(branchId => this.subscribeBranchTopic(branchId));
  }

  private subscribeStaffBranches(): void {
    const branchIds = this.authService.getCurrentUser()?.scope?.branchIds ?? [];
    branchIds.forEach(branchId => this.subscribeBranchTopic(branchId));
  }

  private subscribeBranchTopic(branchId: string): void {
    if (this.subscribedBranchIds.has(branchId)) {
      return;
    }

    this.subscribedBranchIds.add(branchId);
    this.orderRealtimeService.subscribeBranchOrders(branchId);
  }

  private applyRealtimeEvent(event: OrderRealtimeEnvelope): void {
    const incoming = (event.payload || event.data || {}) as Partial<Order>;
    const incomingId = incoming.id || event.orderId || event.targetId;
    if (!incomingId) {
      return;
    }

    this.orderService.getOrderById(incomingId).pipe(
      catchError(error => {
        console.warn('[Order realtime] hydrate failed', error);
        return of({ ...incoming, id: incomingId } as Order);
      })
    ).subscribe(order => this.upsertRealtimeOrder(event, order));
  }

  private upsertRealtimeOrder(event: OrderRealtimeEnvelope, incomingOrder: Order): void {
    const incomingId = incomingOrder.id || event.orderId || event.targetId;
    if (!incomingId) {
      return;
    }

    const eventType = event.type || event.eventType;
    const existing = this.allOrders.find(order => order.id === incomingId);
    const normalized = this.normalizeOrder({ ...(existing ?? {}), ...incomingOrder } as Order);

    this.allOrders = [normalized, ...this.allOrders.filter(order => order.id !== incomingId)];

    if (this.selectedOrder?.id === incomingId) {
      this.selectedOrder = normalized;
    }

    if (!existing && eventType === 'ORDER_CREATED') {
      this.toastService.success(`Đơn mới ${normalized.orderCode || ''}`.trim());
    }

    if (normalized.branchId) {
      this.subscribeBranchTopic(normalized.branchId);
    }

    this.applyLocalFilters();
    this.updateStats();
  }

  private updateStats(): void {
    // Maintained for backward compatibility structure
    const pending = this.allOrders.filter(o => o.status === 'PENDING').length;
    const preparing = this.allOrders.filter(o => o.status === 'PREPARING').length;
    const revenue = this.allOrders
      .filter(o => o.status === 'COMPLETED')
      .reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);

    this.stats = [
      { label: 'Đơn chờ xử lý', value: pending },
      { label: 'Đang pha chế', value: preparing },
      { label: 'Doanh thu đơn hoàn tất', value: revenue },
      { label: 'Tổng đơn hàng', value: this.allOrders.length }
    ];
  }

  private normalizeOrder(order: Order): Order {
    return {
      ...order,
      type: order.type ?? order.orderType,
      subtotal: order.subtotal ?? order.subtotalAmount ?? 0,
      discount: order.discount ?? order.discountAmount ?? 0,
      customerAddress: order.customerAddress ?? order.deliveryAddress,
      priority: order.priority ?? 'NORMAL',
      timeline: order.timeline ?? this.buildTimeline(order),
      items: (order.items ?? []).map((item) => {
        const size = item.size ?? item.variantName;
        const variant = item.variant && item.variant !== size ? item.variant : undefined;

        return {
          ...item,
          name: item.name ?? item.productName,
          variant,
          price: item.price ?? item.unitPrice ?? 0,
          size,
          toppings: (item.toppings ?? []).map(topping => {
            const quantity = Number(topping.quantity) || 1;
            const unitPrice = Number(topping.unitPrice) || Number(topping.price) || 0;
            const totalPrice = Number(topping.totalPrice) || unitPrice * quantity;

            return {
              ...topping,
              name: topping.name ?? topping.toppingName,
              quantity,
              unitPrice,
              totalPrice,
              price: unitPrice
            };
          })
        };
      })
    };
  }

  private buildTimeline(order: Order) {
    return [
      { status: 'REJECTED' as OrderStatus, time: order.rejectedAt ?? '', note: order.rejectReason || 'Đã từ chối' },
      { status: 'CANCELLED' as OrderStatus, time: order.cancelledAt ?? '', note: order.cancelReason || 'Đã hủy' },
      { status: 'COMPLETED' as OrderStatus, time: order.completedAt ?? '', note: 'Hoàn tất' },
      { status: 'DELIVERING' as OrderStatus, time: order.deliveringAt ?? '', note: 'Đang giao' },
      { status: 'READY' as OrderStatus, time: order.readyAt ?? '', note: 'Đã chuẩn bị' },
      { status: 'PREPARING' as OrderStatus, time: order.preparedAt ?? '', note: 'Đang pha chế' },
      { status: 'CONFIRMED' as OrderStatus, time: order.confirmedAt ?? '', note: 'Đã xác nhận' },
      { status: 'PENDING' as OrderStatus, time: order.createdAt, note: 'Đã tạo đơn' }
    ].filter(item => item.time);
  }
}
