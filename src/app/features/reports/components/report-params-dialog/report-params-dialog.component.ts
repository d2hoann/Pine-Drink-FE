import { Component, EventEmitter, Input, Output } from '@angular/core';

/** Khung popup chọn tham số báo cáo. Đặt trong thẻ form của từng báo cáo, các ô nhập truyền vào giữa thẻ. */
@Component({
  selector: 'app-report-params-dialog',
  templateUrl: './report-params-dialog.component.html',
  styleUrls: ['./report-params-dialog.component.scss']
})
export class ReportParamsDialogComponent {
  @Input() title = '';
  @Input() error: string | null = null;
  @Output() closed = new EventEmitter<void>();
}
