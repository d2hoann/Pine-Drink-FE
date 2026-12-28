import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { ProductReportPageComponent } from './pages/product-report-page/product-report-page.component';
import { ReportsPageComponent } from './pages/reports-page/reports-page.component';
import { StatisticsReportPageComponent } from './pages/statistics-report-page/statistics-report-page.component';
import { ReportProcessesPageComponent } from './pages/report-processes-page/report-processes-page.component';

const routes: Routes = [
  { path: 'processes', component: ReportProcessesPageComponent },
  { path: 'sales', component: ReportsPageComponent },
  { path: 'revenue', component: StatisticsReportPageComponent, data: { kind: 'revenue' } },
  { path: 'best-sellers', component: StatisticsReportPageComponent, data: { kind: 'best-sellers' } },
  { path: 'products', component: ProductReportPageComponent },
  { path: '', pathMatch: 'full', redirectTo: 'sales' }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ReportsRoutingModule {}
