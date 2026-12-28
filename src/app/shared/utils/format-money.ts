import { APP_LOCALE } from '../../core/constants/app.constants';

const numberFormat = new Intl.NumberFormat(APP_LOCALE);
const currencyFormat = new Intl.NumberFormat(APP_LOCALE, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

/** Giá trên trang khách, ví dụ 35.000đ. */
export function formatPrice(price?: number | null): string {
  return numberFormat.format(price || 0) + 'đ';
}

/** Số tiền trên trang quản trị, ví dụ 35.000 ₫. */
export function formatCurrency(amount?: number | null): string {
  return currencyFormat.format(amount || 0);
}
