import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.service';
import { ApiError } from '../../shared/models/api-error.model';
import { SharedModule } from '../../shared/shared.module';
import {
  AttendancePayrollService, Payroll, PayrollLine, PayrollPayment, PayrollPaymentMethod, PayrollPaymentRequest
} from './attendance-payroll.service';
import { APP_LOCALE, DEFAULT_TIMEZONE } from '../../core/constants/app.constants';

@Component({
  selector: 'app-payroll-payments',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './payroll-payments.component.html',
  styles: [`
    :host { display: grid; gap: var(--ui-gap, 12px); }
    .payment-fields { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--ui-gap, 12px); }
    .payment-note { flex: 1 1 220px; }
    .payment-table thead th:not(.ui-td--numeric):not(.payment-select) { text-align: start; }
    .payment-select { width: 2.5rem; vertical-align: middle; }
    .payment-select input {
      display: block;
      width: 16px;
      height: 16px;
      min-height: 0;
      margin: 0 auto;
    }
    .payment-table .ui-td--numeric { white-space: nowrap; }
    .payment-table .payment-entry-heading { padding-inline-end: 16px; }
    .payment-amount {
      box-sizing: border-box;
      width: 9rem;
      max-width: 100%;
      padding-inline: 7px;
      text-align: right;
      font-variant-numeric: tabular-nums;
      appearance: textfield;
    }
    .payment-amount::-webkit-inner-spin-button { appearance: none; margin: 0; }
    .payment-entry-empty { padding-inline-end: 8px; }
    .payment-amount-error { display: block; white-space: normal; }
    .payment-history { display: grid; gap: var(--ui-gap, 12px); }
  `]
})
export class PayrollPaymentsComponent implements OnInit, OnDestroy {
  @Input() payroll!: Payroll;
  @Input() canManage = false;
  @Input() timezone = DEFAULT_TIMEZONE;

  readonly methods: Record<PayrollPaymentMethod, string> = { CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản' };
  readonly selectedAmounts = new Map<string, number | null>();
  history: PayrollPayment[] = [];
  today = '';
  paidOn = '';
  method: PayrollPaymentMethod = 'CASH';
  note = '';
  ready = false;
  loading = false;
  saving = false;
  error = '';

  private paidByLine = new Map<string, number>();
  private pendingBatch?: { signature: string; id: string };
  private destroyed = false;

  constructor(
    private readonly api: AttendancePayrollService,
    private readonly confirm: ConfirmDialogService,
    private readonly toast: ToastService
  ) {}

  ngOnInit(): void {
    const date = new Intl.DateTimeFormat('sv-SE', {
      timeZone: this.timezone, year: 'numeric', month: '2-digit', day: '2-digit'
    });
    this.today = date.format(new Date());
    this.paidOn = this.today;
    void this.loadHistory();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  get editable(): boolean {
    return this.ready && this.canManage && !this.saving;
  }

  get unpaidLines(): PayrollLine[] {
    return this.payroll.lines.filter(line => this.remaining(line) > 0);
  }

  get totalPaid(): number {
    return this.history.reduce((total, payment) => total + Number(payment.amount), 0);
  }

  get totalSelected(): number {
    return [...this.selectedAmounts.values()].reduce<number>((total, amount) => total + (amount ?? 0), 0);
  }

  get canRecord(): boolean {
    return this.editable && this.paidOn >= '1000-01-01' && this.paidOn <= this.today && this.selectedAmounts.size > 0
      && this.payroll.lines.every(line => !this.selectedAmounts.has(line.id) || this.validAmount(line));
  }

  paid(line: PayrollLine): number {
    return this.paidByLine.get(line.id) ?? 0;
  }

  remaining(line: PayrollLine): number {
    return Number(line.total) - this.paid(line);
  }

  validAmount(line: PayrollLine): boolean {
    const amount = this.selectedAmounts.get(line.id);
    return amount != null && Number.isSafeInteger(amount) && amount > 0 && amount <= this.remaining(line);
  }

  selectLine(line: PayrollLine, selected: boolean): void {
    if (!selected) {
      this.selectedAmounts.delete(line.id);
    } else if (!this.selectedAmounts.has(line.id) && this.remaining(line) > 0) {
      this.selectedAmounts.set(line.id, this.remaining(line));
    }
  }

  selectAll(selected: boolean): void {
    if (!selected) {
      this.selectedAmounts.clear();
      return;
    }
    for (const line of this.unpaidLines) this.selectLine(line, true);
  }

  employeeLabel(lineId: string): string {
    const line = this.payroll.lines.find(item => item.id === lineId);
    return line ? line.employeeCode + ' · ' + line.employeeName : '—';
  }

  async loadHistory(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.ready = false;
    this.error = '';
    try {
      this.history = await firstValueFrom(this.api.payments(this.payroll.id));
      this.paidByLine.clear();
      for (const payment of this.history) {
        this.paidByLine.set(payment.lineId, (this.paidByLine.get(payment.lineId) ?? 0) + Number(payment.amount));
      }
      for (const line of this.payroll.lines) {
        if (this.remaining(line) <= 0) this.selectedAmounts.delete(line.id);
      }
      this.ready = true;
    } catch (cause) {
      this.error = this.errorMessage(cause, 'Không tải được lịch sử thanh toán.');
    } finally {
      this.loading = false;
    }
  }

  async record(): Promise<void> {
    if (!this.canRecord) return;
    const lines = this.payroll.lines
      .filter(line => this.selectedAmounts.has(line.id))
      .map(line => ({ lineId: line.id, amount: this.selectedAmounts.get(line.id)! }));
    const payload = { paidOn: this.paidOn, method: this.method, note: this.note.trim(), lines };
    this.saving = true;
    this.error = '';
    try {
      const accepted = await firstValueFrom(this.confirm.confirm({
        title: 'Ghi nhận thanh toán lương',
        message: `Xác nhận đã chi ${this.totalSelected.toLocaleString(APP_LOCALE)} ₫ cho ${lines.length} nhân viên qua ${this.methods[this.method].toLowerCase()}?`,
        confirmText: 'Ghi nhận thanh toán'
      }));
      if (!accepted || this.destroyed) return;
      const signature = JSON.stringify(payload);
      if (this.pendingBatch?.signature !== signature) {
        this.pendingBatch = { signature, id: crypto.randomUUID() };
      }
      const request: PayrollPaymentRequest = { ...payload, batchId: this.pendingBatch.id };
      await firstValueFrom(this.api.recordPayment(this.payroll.id, request));
      if (this.destroyed) return;
      this.selectedAmounts.clear();
      this.pendingBatch = undefined;
      this.note = '';
      this.toast.success('Đã ghi nhận thanh toán lương.');
      await this.loadHistory();
    } catch (cause) {
      this.error = this.errorMessage(cause, 'Chưa xác nhận được kết quả. Hãy tải lại lịch sử để kiểm tra.');
    } finally {
      this.saving = false;
    }
  }

  private errorMessage(cause: unknown, fallback: string): string {
    const error = cause as ApiError;
    return error?.fieldErrors?.[0]?.message || error?.message || fallback;
  }
}
