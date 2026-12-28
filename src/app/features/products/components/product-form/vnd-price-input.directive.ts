import { Directive, ElementRef, forwardRef, HostListener } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { APP_LOCALE } from '../../../../core/constants/app.constants';

@Directive({
  selector: 'input[appVndPrice]',
  standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => VndPriceInputDirective), multi: true }]
})
export class VndPriceInputDirective implements ControlValueAccessor {
  private readonly formatter = new Intl.NumberFormat(APP_LOCALE, { maximumFractionDigits: 0 });
  private onChange: (value: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private readonly element: ElementRef<HTMLInputElement>) {}

  writeValue(value: number | null): void {
    this.element.nativeElement.value = value == null ? '' : this.formatter.format(value);
  }

  registerOnChange(fn: (value: number | null) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }

  setDisabledState(disabled: boolean): void { this.element.nativeElement.disabled = disabled; }

  @HostListener('input')
  input(): void {
    const input = this.element.nativeElement;
    const raw = input.value;
    const caret = input.selectionStart ?? raw.length;
    const digitsBeforeCaret = raw.slice(0, caret).replace(/\D/g, '').length;
    const normalized = raw.replace(/[.,\s]/g, '');
    const value = /^-?\d+$/.test(normalized) ? Number(normalized) : NaN;
    if (!Number.isSafeInteger(value)) {
      this.onChange(null);
      return;
    }

    input.value = this.formatter.format(value);
    // Keep editing in the same place when grouping separators are inserted.
    let position = raw.startsWith('-') && caret > 0 ? 1 : 0;
    let digits = 0;
    while (position < input.value.length && digits < digitsBeforeCaret) {
      if (/\d/.test(input.value[position])) digits++;
      position++;
    }
    input.setSelectionRange(position, position);
    this.onChange(value);
  }

  @HostListener('blur')
  blur(): void { this.onTouched(); }
}
