import { CommonModule } from '@angular/common';
import { Component, ElementRef, forwardRef, HostListener, Input, OnDestroy, ViewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

type PopupElement = HTMLElement & { showPopover?: () => void; hidePopover?: () => void };

let nextId = 0;

/** Ô chọn tháng tiếng Việt, giá trị dạng yyyy-MM. Ô tháng của trình duyệt hiện theo ngôn ngữ máy nên không dùng. */
@Component({
  selector: 'app-month-picker',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './month-picker.component.html',
  styleUrls: ['./month-picker.component.scss'],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MonthPickerComponent), multi: true }]
})
export class MonthPickerComponent implements ControlValueAccessor, OnDestroy {
  @ViewChild('field', { static: true }) private field!: ElementRef<HTMLButtonElement>;
  @ViewChild('popup', { static: true }) private popup!: ElementRef<PopupElement>;

  @Input() inputId = 'pine-month-' + ++nextId;
  @Input() label = 'Chọn tháng';
  @Input() placeholder = 'Chọn tháng';
  @Input() clearable = false;
  @Input() min = '1900-01';
  @Input() max = '9999-12';
  @Input() set disabled(value: boolean) {
    this.inputDisabled = value;
    if (value) this.close();
  }

  readonly months = Array.from({ length: 12 }, (_, index) => index + 1);
  open = false;
  value = '';
  year = new Date().getFullYear();

  private inputDisabled = false;
  private formDisabled = false;
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private readonly host: ElementRef<HTMLElement>) {}

  ngOnDestroy(): void { this.close(); }

  get isDisabled(): boolean { return this.inputDisabled || this.formDisabled; }
  get displayValue(): string { return this.value ? 'Tháng ' + this.value.slice(5) + '/' + this.value.slice(0, 4) : ''; }

  writeValue(value: string | null): void { this.value = value ?? ''; }
  registerOnChange(callback: (value: string) => void): void { this.onChange = callback; }
  registerOnTouched(callback: () => void): void { this.onTouched = callback; }
  setDisabledState(disabled: boolean): void {
    this.formDisabled = disabled;
    if (disabled) this.close();
  }

  monthValue(month: number): string {
    return String(this.year).padStart(4, '0') + '-' + String(month).padStart(2, '0');
  }

  isAllowed(value: string): boolean {
    return value >= (this.min || '1900-01') && value <= (this.max || '9999-12');
  }

  canShowYear(year: number): boolean {
    const text = String(year).padStart(4, '0');
    return text >= (this.min || '1900').slice(0, 4) && text <= (this.max || '9999').slice(0, 4);
  }

  toggle(): void {
    if (this.open) {
      this.close();
      return;
    }
    if (this.isDisabled) return;
    this.year = this.value ? Number(this.value.slice(0, 4)) : new Date().getFullYear();
    this.open = true;
    const popup = this.popup.nativeElement;
    popup.hidden = false;
    // Đưa bảng tháng lên lớp nổi để không bị cắt trong vùng cuộn hoặc hộp thoại.
    popup.showPopover?.();
    this.position();
    document.addEventListener('scroll', this.reposition, true);
  }

  select(value: string): void {
    this.close();
    this.field.nativeElement.focus();
    if (value === this.value) return;
    this.value = value;
    this.onChange(value);
  }

  onEscape(event: Event): void {
    if (!this.open) return;
    // Giữ Escape trong ô chọn để hộp thoại cha vẫn mở.
    event.preventDefault();
    event.stopPropagation();
    this.close();
    this.field.nativeElement.focus();
  }

  onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && this.host.nativeElement.contains(next)) return;
    this.onTouched();
    if (next) this.close();
  }

  @HostListener('document:pointerdown', ['$event.target'])
  closeOutside(target: Node): void {
    if (this.open && !this.host.nativeElement.contains(target)) this.close();
  }

  @HostListener('window:resize')
  position(): void {
    if (!this.open) return;
    const popup = this.popup.nativeElement;
    const rect = this.field.nativeElement.getBoundingClientRect();
    const showAbove = window.innerHeight - rect.bottom < popup.offsetHeight + 8 && rect.top > popup.offsetHeight + 8;
    popup.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - popup.offsetWidth - 8)) + 'px';
    popup.style.top = (showAbove ? rect.top - popup.offsetHeight - 4 : rect.bottom + 4) + 'px';
  }

  private readonly reposition = (): void => this.position();

  private close(): void {
    if (!this.open) return;
    this.open = false;
    document.removeEventListener('scroll', this.reposition, true);
    const popup = this.popup.nativeElement;
    popup.hidePopover?.();
    popup.hidden = true;
  }
}
