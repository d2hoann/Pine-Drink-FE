import { of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { PromptDialogService } from '../../../../shared/components/prompt-dialog/prompt-dialog.service';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { Order } from '../../models/order.model';
import { OrderRealtimeService } from '../../services/order-realtime.service';
import { OrderService } from '../../services/order.service';
import { PaymentService } from '../../services/payment.service';
import type { OrderListComponent } from './order-list.component';

describe('OrderListComponent', () => {
  let component: OrderListComponent;
  let componentType: typeof OrderListComponent;
  let service: jasmine.SpyObj<OrderService>;
  let payment: jasmine.SpyObj<PaymentService>;
  let confirmation: jasmine.SpyObj<ConfirmDialogService>;

  const order: Order = {
    id: 'one', orderCode: 'PD-001', status: 'PENDING', customerName: 'Đặng Hoàng',
    branchName: 'Nguyễn Trãi', paymentMethod: 'CASH', paymentStatus: 'PAID',
    totalAmount: 35000, items: [], createdAt: '2026-12-01T09:00:00'
  };

  beforeAll(async () => {
    // SockJS uses the browser global alias that main.ts provides in the application.
    (window as Window & { global?: Window }).global = window;
    componentType = (await import('./order-list.component')).OrderListComponent;
  });

  beforeEach(() => {
    service = jasmine.createSpyObj<OrderService>('OrderService', ['getOrders', 'updateOrderStatus']);
    payment = jasmine.createSpyObj<PaymentService>('PaymentService', ['recordOfflinePayment']);
    confirmation = jasmine.createSpyObj<ConfirmDialogService>('ConfirmDialogService', ['confirm']);
    component = new componentType(
      service,
      jasmine.createSpyObj<OrderRealtimeService>('OrderRealtimeService', ['subscribeBranchOrders']),
      jasmine.createSpyObj<ToastService>('ToastService', ['error', 'success', 'warning']),
      jasmine.createSpyObj<AuthService>('AuthService', ['getCurrentUser']),
      jasmine.createSpyObj<PromptDialogService>('PromptDialogService', ['prompt']),
      payment,
      confirmation
    );
    component.allOrders = [
      order,
      { ...order, id: 'two', status: 'CONFIRMED' },
      { ...order, id: 'old', createdAt: '2026-11-30T09:00:00' },
      { ...order, id: 'other', customerName: 'Mai Anh', branchName: 'Cầu Giấy' }
    ];
  });

  it('matches Vietnamese names without accents and counts statuses within the selected date', () => {
    component.searchQuery = 'dang hoang';
    component.selectedDate = '2026-12-01';
    component.onTabChange('PENDING');

    expect(component.paginatedOrders.map(item => item.id)).toEqual(['one']);
    expect(component.tabs.find(tab => tab.value === 'ALL')?.count).toBe(2);
    expect(component.tabs.find(tab => tab.value === 'CONFIRMED')?.count).toBe(1);

    component.searchQuery = 'nguyen trai';
    component.applyLocalFilters();
    expect(component.paginatedOrders.map(item => item.id)).toEqual(['one']);
  });

  it('resets all filters and returns pagination to the first page', () => {
    component.searchQuery = 'none';
    component.selectedDate = '2026-12-01';
    component.activeTab = 'COMPLETED';
    component.currentPage = 3;
    component.resetFilters();
    expect(component.searchQuery).toBe('');
    expect(component.selectedDate).toBe('');
    expect(component.activeTab).toBe('ALL');
    expect(component.currentPage).toBe(1);
    expect(component.paginatedOrders.length).toBe(4);
  });

  it('filters today using the local calendar date', () => {
    jasmine.clock().install();
    try {
      jasmine.clock().mockDate(new Date(2026, 11, 1, 0, 15));
      component.filterToday();
      expect(component.selectedDate).toBe('2026-12-01');
      expect(component.orders.map(item => item.id)).toEqual(['one', 'two', 'other']);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('removes orders from the filtered list after their status changes', () => {
    component.onTabChange('PENDING');
    service.updateOrderStatus.and.returnValue(of({ ...order, status: 'CONFIRMED' }));
    component.updateOrderStatusWithReason(order, 'CONFIRMED');
    expect(component.paginatedOrders.some(item => item.id === 'one')).toBeFalse();
    expect(component.tabs.find(tab => tab.value === 'CONFIRMED')?.count).toBe(2);
  });

  it('ends loading and clears stale results after a failed refresh so retry is available', () => {
    spyOn(console, 'error');
    component.applyLocalFilters();
    service.getOrders.and.returnValue(throwError(() => new Error('Offline')));
    component.refreshData();
    expect(component.isLoading).toBeFalse();
    expect(component.loadError).toContain('thử lại');
    expect(component.paginatedOrders).toEqual([]);
    expect(component.tabs.every(tab => tab.count === 0)).toBeTrue();
  });

  it('processes unpaid COD through confirmation, preparation and delivery without recording payment', () => {
    let current: Order = { ...order, type: 'DELIVERY', paymentMethod: 'COD', paymentStatus: 'UNPAID' };
    component.allOrders = [current];
    component.selectedOrder = current;
    for (const next of ['CONFIRMED', 'PREPARING', 'READY', 'DELIVERING'] as const) {
      expect(component.canAdvanceOrder(current)).toBeTrue();
      service.updateOrderStatus.and.returnValue(of({ ...current, status: next }));
      component.handlePrimaryAction(current);
      expect(service.updateOrderStatus).toHaveBeenCalledWith('one', next, undefined, undefined);
      current = component.selectedOrder!;
      expect(current.paymentStatus).toBe('UNPAID');
    }
    expect(payment.recordOfflinePayment).not.toHaveBeenCalled();
    expect(confirmation.confirm).not.toHaveBeenCalled();
  });

  it('places COD collection after delivery and keeps unpaid payment separate from workflow progress', () => {
    const cod: Order = { ...order, type: 'DELIVERY', paymentMethod: 'COD', paymentStatus: 'UNPAID', status: 'DELIVERING' };
    expect(component.getStagesForOrder(cod).map(step => step.value)).toEqual([
      'PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'DELIVERING', 'PAID', 'COMPLETED'
    ]);
    expect(component.isStepCompleted(cod, 'CONFIRMED')).toBeTrue();
    expect(component.isStepCompleted(cod, 'PAID')).toBeFalse();
    expect(component.getPaymentHint(cod)).toContain('giao hàng trước khi thu tiền');
  });

  it('leaves COD delivering when staff has not collected the payment', () => {
    confirmation.confirm.and.returnValue(of(false));
    component.handlePrimaryAction({ ...order, type: 'DELIVERY', paymentMethod: 'COD', paymentStatus: 'UNPAID', status: 'DELIVERING' });
    expect(confirmation.confirm).toHaveBeenCalled();
    expect(service.updateOrderStatus).not.toHaveBeenCalled();
  });

  it('completes COD with payment only after staff confirms receipt of the money', () => {
    const cod: Order = { ...order, type: 'DELIVERY', paymentMethod: 'COD', paymentStatus: 'UNPAID', status: 'DELIVERING' };
    confirmation.confirm.and.returnValue(of(true));
    service.updateOrderStatus.and.returnValue(of({ ...cod, status: 'COMPLETED', paymentStatus: 'PAID' }));
    component.allOrders = [cod];
    component.selectedOrder = cod;
    component.handlePrimaryAction(cod);
    expect(service.updateOrderStatus).toHaveBeenCalledOnceWith('one', 'COMPLETED', undefined, 'COD');
    expect(component.selectedOrder?.paymentStatus).toBe('PAID');
    expect(payment.recordOfflinePayment).not.toHaveBeenCalled();
  });

  it('keeps upfront methods blocked until payment is verified', () => {
    for (const paymentMethod of ['CASH', 'BANK_TRANSFER', 'MOMO', 'VNPAY', 'VNPAY_QR']) {
      const unpaid = { ...order, paymentMethod, paymentStatus: 'UNPAID' };
      expect(component.canAdvanceOrder(unpaid)).toBeFalse();
      component.handlePrimaryAction(unpaid);
      expect(component.canAdvanceOrder({ ...unpaid, paymentStatus: 'PAID' })).toBeTrue();
    }
    expect(service.updateOrderStatus).not.toHaveBeenCalled();
  });

  it('does not collect COD again when an already paid order is completed', () => {
    const cod: Order = { ...order, type: 'DELIVERY', paymentMethod: 'COD', status: 'DELIVERING' };
    service.updateOrderStatus.and.returnValue(of({ ...cod, status: 'COMPLETED' }));
    component.handlePrimaryAction(cod);
    expect(service.updateOrderStatus).toHaveBeenCalledOnceWith('one', 'COMPLETED', undefined, undefined);
    expect(confirmation.confirm).not.toHaveBeenCalled();
    expect(payment.recordOfflinePayment).not.toHaveBeenCalled();
  });

  it('allows retrying cash collection after a failed request without marking the order as paid', () => {
    spyOn(console, 'error');
    const unpaid: Order = { ...order, type: 'PICKUP', paymentStatus: 'UNPAID' };
    component.selectedOrder = unpaid;
    payment.recordOfflinePayment.and.returnValue(throwError(() => new Error('Offline')));
    component.confirmCounterPayment(unpaid, 'CASH');
    expect(component.recordingPaymentOrderId).toBeNull();
    expect(component.selectedOrder.paymentStatus).toBe('UNPAID');
    component.confirmCounterPayment(unpaid, 'CASH');
    expect(payment.recordOfflinePayment).toHaveBeenCalledTimes(2);
  });
});
