import { ProductSummary } from '../../products/models/product.model';

export type ReportType = 'PRODUCT_CATALOG' | 'SALES_DETAIL' | 'CASH_CLOSING' | string;
export type ReportFileFormat = 'PDF' | 'XLSX' | string;
export type ReportJobStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED' | string;

export interface CreateReportJobRequest {
  reportType: ReportType;
  fileFormat: ReportFileFormat;
  filters?: string | null;
  branchId?: string | null;
}

export interface ReportJobResponse {
  id: string;
  reportType: ReportType;
  fileFormat: ReportFileFormat;
  branchId?: string | null;
  filters?: string | null;
  status: ReportJobStatus;
  fileUrl?: string | null;
  errorMessage?: string | null;
  requestedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface ReportJobFilters {
  fromDate?: string | null;
  toDate?: string | null;
  reportType?: ReportType | null;
  fileFormat?: ReportFileFormat | null;
  status?: ReportJobStatus | null;
}

/** Kỳ báo cáo người dùng chọn trong popup. */
export interface ReportPeriodParams {
  period: string;
  fromDate: string;
  toDate: string;
}

export interface SalesReportParams extends ReportPeriodParams {
  branchId: string;
  product: ProductSummary | null;
}

export interface StatisticsReportParams extends ReportPeriodParams {
  branchId: string;
  groupBy?: 'DAY' | 'MONTH';
  sortBy?: 'QUANTITY' | 'REVENUE';
  limit?: number;
}

export interface ProductReportParams {
  categoryId: string;
  status: string;
}

export interface SalesDetailReportRequest {
  branchId: string;
  fromDate: string;
  toDate: string;
  productId?: string | null;
  fileFormat: 'PDF' | 'XLSX';
}

export interface SalesDetailReportRow {
  orderCode: string;
  completedAt: string;
  branchCode: string;
  branchName: string;
  productCode: string;
  productName: string;
  variantName?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  orderType: string;
  paymentMethod?: string | null;
  customerName: string;
  totalRows: number;
  reportTotal: number;
  /** Chỉ có khi không lọc theo sản phẩm. */
  discountTotal?: number | null;
  deliveryTotal?: number | null;
  netTotal?: number | null;
}

export interface ReportJobStatsResponse {
  total: number;
  completed: number;
  running: number;
  failed: number;
}

export interface ReportOptionsResponse {
  categories: Array<{
    id: string;
    code?: string;
    name: string;
    imageUrl?: string;
  }>;
  stats: ReportJobStatsResponse;
}

export type StatisticsReportKind = 'revenue' | 'best-sellers';

export interface StatisticsReportRequest {
  branchId?: string | null;
  fromDate: string;
  toDate: string;
  groupBy?: 'DAY' | 'MONTH';
  sortBy?: 'QUANTITY' | 'REVENUE';
  limit?: number;
  fileFormat: 'PDF' | 'XLSX';
}

export interface RevenueReportRow {
  period: string;
  branchCode?: string | null;
  branchName?: string | null;
  orders: number;
  goodsAmount: number;
  discountAmount: number;
  deliveryFee: number;
  revenue: number;
  averageOrderValue: number;
}

export interface RevenueReport {
  rows: RevenueReportRow[];
  total: RevenueReportRow;
}

export interface BestSellerReport {
  rows: {
    rank: number;
    productCode: string;
    productName: string;
    categoryName?: string | null;
    orders: number;
    quantity: number;
    revenue: number;
    revenueShare: number;
  }[];
  totalQuantity: number;
  totalRevenue: number;
}
