export type OrderMode = 'PICKUP' | 'DELIVERY';

/** Đọc hình thức nhận hàng đã lưu, giá trị lạ hoặc rỗng được coi là nhận tại quầy. */
export function toOrderMode(value: string | null): OrderMode {
  return value === 'DELIVERY' ? 'DELIVERY' : 'PICKUP';
}
