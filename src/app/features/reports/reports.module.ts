import { NgModule } from '@angular/core';

import { SharedModule } from '../../shared/shared.module';
import { ProductPickerComponent } from '../products/components/product-picker/product-picker.component';
import { ReportsRoutingModule } from './reports-routing.module';
import { ReportParamsDialogComponent } from './components/report-params-dialog/report-params-dialog.component';
import { ReportPeriodFieldsComponent } from './components/report-period-fields/report-period-fields.component';
import { ProductReportPageComponent } from './pages/product-report-page/product-report-page.component';
import { ReportsPageComponent } from './pages/reports-page/reports-page.component';
import { StatisticsReportPageComponent } from './pages/statistics-report-page/statistics-report-page.component';
import { ReportProcessesPageComponent } from './pages/report-processes-page/report-processes-page.component';

@NgModule({
  declarations: [
    ReportParamsDialogComponent,
    ReportPeriodFieldsComponent,
    ReportsPageComponent,
    ProductReportPageComponent,
    StatisticsReportPageComponent,
    ReportProcessesPageComponent
  ],
  imports: [SharedModule, ReportsRoutingModule, ProductPickerComponent]
})
export class ReportsModule {}
