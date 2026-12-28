import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { API_ENDPOINTS } from '../../core/constants/api-endpoints';
import { BaseResponse } from '../../shared/models/base-response.model';
import { PageResponse } from '../../shared/models/page-response.model';
import { SKIP_ERROR_TOAST, SKIP_LOADING } from '../../core/constants/app.constants';

export type EntryStatus = 'WORKED' | 'ABSENT';
export type AttendanceMode = 'HOUR' | 'SESSION';

export interface AttendanceSymbol {
  code: string;
  name: string;
  sessionUnits: number;
  paidPercent: number;
  worked: boolean;
  active: boolean;
}

export interface BranchOption {
  id: string;
  code: string;
  name: string;
  timezone: string;
  permissions: string[];
}

export interface Employee {
  id: string;
  accountId: string;
  name: string;
  externalCode: string;
}

export interface ShiftInput {
  id: string | null;
  code: string;
  name: string;
  externalCode: string;
  startTime: string;
  endTime: string;
  standardBreakMinutes?: number;
  graceMinutes?: number;
  overtimeThresholdMinutes?: number | null;
  overtimePercent?: number;
}

export interface Shift extends ShiftInput { id: string; }

export interface Setup {
  employees: Employee[];
  shifts: Shift[];
  accounts: { id: string; name: string }[];
  rates: { employeeId: string; effectiveMonth: string; hourlyRate: number }[];
  symbols?: AttendanceSymbol[];
}

export interface Period {
  id: string;
  status: 'OPEN' | 'CLOSED';
  closedAt: string | null;
  closedBy: string | null;
}

export type PeriodListType = 'ATTENDANCE' | 'PAYROLL' | 'PAYMENT' | 'PAYROLL_PENDING';

export interface PeriodFilter {
  branchId: string;
  from: string;
  to: string;
  status: string;
  page: number;
  size: number;
}

/** Một dòng trong danh sách bảng theo tháng. */
export interface PeriodOverview extends Period {
  branchId: string;
  branchCode: string;
  branchName: string;
  month: string;
  attendance: {
    employees: number;
    shifts: number;
    absentShifts: number;
    workMinutes: number;
    paidMinutes: number;
    overtimeMinutes: number;
  } | null;
  payroll: {
    id: string;
    status: 'DRAFT' | 'CONFIRMED';
    confirmedAt: string | null;
    confirmedBy: string | null;
    employees: number;
    total: number;
    paid: number;
  } | null;
}

export interface EntryInput {
  id: string | null;
  employeeId: string;
  shiftId: string;
  workDate: string;
  inTime: string | null;
  outTime: string | null;
  breakMinutes: number;
  status: EntryStatus;
  reason: string | null;
  mode?: AttendanceMode;
  symbolCode?: string | null;
  sessionOvertimeMinutes?: number | null;
}

export interface Entry extends EntryInput {
  id: string;
  employeeName: string;
  externalCode: string;
  shiftName: string;
  workMinutes: number;
  source: 'EXCEL' | 'MANUAL';
  updatedBy: string | null;
  symbolName?: string | null;
  sessionUnits?: number;
  paidMinutes?: number;
  lateMinutes?: number;
  earlyMinutes?: number;
  overtimeMinutes?: number;
}

export interface Summary {
  employeeId: string;
  employeeName: string;
  externalCode: string;
  workedShifts: number;
  absentShifts: number;
  workMinutes: number;
  sessionUnits?: number;
  hourlyMinutes?: number;
  paidMinutes?: number;
  lateMinutes?: number;
  earlyMinutes?: number;
  overtimeMinutes?: number;
}

export interface PayrollLine {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  workMinutes: number;
  hourlyRate: number;
  workAmount: number;
  allowance: number;
  total: number;
  paidMinutes?: number;
  overtimeMinutes?: number;
  overtimeAmount?: number;
}

export interface Payroll {
  id: string;
  periodId: string;
  status: 'DRAFT' | 'CONFIRMED';
  confirmedAt: string | null;
  confirmedBy: string | null;
  lines: PayrollLine[];
  total: number;
}

export type PayrollPaymentMethod = 'CASH' | 'BANK_TRANSFER';

export interface PayrollPayment {
  id: string;
  lineId: string;
  amount: number;
  paidOn: string;
  method: PayrollPaymentMethod;
  note: string | null;
  recordedAt: string;
  recordedBy: string;
}

export interface PayrollPaymentRequest {
  batchId: string;
  paidOn: string;
  method: PayrollPaymentMethod;
  note: string;
  lines: { lineId: string; amount: number }[];
}

export interface MonthView {
  period: Period | null;
  entries: Entry[];
  summary: Summary[];
  payroll: Payroll | null;
}

export interface ImportResult {
  rows: {
    row: number;
    employeeCode: string | null;
    shiftCode: string | null;
    workDate: string | null;
    inTime: string | null;
    outTime: string | null;
    status: 'NEW' | 'DUPLICATE' | 'ERROR';
    message: string | null;
    symbolCode?: string | null;
  }[];
  newCount: number;
  duplicateCount: number;
  errorCount: number;
  saved: boolean;
}

@Injectable({ providedIn: 'root' })
export class AttendancePayrollService {
  private readonly api = environment.apiBaseUrl + API_ENDPOINTS.attendancePayroll;
  private readonly options = { headers: SKIP_ERROR_TOAST };

  constructor(private readonly http: HttpClient) {}

  branches() {
    return this.get<BranchOption[]>('/branches');
  }

  setup(branchId: string) {
    return this.get<Setup>('/setup', { branchId });
  }

  periods(type: PeriodListType, filter: PeriodFilter) {
    return this.get<PageResponse<PeriodOverview>>('/periods', {
      type, branchId: filter.branchId, from: filter.from, to: filter.to, status: filter.status,
      page: String(filter.page), size: String(filter.size)
    });
  }

  month(branchId: string, month: string, showPageLoading = true) {
    return this.get<MonthView>('/month', { branchId, month }, showPageLoading);
  }

  saveEmployee(branchId: string, input: { accountId: string; externalCode: string }) {
    return this.put('/employees', { branchId, ...input });
  }

  saveShift(branchId: string, input: ShiftInput) {
    return this.put('/shifts', {
      branchId, ...input, startTime: this.withSeconds(input.startTime), endTime: this.withSeconds(input.endTime)
    });
  }

  saveSymbol(branchId: string, symbol: AttendanceSymbol) {
    return this.put('/symbols', { branchId, ...symbol });
  }

  saveRate(branchId: string, input: { employeeId: string; month: string; hourlyRate: number | null }) {
    return this.put('/rates', { branchId, ...input });
  }

  createPeriod(branchId: string, month: string) {
    return this.post<Period>('/periods', { branchId, month });
  }

  saveEntry(periodId: string, entry: EntryInput) {
    return this.put('/periods/' + periodId + '/entries', {
      ...entry, inTime: this.withSeconds(entry.inTime), outTime: this.withSeconds(entry.outTime)
    });
  }

  importTemplate(mode: AttendanceMode) {
    return this.http.get(this.api + '/import-template', {
      ...this.options, params: { mode }, observe: 'response', responseType: 'blob'
    }).pipe(map(response => {
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const filename = /(?:^|;)\s*filename=(?:"([^"]+)"|([^;]+))/i.exec(disposition);
      if (!response.body?.size) throw new Error('Không tải được mẫu chấm công.');
      return { blob: response.body, filename: (filename?.[1] ?? filename?.[2])?.trim() || 'mau-cham-cong.xlsx' };
    }));
  }

  importFile(periodId: string, file: File, confirm: boolean, mode: AttendanceMode) {
    const data = new FormData();
    data.append('file', file);
    return this.post<ImportResult>('/periods/' + periodId + '/imports/' + (confirm ? 'confirm' : 'preview'), data, { mode });
  }

  closePeriod(periodId: string) {
    return this.post('/periods/' + periodId + '/close', {});
  }

  generate(periodId: string) {
    return this.post<Payroll>('/periods/' + periodId + '/payroll', {});
  }

  saveAllowance(payrollId: string, lineId: string, amount: number) {
    return this.put('/payroll/' + payrollId + '/lines/' + lineId, { amount });
  }

  confirmPayroll(payrollId: string) {
    return this.post('/payroll/' + payrollId + '/confirm', {});
  }

  payments(payrollId: string) {
    return this.http.get<BaseResponse<PayrollPayment[]> | null>(this.api + '/payroll/' + payrollId + '/payments', {
      headers: { ...this.options.headers, ...SKIP_LOADING }
    }).pipe(map(response => {
      if (response?.success !== true || !Array.isArray(response.data)) {
        throw new Error('Backend chưa trả được lịch sử thanh toán lương. Vui lòng tải lại.');
      }
      return response.data;
    }));
  }

  recordPayment(payrollId: string, payment: PayrollPaymentRequest) {
    return this.http.post<BaseResponse<null> | null>(
      this.api + '/payroll/' + payrollId + '/payments', payment, this.options
    ).pipe(map(response => {
      if (response?.success !== true) {
        throw new Error('Backend chưa xác nhận ghi nhận khoản chi. Vui lòng đối chiếu lịch sử.');
      }
    }));
  }

  private get<T>(path: string, params?: Record<string, string>, showPageLoading = true) {
    const headers: Record<string, string> = showPageLoading
      ? this.options.headers : { ...this.options.headers, ...SKIP_LOADING };
    return this.http.get<BaseResponse<T>>(this.api + path, { headers, params }).pipe(map(response => response.data));
  }

  private withSeconds(time: string | null): string | null {
    return time?.length === 5 ? time + ':00' : time || null;
  }

  private put(path: string, body: object) {
    return this.http.put<BaseResponse<void>>(this.api + path, body, this.options);
  }

  private post<T = void>(path: string, body: object, params?: Record<string, string>) {
    return this.http.post<BaseResponse<T>>(this.api + path, body, { ...this.options, params }).pipe(map(response => response.data));
  }
}
