import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
  title?: string;
  /** Trang được mở khi bấm vào thông báo. */
  link?: string;
}

@Injectable({ providedIn: 'root' })
export class ToastNotificationService {
  private readonly toastsSubject = new BehaviorSubject<ToastMessage[]>([]);
  private sequence = 0;

  readonly toasts$ = this.toastsSubject.asObservable();

  show(message: string, type: ToastType = 'info', title?: string, duration = 3500, link?: string): void {
    const toast: ToastMessage = {
      id: ++this.sequence,
      type,
      message,
      title,
      link
    };

    this.toastsSubject.next([toast]);
    window.setTimeout(() => this.dismiss(toast.id), duration);
  }

  success(message: string, title?: string): void {
    this.show(message, 'success', title);
  }

  error(message: string, title?: string): void {
    this.show(message, 'error', title);
  }

  warning(message: string, title?: string): void {
    this.show(message, 'warning', title);
  }

  info(message: string, title?: string): void {
    this.show(message, 'info', title);
  }

  dismiss(id: number): void {
    this.toastsSubject.next(this.toastsSubject.value.filter((toast) => toast.id !== id));
  }
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  constructor(private readonly notifications: ToastNotificationService) {}

  get toasts$() {
    return this.notifications.toasts$;
  }

  show(message: string, type: ToastType = 'info', title?: string, duration = 3500): void {
    this.notifications.show(message, type, title, duration);
  }

  success(message: string, title?: string): void {
    this.notifications.success(message, title);
  }

  error(message: string, title?: string): void {
    this.notifications.error(message, title);
  }

  warning(message: string, title?: string): void {
    this.notifications.warning(message, title);
  }

  info(message: string, title?: string): void {
    this.notifications.info(message, title);
  }

  /** Báo tệp đang được kết xuất nền, bấm vào để mở trang tiến trình. */
  exportQueued(): void {
    this.notifications.show(
      'Quá trình kết xuất đã được đưa vào tiến trình nền. Bấm vào đây để xem Tiến trình báo cáo.',
      'info', 'Đang kết xuất báo cáo', 7000, '/admin/reports/processes'
    );
  }

  dismiss(id: number): void {
    this.notifications.dismiss(id);
  }
}
