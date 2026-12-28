import { Component, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { finalize } from 'rxjs';

import { PageResponse } from '../../../../shared/models/page-response.model';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { ToastNotificationService } from '../../../../core/services/toast.service';
import { Category } from '../../models/category.model';
import { CategoryService } from '../../services/category.service';
import { CARD_PAGE_SIZES, REQUIRED_FIELDS_MESSAGE } from '../../../../core/constants/app.constants';

@Component({
  selector: 'app-categories-page',
  templateUrl: './categories-page.component.html',
  styleUrls: ['./categories-page.component.scss']
})
export class CategoriesPageComponent implements OnInit {
  pageSize = 12;
  readonly pageSizeOptions = CARD_PAGE_SIZES;

  readonly form = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    description: ['', [Validators.maxLength(255)]],
    imageUrl: ['', [Validators.maxLength(1000)]],
    displayOrder: [0, [Validators.min(0)]],
    status: ['ACTIVE' as 'ACTIVE' | 'INACTIVE']
  });

  categories: Category[] = [];
  pageData: PageResponse<Category> = this.createEmptyPage();
  selectedCategory: Category | null = null;
  loading = false;
  loadingDetail = false;
  saving = false;
  errorMessage = '';
  drawerOpen = false;
  imageBrokenIds = new Set<string>();
  searchTerm = '';
  statusFilter: 'ALL' | Category['status'] = 'ALL';

  selectedImageFile: File | null = null;
  previewImageUrl = '';

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly categoryService: CategoryService,
    private readonly confirmDialog: ConfirmDialogService,
    private readonly toast: ToastNotificationService
  ) {}

  ngOnInit(): void {
    this.loadCategories();
  }

  get activeCount(): number {
    return this.categories.filter((category) => category.status === 'ACTIVE').length;
  }

  get inactiveCount(): number {
    return this.categories.filter((category) => category.status === 'INACTIVE').length;
  }

  get nextDisplayOrder(): number {
    const maxOrder = this.categories.reduce((max, category) => Math.max(max, category.displayOrder || 0), 0);
    return maxOrder + 1;
  }

  get previewSource(): string {
    return this.previewImageUrl || this.form.get('imageUrl')?.value || '';
  }

  get filteredCategories(): Category[] {
    const keyword = this.searchTerm.trim().toLowerCase();

    return this.categories.filter((category) => {
      const matchesStatus = this.statusFilter === 'ALL' || category.status === this.statusFilter;
      const haystack = [category.name, category.code, category.description]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesKeyword = !keyword || haystack.includes(keyword);

      return matchesStatus && matchesKeyword;
    });
  }

  openCreateDrawer(): void {
    this.selectedCategory = null;
    this.selectedImageFile = null;
    this.previewImageUrl = '';
    this.form.reset({ name: '', description: '', imageUrl: '', displayOrder: this.nextDisplayOrder, status: 'ACTIVE' });
    this.drawerOpen = true;
  }

  openEditDrawer(category: Category): void {
    this.loadingDetail = true;
    this.errorMessage = '';
    this.categoryService.getCategoryById(category.id)
      .pipe(finalize(() => (this.loadingDetail = false)))
      .subscribe({
        next: (detail) => {
          this.selectedCategory = detail;
          this.selectedImageFile = null;
          this.previewImageUrl = '';
          this.form.reset({
            name: detail.name,
            description: detail.description || '',
            imageUrl: detail.imageUrl || '',
            displayOrder: detail.displayOrder || 0,
            status: detail.status
          });
          this.drawerOpen = true;
        },
        error: () => {
          this.errorMessage = 'Không tải được chi tiết danh mục. Vui lòng thử lại.';
        }
      });
  }

  closeDrawer(): void {
    if (this.saving) {
      return;
    }
    this.drawerOpen = false;
    this.selectedCategory = null;
  }

  saveCategory(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error(REQUIRED_FIELDS_MESSAGE);
      return;
    }

    const { status, ...createPayload } = this.form.getRawValue();
    const payload = { ...createPayload, status };
    this.saving = true;
    this.errorMessage = '';

    const request$ = this.selectedCategory
      ? this.categoryService.updateCategory(this.selectedCategory.id, payload, this.selectedImageFile || undefined)
      : this.categoryService.createCategory(createPayload, this.selectedImageFile || undefined);

    request$
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.drawerOpen = false;
          this.loadCategories(this.pageData.page);
        },
        error: () => {
          this.errorMessage = 'Không lưu được danh mục. Vui lòng kiểm tra dữ liệu hoặc quyền thao tác.';
        }
      });
  }

  deleteCategory(category: Category): void {
    this.confirmDialog.confirm({
      title: 'Xác nhận xóa danh mục?',
      message: `Danh mục ${category.name} sẽ bị xóa vĩnh viễn và không thể hoàn tác.`,
      confirmText: 'Xóa vĩnh viễn',
      cancelText: 'Hủy',
      type: 'danger'
    }).subscribe((confirmed) => {
      if (!confirmed) return;

      this.loading = true;
      this.errorMessage = '';

      this.categoryService.deleteCategory(category.id)
        .pipe(finalize(() => (this.loading = false)))
        .subscribe({
          next: () => {
            this.toast.success(`Đã xóa danh mục ${category.name}.`);
            const page = this.categories.length === 1 && this.pageData.page > 0 ? this.pageData.page - 1 : this.pageData.page;
            this.loadCategories(page);
          }
        });
    });
  }

  refresh(): void {
    this.loadCategories(this.pageData.page);
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) { return; }

    this.selectedImageFile = file;
    this.previewImageUrl = URL.createObjectURL(file);
  }

  onPageChange(page: number): void {
    this.loadCategories(page);
  }

  changePage(page: number): void {
    if (page < 0 || page >= this.pageData.totalPages || page === this.pageData.page || this.loading) {
      return;
    }

    this.loadCategories(page);
  }

  changePageSize(size: number): void {
    this.pageSize = Number(size) || 12;
    this.loadCategories(0);
  }

  markImageBroken(categoryId: string): void {
    this.imageBrokenIds.add(categoryId);
  }

  trackCategory(_: number, category: Category): string {
    return category.id;
  }

  private loadCategories(page = 0): void {
    this.loading = true;
    this.errorMessage = '';

    this.categoryService.getCategories(page, this.pageSize)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (pageResponse) => {
          this.pageData = this.normalizePage(pageResponse, page);
          this.categories = this.pageData.content;
        },
        error: () => {
          this.pageData = this.createEmptyPage(page);
          this.categories = [];
          this.errorMessage = 'Không tải được danh mục. Vui lòng kiểm tra quyền truy cập hoặc thử lại.';
        }
      });
  }

  private normalizePage(pageResponse: PageResponse<Category> | null | undefined, page: number): PageResponse<Category> {
    if (!pageResponse) {
      return this.createEmptyPage(page);
    }

    const content = Array.isArray(pageResponse.content) ? pageResponse.content : [];
    return {
      content,
      page: pageResponse.page ?? page,
      size: pageResponse.size ?? this.pageSize,
      totalElements: pageResponse.totalElements ?? content.length,
      totalPages: pageResponse.totalPages ?? (content.length ? 1 : 0),
      first: pageResponse.first ?? page === 0,
      last: pageResponse.last ?? true
    };
  }

  private createEmptyPage(page = 0): PageResponse<Category> {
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
