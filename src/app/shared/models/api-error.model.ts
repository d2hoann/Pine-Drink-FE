import { FieldError } from './field-error.model';

export interface ApiError {
  success?: boolean;
  status: number;
  errorCode?: string;
  /** Nội dung lỗi chưa đọc khi request tải tệp bị từ chối. */
  blob?: Blob;
  message?: string;
  fieldErrors?: FieldError[];
  errors?: FieldError[];
  retryAfter?: number;
  traceId?: string;
  timestamp?: string;
}
