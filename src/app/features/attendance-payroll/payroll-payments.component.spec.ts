import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.service';
import { AttendancePayrollService, PayrollPayment } from './attendance-payroll.service';
import { PayrollPaymentsComponent } from './payroll-payments.component';

describe('PayrollPaymentsComponent', () => {
  it('rejects empty API bodies without treating them as an empty history or a successful payment', () => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    const api = TestBed.inject(AttendancePayrollService);
    const http = TestBed.inject(HttpTestingController);
    const getError = jasmine.createSpy('getError');
    const postError = jasmine.createSpy('postError');
    const history = jasmine.createSpy('history');
    const saved = jasmine.createSpy('saved');
    const paymentPath = '/payroll/payroll-1/payments';

    api.payments('payroll-1').subscribe({ next: history, error: getError });
    http.expectOne(req => req.method === 'GET' && req.url.endsWith(paymentPath))
      .flush(null, { status: 200, statusText: 'OK' });
    expect(history).not.toHaveBeenCalled();
    expect(getError).toHaveBeenCalledWith(jasmine.any(Error));

    api.payments('payroll-1').subscribe(history);
    http.expectOne(req => req.method === 'GET' && req.url.endsWith(paymentPath))
      .flush({ success: true, data: [] });
    expect(history).toHaveBeenCalledOnceWith([]);

    const payment = {
      batchId: 'batch-1', paidOn: '2026-12-08', method: 'CASH' as const, note: '', lines: [{ lineId: 'line-1', amount: 1000 }]
    };
    api.recordPayment('payroll-1', payment).subscribe({ next: saved, error: postError });
    http.expectOne(req => req.method === 'POST' && req.url.endsWith(paymentPath))
      .flush(null, { status: 200, statusText: 'OK' });
    expect(saved).not.toHaveBeenCalled();
    expect(postError).toHaveBeenCalledWith(jasmine.any(Error));
    http.verify();
  });

  it('defaults to the balance, blocks an overpayment and retries the same batch', fakeAsync(() => {
    const existing: PayrollPayment = {
      id: 'payment-1', lineId: 'line-1', amount: 25000, paidOn: '2026-01-01',
      method: 'CASH', note: null, recordedAt: '2026-01-01T01:00:00', recordedBy: 'Quản lý'
    };
    const api = jasmine.createSpyObj<AttendancePayrollService>('attendance', ['payments', 'recordPayment']);
    api.payments.and.returnValues(of([existing]), of([existing, { ...existing, id: 'payment-2', amount: 30000 }]));
    api.recordPayment.and.returnValues(throwError(() => new Error('Mất kết nối')), of(undefined));
    const confirm = jasmine.createSpyObj<ConfirmDialogService>('confirm', ['confirm']);
    confirm.confirm.and.returnValue(of(true));
    const toast = jasmine.createSpyObj<ToastService>('toast', ['success']);

    TestBed.configureTestingModule({
      imports: [PayrollPaymentsComponent],
      providers: [
        { provide: AttendancePayrollService, useValue: api },
        { provide: ConfirmDialogService, useValue: confirm },
        { provide: ToastService, useValue: toast }
      ]
    });
    const fixture = TestBed.createComponent(PayrollPaymentsComponent);
    const component = fixture.componentInstance;
    component.canManage = true;
    component.payroll = {
      id: 'payroll-1', periodId: 'period-1', status: 'CONFIRMED', confirmedAt: null, confirmedBy: null,
      total: 100000, lines: [{
        id: 'line-1', employeeId: 'employee-1', employeeName: 'An', employeeCode: 'NV01',
        workMinutes: 60, hourlyRate: 100000, workAmount: 100000, allowance: 0, total: 100000
      }]
    };
    fixture.detectChanges();
    tick();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const selectAll = root.querySelector<HTMLInputElement>('thead input[type=checkbox]')!;
    const selectEmployee = root.querySelector<HTMLInputElement>('[aria-label="Chọn An"]')!;
    expect(Math.abs(selectAll.getBoundingClientRect().left - selectEmployee.getBoundingClientRect().left)).toBeLessThan(1);
    expect(getComputedStyle(root.querySelector('thead th:nth-child(2)')!).textAlign).toBe('start');
    selectEmployee.click();
    fixture.detectChanges();
    tick();
    const amount = root.querySelector<HTMLInputElement>('[aria-label="Số trả cho An"]')!;
    expect(amount.value).toBe('75000');
    expect(getComputedStyle(amount).textAlign).toBe('right');
    amount.value = '75001';
    amount.dispatchEvent(new Event('input'));
    expect(component.canRecord).toBeFalse();
    void component.record();
    expect(confirm.confirm).not.toHaveBeenCalled();

    amount.value = '30000';
    amount.dispatchEvent(new Event('input'));
    void component.record();
    tick();
    expect(component.error).toBe('Mất kết nối');
    const firstRequest = api.recordPayment.calls.mostRecent().args[1];
    expect(firstRequest.lines).toEqual([{ lineId: 'line-1', amount: 30000 }]);

    void component.record();
    tick();
    expect(api.recordPayment.calls.mostRecent().args[1]).toEqual(firstRequest);
    expect(component.remaining(component.payroll.lines[0])).toBe(45000);
    expect(toast.success).toHaveBeenCalledTimes(1);
  }));
});
