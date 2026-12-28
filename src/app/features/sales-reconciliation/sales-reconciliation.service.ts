import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { API_ENDPOINTS } from '../../core/constants/api-endpoints';
import { SKIP_ERROR_TOAST } from '../../core/constants/app.constants';
import { BaseResponse } from '../../shared/models/base-response.model';
import { PageResponse } from '../../shared/models/page-response.model';

export const RECONCILIATION_CHANNEL_LABELS = {
  CASH: 'Tiền mặt tại quầy',
  BANK_TRANSFER: 'Chuyển khoản',
  MOMO: 'MoMo',
  COD: 'Thu hộ khi giao hàng',
  VNPAY: 'VNPay',
  OTHER: 'Kênh khác'
};

export type Channel = keyof typeof RECONCILIATION_CHANNEL_LABELS;
export type ClosingFileFormat = 'PDF' | 'XLSX';

export interface BranchOption {
  id: string;
  code: string;
  name: string;
  canSubmit: boolean;
  canApprove: boolean;
}

export interface ChannelTotal {
  channel: Channel;
  transactionCount: number;
  paidAmount: number;
}

export interface ClosedChannel extends ChannelTotal {
  expectedAmount: number;
  actualAmount: number;
  difference: number;
}

export interface CashClosing {
  id: string;
  businessDate: string;
  status: 'PENDING' | 'APPROVED';
  version: number;
  openingCash: number;
  channels: ClosedChannel[];
  note: string;
  submittedBy: string;
  submittedAt: string;
  approvedBy: string | null;
  approvedAt: string | null;
}

export interface DailyReconciliation {
  totals: ChannelTotal[];
  basisToken: string;
  closing: CashClosing | null;
  transactionsChanged: boolean;
}

export interface ReconciliationPayment {
  id: string;
  transactionCode: string;
  orderCode: string;
  paymentMethod: string;
  amount: number;
  paidAt: string;
}

interface SubmitClosingRequest {
  basisToken: string;
  version: number | null;
  openingCash: number;
  actualAmounts: Partial<Record<Channel, number>>;
  note: string;
}

@Injectable({ providedIn: 'root' })
export class SalesReconciliationService {
  private readonly base = environment.apiBaseUrl + API_ENDPOINTS.salesReconciliation;

  constructor(private readonly http: HttpClient) {}

  branches() {
    return this.http.get<BaseResponse<BranchOption[]>>(`${this.base}/branches`).pipe(map(response => response.data));
  }

  overview(branchId: string, date: string) {
    return this.http.get<BaseResponse<DailyReconciliation>>(this.dayUrl(branchId, date)).pipe(map(response => response.data));
  }

  payments(branchId: string, date: string, page: number, size: number) {
    return this.http.get<BaseResponse<PageResponse<ReconciliationPayment>>>(`${this.dayUrl(branchId, date)}/payments`, {
      params: { page, size }
    }).pipe(map(response => response.data));
  }

  submit(branchId: string, date: string, request: SubmitClosingRequest) {
    return this.http.put<BaseResponse<CashClosing>>(`${this.dayUrl(branchId, date)}/closing`, request)
      .pipe(map(response => response.data));
  }

  approve(branchId: string, date: string, version: number) {
    return this.http.post<BaseResponse<CashClosing>>(`${this.dayUrl(branchId, date)}/approve`, null, { params: { version } })
      .pipe(map(response => response.data));
  }

  history(branchId: string, fromDate: string, toDate: string, page: number, size: number) {
    return this.http.get<BaseResponse<PageResponse<CashClosing>>>(`${this.base}/${encodeURIComponent(branchId)}/history`, {
      params: { fromDate, toDate, page, size }
    }).pipe(map(response => response.data));
  }

  export(branchId: string, fromDate: string, toDate: string, fileFormat: ClosingFileFormat) {
    return this.http.post(`${this.base}/export`, { branchId, fromDate, toDate, fileFormat }, {
      headers: SKIP_ERROR_TOAST, observe: 'response', responseType: 'blob'
    });
  }

  private dayUrl(branchId: string, date: string): string {
    return `${this.base}/${encodeURIComponent(branchId)}/${date}`;
  }
}
