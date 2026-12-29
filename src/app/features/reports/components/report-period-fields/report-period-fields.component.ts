import { Component, Input } from '@angular/core';
import { FormGroup } from '@angular/forms';

import { CUSTOM_REPORT_PERIOD, REPORT_PERIODS, getReportPeriod, toDateInput } from '../../utils/report-period';

/** Kỳ báo cáo, từ ngày và đến ngày. Form truyền vào cần có period, fromDate, toDate. */
@Component({
  selector: 'app-report-period-fields',
  templateUrl: './report-period-fields.component.html',
  styleUrls: ['./report-period-fields.component.scss']
})
export class ReportPeriodFieldsComponent {
  @Input() form!: FormGroup;
  readonly periods = REPORT_PERIODS;
  readonly today = toDateInput(new Date());

  /** Chọn kỳ thì điền sẵn từ ngày, đến ngày. */
  changePeriod(): void {
    const period = this.form.value.period;
    if (period !== CUSTOM_REPORT_PERIOD) this.form.patchValue(getReportPeriod(period));
  }

  /** Tự sửa ngày thì kỳ chuyển thành "Tùy chọn". */
  changeDate(): void {
    this.form.patchValue({ period: CUSTOM_REPORT_PERIOD });
  }
}
