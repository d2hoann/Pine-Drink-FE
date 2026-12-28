import { CommonModule } from '@angular/common';
import { Component, ElementRef, HostListener } from '@angular/core';

import { ThemeColorService } from '../../../core/services/theme-color.service';

/** Nút chọn màu nhấn cho trang quản trị. */
@Component({
  selector: 'app-theme-color-picker',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './theme-color-picker.component.html',
  styleUrls: ['./theme-color-picker.component.scss']
})
export class ThemeColorPickerComponent {
  open = false;

  constructor(
    readonly theme: ThemeColorService,
    private readonly host: ElementRef<HTMLElement>
  ) {}

  @HostListener('document:click', ['$event.target'])
  closeOutside(target: EventTarget | null): void {
    if (!this.host.nativeElement.contains(target as Node)) this.open = false;
  }

  @HostListener('keydown.escape')
  close(): void {
    this.open = false;
  }

  pickCustom(event: Event): void {
    this.theme.setColor((event.target as HTMLInputElement).value);
  }
}
