import { Component, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

import { PageResponse } from '../../../../shared/models/page-response.model';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { ToastService } from '../../../../core/services/toast.service';
import { Topping } from '../../models/topping.model';
import { ToppingService } from '../../services/topping.service';
import { formatCurrency } from '../../../../shared/utils/format-money';
import { CARD_PAGE_SIZES, REQUIRED_FIELDS_MESSAGE } from '../../../../core/constants/app.constants';

@Component({
  selector: 'app-toppings-page',
  templateUrl: './toppings-page.component.html',
  styleUrls: ['./toppings-page.component.scss']
})
export class ToppingsPageComponent implements OnInit {
  pageSize = 12;
  readonly pageSizeOptions = CARD_PAGE_SIZES;

  readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    price: [0, [Validators.required, Validators.min(0)]],
    imageUrl: ['', [Validators.maxLength(1000)]],
    groupName: ['', [Validators.maxLength(100)]],
    status: ['ACTIVE' as Topping['status']]
  });

  toppings: Topping[] = [];
  pageData: PageResponse<Topping> = this.createEmptyPage();
  selectedTopping: Topping | null = null;
  loading = false;
  loadingDetail = false;
  saving = false;
  drawerOpen = false;
  errorMessage = '';
  searchTerm = '';
  statusFilter: 'ALL' | 'ACTIVE' | 'INACTIVE' = 'ALL';
  groupFilter = 'ALL';

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly toppingService: ToppingService,
    private readonly confirmDialog: ConfirmDialogService,
    private readonly toast: ToastService
  ) { }

  ngOnInit(): void {
    this.loadToppings();
  }

  get activeCount(): number {
    return this.toppings.filter((topping) => topping.status === 'ACTIVE').length;
  }

  get inactiveCount(): number {
    return this.toppings.filter((topping) => topping.status === 'INACTIVE').length;
  }

  get groupOptions(): string[] {
    return Array.from(new Set(this.toppings.map((topping) => topping.groupName || 'Khác'))).sort();
  }

  get visibleToppings(): Topping[] {
    const keyword = this.searchTerm.trim().toLowerCase();
    return this.toppings.filter((topping) => {
      const groupName = topping.groupName || 'Khác';
      const matchStatus = this.statusFilter === 'ALL' || topping.status === this.statusFilter;
      const matchGroup = this.groupFilter === 'ALL' || groupName === this.groupFilter;
      const matchSearch = !keyword || [topping.name, topping.code, groupName]
        .some((value) => (value || '').toLowerCase().includes(keyword));
      return matchStatus && matchGroup && matchSearch;
    });
  }

  openCreateDrawer(): void {
    this.selectedTopping = null;
    this.form.reset({ name: '', price: 0, imageUrl: '', groupName: '' });
    this.drawerOpen = true;
  }

  openEditDrawer(topping: Topping): void {
    this.loadingDetail = true;
    this.errorMessage = '';
    this.toppingService.getTopping(topping.id)
      .pipe(finalize(() => (this.loadingDetail = false)))
      .subscribe({
        next: (detail) => {
          this.selectedTopping = detail;
          this.form.reset({
            name: detail.name,
            price: detail.price || 0,
            imageUrl: detail.imageUrl || '',
            groupName: detail.groupName || '',
            status: detail.status
          });
          this.drawerOpen = true;
        },
        error: () => {
          this.errorMessage = 'Không tải được chi tiết topping. Vui lòng thử lại.';
        }
      });
  }

  closeDrawer(): void {
    if (this.saving) { return; }
    this.drawerOpen = false;
    this.selectedTopping = null;
  }

  saveTopping(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error(REQUIRED_FIELDS_MESSAGE);
      return;
    }

    const { status, ...createPayload } = this.form.getRawValue();
    const request$ = this.selectedTopping
      ? this.toppingService.updateTopping(this.selectedTopping.id, { ...createPayload, status })
      : this.toppingService.createTopping(createPayload);

    this.saving = true;
    this.errorMessage = '';

    request$
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.drawerOpen = false;
          this.loadToppings(this.pageData.page);
        },
        error: () => {
          this.errorMessage = 'Không lưu được topping. Vui lòng kiểm tra dữ liệu hoặc quyền thao tác.';
        }
      });
  }


  deleteTopping(topping: Topping): void {
    this.confirmDialog.confirm({
      title: 'Xác nhận xóa phần thêm?',
      message: `Phần thêm ${topping.name} sẽ bị xóa vĩnh viễn khỏi hệ thống.`,
      description: 'Thao tác này không thể hoàn tác.',
      confirmText: 'Xóa vĩnh viễn',
      cancelText: 'Hủy',
      type: 'danger',
      risks: ['Không thể xóa nếu phần thêm đang gắn với sản phẩm', 'Không thể khôi phục sau khi xóa']
    }).subscribe((confirmed) => {
      if (!confirmed) return;

      this.loading = true;
      this.errorMessage = '';

      this.toppingService.deleteTopping(topping.id)
        .pipe(finalize(() => (this.loading = false)))
        .subscribe({
          next: () => {
            const page = this.toppings.length === 1 && this.pageData.page > 0 ? this.pageData.page - 1 : this.pageData.page;
            this.loadToppings(page);
          }
        });
    });
  }

  refresh(): void {
    this.loadToppings(this.pageData.page);
  }

  changePage(page: number): void {
    if (page < 0 || page >= this.pageData.totalPages || page === this.pageData.page || this.loading) {
      return;
    }
    this.loadToppings(page);
  }

  changePageSize(size: number): void {
    this.pageSize = Number(size) || 12;
    this.loadToppings(0);
  }

  trackTopping(_: number, topping: Topping): string {
    return topping.id;
  }

  readonly formatCurrency = formatCurrency;

  private loadToppings(page = 0): void {
    this.loading = true;
    this.errorMessage = '';

    this.toppingService.getToppings(page, this.pageSize)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (pageResponse) => {
          this.pageData = pageResponse;
          this.toppings = pageResponse.content || [];
        },
        error: () => {
          this.pageData = this.createEmptyPage(page);
          this.toppings = [];
          this.errorMessage = 'Không tải được danh sách topping.';
        }
      });
  }

  private createEmptyPage(page = 0): PageResponse<Topping> {
    return {
      content: [],
      page,
      size: this.pageSize,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true
    };
  }
}
