import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { EMPTY, of, Subject } from 'rxjs';
import { AuthService } from '../../../../core/services/auth.service';
import { SharedModule } from '../../../../shared/shared.module';
import { Order } from '../../../orders/models/order.model';
import { OrderService } from '../../../orders/services/order.service';
import type { OrderRealtimeService } from '../../../orders/services/order-realtime.service';
import type { OrderTrackingComponent } from './order-tracking.component';

describe('Customer order tracking', () => {
  let fixture: ComponentFixture<OrderTrackingComponent>;
  let response: Subject<{content: Order[]}>;
  let getOrders: jasmine.Spy;
  let componentType: typeof OrderTrackingComponent;
  let realtimeType: typeof OrderRealtimeService;
  const sample: Order = {
    id: 'order-1', orderCode: 'ORD-11880192-400254', status: 'COMPLETED',
    branchName: 'Pine Drink Nguyễn Trãi', orderType: 'PICKUP',
    paymentMethod: 'CASH', paymentStatus: 'PAID', totalAmount: 73689,
    createdAt: '2026-12-01T14:58:00', items: []
  };

  beforeAll(async () => {
    // Match the browser global alias supplied by main.ts before loading SockJS.
    (window as Window & { global?: Window }).global = window;
    componentType = (await import('./order-tracking.component')).OrderTrackingComponent;
    realtimeType = (await import('../../../orders/services/order-realtime.service')).OrderRealtimeService;
  });

  beforeEach(() => {
    response = new Subject();
    getOrders = jasmine.createSpy('getMyOrders').and.returnValue(response);
    TestBed.configureTestingModule({
      imports: [SharedModule, RouterTestingModule],
      declarations: [componentType],
      providers: [
        { provide: AuthService, useValue: { isAuthenticated: () => true } },
        { provide: OrderService, useValue: { getMyOrders: getOrders } },
        { provide: realtimeType, useValue: {
          orderEvents$: EMPTY, errors$: EMPTY, connect: () => {},
          subscribeOrder: () => {}, unsubscribeOrder: () => {}
        } },
        { provide: ActivatedRoute, useValue: {
          queryParamMap: of(convertToParamMap({})), paramMap: of(convertToParamMap({})),
          snapshot: { paramMap: convertToParamMap({}), queryParamMap: convertToParamMap({}) }
        } }
      ]
    });
    fixture = TestBed.createComponent(componentType);
    fixture.detectChanges();
  });

  it('shows loading before the response instead of flashing an empty history', () => {
    expect(fixture.nativeElement.textContent).toContain('Đang tải đơn hàng');
    expect(fixture.nativeElement.textContent).not.toContain('Chưa có đơn hàng nào');
    response.next({ content: [] });
    response.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Chưa có đơn hàng nào');
    expect(fixture.nativeElement.querySelector('a[href="/menu"]')).toBeTruthy();
  });

  it('offers a retry when history fails and restores the list after retrying', () => {
    response.error(new Error('unavailable'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Chưa tải được đơn hàng');
    expect(fixture.nativeElement.textContent).not.toContain('Chưa có đơn hàng nào');
    response = new Subject();
    getOrders.and.returnValue(response);
    fixture.nativeElement.querySelector('.tracking-button').click();
    response.next({ content: [sample] });
    response.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.recent-order-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).not.toContain('Chưa tải được đơn hàng');
  });

  it('opens the selected order with a native button and returns to the list', () => {
    response.next({ content: [sample] });
    response.complete();
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.order-detail-button');
    expect(button.getAttribute('aria-label')).toContain(sample.orderCode);
    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.currentOrder?.id).toBe(sample.id);
    expect(fixture.nativeElement.querySelector('.order-number-title').textContent).toContain(sample.orderCode);
    fixture.nativeElement.querySelector('.btn-check-other').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.currentOrder).toBeNull();
    expect(fixture.nativeElement.querySelector('.order-detail-button')).toBeTruthy();
  });
});
