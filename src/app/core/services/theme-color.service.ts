import { DOCUMENT } from '@angular/common';
import { Inject, Injectable } from '@angular/core';

export interface ThemeColor {
  name: string;
  value: string;
}

/** Màu nhấn của trang quản trị, nhớ theo từng trình duyệt. */
@Injectable({ providedIn: 'root' })
export class ThemeColorService {
  readonly presets: ThemeColor[] = [
    { name: 'Xanh dương', value: '#1f5f99' },
    { name: 'Cam', value: '#c2410c' },
    { name: 'Xanh đen', value: '#2c3e50' },
    { name: 'Tím', value: '#6d28d9' },
    { name: 'Hồng', value: '#be185d' },
    { name: 'Xanh ngọc', value: '#0f766e' },
    { name: 'Xanh lá', value: '#166534' }
  ];
  color = this.presets[0].value;
  private readonly storageKey = 'pine_drink_admin_color';

  constructor(@Inject(DOCUMENT) private readonly document: Document) {
    this.apply(localStorage.getItem(this.storageKey) || '');
  }

  setColor(color: string): void {
    this.apply(color);
    localStorage.setItem(this.storageKey, this.color);
  }

  private apply(color: string): void {
    this.color = /^#[0-9a-f]{6}$/i.test(color) ? this.toReadable(color.toLowerCase()) : this.presets[0].value;
    this.document.documentElement.style.setProperty('--admin-primary', this.color);
  }

  /** Làm đậm màu quá sáng để chữ trắng trên nút vẫn đọc được (tương phản tối thiểu 4,5:1). */
  private toReadable(color: string): string {
    let channels = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
    while (1.05 / (this.luminance(channels) + 0.05) < 4.5) {
      channels = channels.map(channel => Math.floor(channel * 0.95));
    }
    return '#' + channels.map(channel => channel.toString(16).padStart(2, '0')).join('');
  }

  private luminance(channels: number[]): number {
    const [red, green, blue] = channels.map(channel => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }
}
