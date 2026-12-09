import { NgModule } from '@angular/core';
import { NoPreloading, RouterModule, Routes } from '@angular/router';

import { AuthGuard } from './core/guards/auth.guard';
import { HR_PERMISSIONS } from './features/attendance-payroll/hr-navigation';
import { AdminLayoutComponent } from './layout/admin-layout/admin-layout.component';
import { AuthLayoutComponent } from './layout/auth-layout/auth-layout.component';
import { ClientLayoutComponent } from './layout/client-layout/client-layout.component';
/**
 * Định nghĩa cấu hình route cho ứng dụng.
 */
const routes: Routes = [
  {
    path: '',
    component: ClientLayoutComponent,
    children: [
      {
        path: '',
        loadChildren: () => import('./features/client/client.module').then((m) => m.ClientModule)
      },
      {
        path: 'chat',
        canActivate: [AuthGuard],
        loadChildren: () => import('./features/chat-realtime/chat-realtime.module').then((m) => m.ChatRealtimeModule)
      }
    ]
  },
  {
    path: 'auth',
    component: AuthLayoutComponent,
    children: [
      {
        path: '',
        loadChildren: () => import('./features/auth/auth.module').then((m) => m.AuthModule)
      }
    ]
  },
  {
    path: 'admin',
    component: AdminLayoutComponent,
    canActivate: [AuthGuard],
    canActivateChild: [AuthGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        data: { permission: 'REPORT_VIEW' },
        loadChildren: () => import('./features/dashboard/dashboard.module').then((m) => m.DashboardModule)
      },
      {
        path: 'products',
        data: { roles: ['ADMIN', 'MANAGER'] },
        loadChildren: () => import('./features/products/products.module').then((m) => m.ProductsModule)
      },
      {
        path: 'branches',
        data: { permission: 'BRANCH_VIEW' },
        loadChildren: () => import('./features/branches/branches.module').then((m) => m.BranchesModule)
      },
      {
        path: 'categories',
        data: { roles: ['ADMIN', 'MANAGER'] },
        loadChildren: () => import('./features/categories/categories.module').then((m) => m.CategoriesModule)
      },
      {
        path: 'toppings',
        data: { roles: ['ADMIN', 'MANAGER'] },
        loadChildren: () => import('./features/toppings/toppings.module').then((m) => m.ToppingsModule)
      },
      {
        path: 'orders',
        data: { roles: ['ADMIN', 'MANAGER', 'DELIVERY'] },
        loadChildren: () => import('./features/orders/orders.module').then((m) => m.OrdersModule)
      },
      {
        path: 'customers',
        data: { roles: ['ADMIN', 'MANAGER'] },
        loadChildren: () => import('./features/customers/customers.module').then((m) => m.CustomersModule)
      },
      {
        path: 'accounts',
        data: { permission: 'ACCOUNT_VIEW' },
        loadChildren: () => import('./features/accounts/accounts.module').then((m) => m.AccountsModule)
      },
      {
        path: 'permissions',
        data: { permission: 'ROLE_PERMISSION_VIEW' },
        loadChildren: () => import('./features/permissions/permissions.module').then((m) => m.PermissionsModule)
      },
      {
        path: 'vouchers',
        data: { roles: ['ADMIN', 'MANAGER'] },
        loadChildren: () => import('./features/vouchers/vouchers.module').then((m) => m.VouchersModule)
      },
      {
        path: 'chat-realtime',
        data: { roles: ['ADMIN', 'MANAGER', 'DELIVERY'] },
        loadChildren: () => import('./features/chat-realtime/chat-realtime.module').then((m) => m.ChatRealtimeModule)
      },
      { path: 'attendance-payroll', pathMatch: 'full', redirectTo: 'hr' },
      {
        path: 'hr',
        data: { permissions: HR_PERMISSIONS },
        loadChildren: () => import('./features/attendance-payroll/hr.routes').then(module => module.HR_ROUTES)
      },
      {
        path: 'sales-reconciliation',
        data: { permission: 'RECONCILIATION_VIEW' },
        loadComponent: () => import('./features/sales-reconciliation/sales-reconciliation.component')
          .then((m) => m.SalesReconciliationComponent)
      },
      {
        path: 'reports',
        data: { permission: 'REPORT_VIEW' },
        loadChildren: () => import('./features/reports/reports.module').then((m) => m.ReportsModule)
      }
    ]
  },
  { path: '**', redirectTo: '' }
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, {
      scrollPositionRestoration: 'enabled',
      preloadingStrategy: NoPreloading
    })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule {}
