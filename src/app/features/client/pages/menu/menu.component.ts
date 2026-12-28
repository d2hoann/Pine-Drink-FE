import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, Subject, takeUntil } from 'rxjs';
import { normalizeSearchText } from '../../../../shared/utils/normalize-search-text';

import { BranchProductAvailability } from '../../../branches/models/branch-availability.model';
import { Branch } from '../../../branches/models/branch.model';
import { BranchAvailabilityService } from '../../../branches/services/branch-availability.service';
import { BranchService } from '../../../branches/services/branch.service';
import { Category } from '../../../categories/models/category.model';
import { CategoryService } from '../../../categories/services/category.service';
import { ProductSummary } from '../../../products/models/product.model';
import { ProductService } from '../../../products/services/product.service';
import { CartService } from '../../services/cart.service';
import { CartItem } from '../../models/cart.model';
import { ClientCategoryTab } from '../../models/menu.model';
import { AuthService } from '../../../../core/services/auth.service';
import { formatPrice } from '../../../../shared/utils/format-money';
import { OrderMode, toOrderMode } from '../../../../shared/utils/order-mode';
import { SESSION_KEYS } from '../../../../core/constants/app.constants';

type MenuSort = 'best-seller' | 'newest' | 'price-low' | 'price-high' | 'name-asc' | 'name-desc';

@Component({
  selector: 'app-menu',
  templateUrl: './menu.component.html',
  styleUrls: ['./menu.component.scss']
})
export class MenuComponent implements OnInit, OnDestroy {
  allProducts: ProductSummary[] = [];
  filteredProducts: ProductSummary[] = [];
  categories: ClientCategoryTab[] = [];
  selectedBranch: Branch | null = null;
  productAvailabilityMap = new Map<string, BranchProductAvailability>();
  cartItems: CartItem[] = [];
  orderMode: OrderMode = 'PICKUP';

  selectedCategoryId = 'all';
  searchQuery = '';
  sortBy: MenuSort = 'best-seller';
  currentPage = 1;
  pageSize = 12;
  loading = false;
  errorMessage = '';
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly productService: ProductService,
    private readonly categoryService: CategoryService,
    private readonly branchService: BranchService,
    private readonly branchAvailabilityService: BranchAvailabilityService,
    private readonly cartService: CartService,
    private readonly authService: AuthService
  ) { }

  ngOnInit(): void {
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      const branchId = params['branchId'];
      if (branchId) {
        sessionStorage.setItem(SESSION_KEYS.branchId, branchId);
      }
      if (params['mode']) {
        this.orderMode = toOrderMode(params['mode']);
        sessionStorage.setItem(SESSION_KEYS.orderMode, this.orderMode);
      }
      this.searchQuery = params['q'] || '';
      this.selectedCategoryId = params['category'] || 'all';
      this.filterProducts();
    });
    this.loadData();
    this.loadCartData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.loading = true;
    this.errorMessage = '';

    forkJoin({
      productsPage: this.productService.getProductSummaries(0, 100, '', '', 'ACTIVE'),
      categories: this.categoryService.getActiveCategories()
    }).subscribe({
      next: ({ productsPage, categories }) => {
        this.allProducts = productsPage.content.filter(product => product.status === 'ACTIVE');
        this.categories = this.buildCategoryTabs(categories);
        this.filteredProducts = [...this.allProducts];
        this.loadSelectedBranch();
        this.filterProducts();
        this.loading = false;
      },
      error: () => {
        this.allProducts = [];
        this.filteredProducts = [];
        this.categories = [{ id: 'all', name: 'Tất cả', icon: 'apps', count: 0 }];
        this.errorMessage = 'Không tải được thực đơn. Vui lòng thử lại sau.';
        this.loading = false;
      }
    });
  }

  loadCartData(): void {
    const branchId = this.selectedBranch?.id || sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    if (!branchId || !this.authService.isAuthenticated()) {
      this.cartItems = [];
      return;
    }

    this.cartService.getActiveCart(branchId).subscribe({
      next: cart => {
        this.cartItems = cart.items || [];
      },
      error: () => {
        this.cartItems = [];
      }
    });
  }

  filterProducts(): void {
    let filtered = [...this.allProducts];

    if (this.selectedCategoryId !== 'all') {
      filtered = filtered.filter(product => this.productBelongsToCategory(product, this.selectedCategoryId));
    }

    if (this.searchQuery.trim()) {
      const query = normalizeSearchText(this.searchQuery.trim());
      filtered = filtered.filter(product =>
        normalizeSearchText(product.name).includes(query) ||
        normalizeSearchText(product.description || '').includes(query) ||
        normalizeSearchText(product.categoryName || '').includes(query)
      );
    }

    this.filteredProducts = filtered;
    this.currentPage = 1;
    this.sortProducts();
  }

  sortProducts(): void {
    switch (this.sortBy) {
      case 'best-seller':
        this.filteredProducts.sort((a, b) => Number(b.bestSeller) - Number(a.bestSeller));
        break;
      case 'newest':
        this.filteredProducts.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        break;
      case 'price-low':
        this.filteredProducts.sort((a, b) => this.productDisplayPrice(a) - this.productDisplayPrice(b));
        break;
      case 'price-high':
        this.filteredProducts.sort((a, b) => this.productDisplayPrice(b) - this.productDisplayPrice(a));
        break;
      case 'name-asc':
        this.filteredProducts.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        break;
      case 'name-desc':
        this.filteredProducts.sort((a, b) => b.name.localeCompare(a.name, 'vi'));
        break;
    }

    this.normalizeCurrentPage();
  }

  get pagedProducts(): ProductSummary[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.filteredProducts.slice(start, start + this.pageSize);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredProducts.length / this.pageSize));
  }

  get pageNumbers(): number[] {
    const total = this.totalPages;
    const pages = new Set<number>([1, total, this.currentPage]);

    if (this.currentPage > 1) { pages.add(this.currentPage - 1); }
    if (this.currentPage < total) { pages.add(this.currentPage + 1); }

    return Array.from(pages).sort((a, b) => a - b);
  }

  get paginationStart(): number {
    return this.filteredProducts.length === 0 ? 0 : (this.currentPage - 1) * this.pageSize + 1;
  }

  get paginationEnd(): number {
    return Math.min(this.currentPage * this.pageSize, this.filteredProducts.length);
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) { return; }
    this.currentPage = page;
  }

  nextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  previousPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  selectCategory(categoryId: string): void {
    this.selectedCategoryId = categoryId;
    this.filterProducts();
  }

  selectSort(sortBy: MenuSort): void {
    this.sortBy = sortBy;
    this.sortProducts();
    this.currentPage = 1;
  }

  onSearchChange(): void {
    this.filterProducts();
  }

  get categoryTitle(): string {
    return this.categories.find(category => category.id === this.selectedCategoryId)?.name || 'Thực đơn';
  }

  addToCart(product: ProductSummary): void {
    if (this.isProductSoldOut(product)) { return; }
    const branchId = this.selectedBranch?.id || sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    if (branchId && this.selectedBranch?.name) {
      sessionStorage.setItem(SESSION_KEYS.branchId, branchId);
      sessionStorage.setItem(SESSION_KEYS.branchName, this.selectedBranch.name);
      sessionStorage.setItem(SESSION_KEYS.orderMode, this.orderMode);
    }
    this.router.navigate(['/product', product.id], {
      queryParams: branchId ? { branchId, mode: this.orderMode } : { mode: this.orderMode }
    });
  }

  viewCart(): void {
    this.router.navigate(['/cart']);
  }

  changeBranch(): void {
    this.router.navigate(['/stores']);
  }

  readonly formatPrice = formatPrice;

  productImage(product: ProductSummary): string {
    return product.imageUrl || 'assets/images/product-placeholder.svg';
  }

  productBadge(product: ProductSummary): string {
    if (this.isProductSoldOut(product)) { return 'Hết hàng'; }
    if (product.bestSeller) { return 'Bán chạy'; }
    if (product.featured) { return 'Nổi bật'; }
    return '';
  }

  isProductSoldOut(product: ProductSummary): boolean {
    const availability = this.productAvailabilityMap.get(product.id);
    return !!availability && (availability.status !== 'ACTIVE' || !availability.available);
  }

  productDisplayPrice(product: ProductSummary): number {
    const availability = this.productAvailabilityMap.get(product.id);
    return Number(availability?.salePrice) || product.price;
  }

  get cartCount(): number {
    return this.cartItems.reduce((sum, item) => sum + item.quantity, 0);
  }

  get cartTotal(): number {
    return this.cartItems.reduce((sum, item) => sum + item.totalPrice, 0);
  }

  private normalizeCurrentPage(): void {
    this.currentPage = Math.min(Math.max(this.currentPage, 1), this.totalPages);
  }

  private buildCategoryTabs(categories: Category[]): ClientCategoryTab[] {
    const activeCategories = categories.filter(category => category.status === 'ACTIVE');
    return [
      { id: 'all', name: 'Tất cả', icon: 'apps', count: this.allProducts.length },
      ...activeCategories.map(category => ({
        id: category.id,
        name: category.name,
        icon: this.categoryIcon(category.name),
        imageUrl: category.imageUrl,
        count: this.allProducts.filter(product =>
          product.categoryId === category.id ||
          this.normalizeCategoryName(product.categoryName) === this.normalizeCategoryName(category.name)
        ).length
      }))
    ];
  }

  private productBelongsToCategory(product: ProductSummary, categoryId: string): boolean {
    if (product.categoryId === categoryId) {
      return true;
    }

    const category = this.categories.find(item => item.id === categoryId);
    return !!category && this.normalizeCategoryName(product.categoryName) === this.normalizeCategoryName(category.name);
  }

  private normalizeCategoryName(value: string | null | undefined): string {
    return (value || '').trim().toLowerCase();
  }

  private categoryIcon(name: string): string {
    const normalized = name.toLowerCase();
    if (normalized.includes('coffee') || normalized.includes('cà phê')) { return 'local_cafe'; }
    if (normalized.includes('tea') || normalized.includes('trà')) { return 'emoji_food_beverage'; }
    if (normalized.includes('juice') || normalized.includes('nước ép')) { return 'nutrition'; }
    if (normalized.includes('freeze') || normalized.includes('đá')) { return 'ac_unit'; }
    return 'local_drink';
  }

  private loadSelectedBranch(): void {
    const storedBranchId = sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    const storedBranchName = sessionStorage.getItem(SESSION_KEYS.branchName) || '';
    this.orderMode = toOrderMode(sessionStorage.getItem(SESSION_KEYS.orderMode));

    this.branchService.getActiveBranches(0, 100).subscribe({
      next: page => {
        const branches = page.content || [];
        const storedBranch = branches.find(branch => branch.id === storedBranchId);
        const fallbackBranch = branches[0] || null;
        this.selectedBranch = storedBranch || fallbackBranch;

        if (this.selectedBranch) {
          sessionStorage.setItem(SESSION_KEYS.branchId, this.selectedBranch.id);
          sessionStorage.setItem(SESSION_KEYS.branchName, this.selectedBranch.name);
          this.loadProductAvailabilities(this.selectedBranch.id);
          this.loadCartData();
        }
      },
      error: () => {
        this.selectedBranch = storedBranchId
          ? ({ id: storedBranchId, name: storedBranchName || 'Chi nhánh đã chọn', status: 'ACTIVE' } as Branch)
          : null;

        if (storedBranchId) {
          this.loadProductAvailabilities(storedBranchId);
          this.loadCartData();
        }
      }
    });
  }

  private loadProductAvailabilities(branchId: string): void {
    this.productAvailabilityMap.clear();

    this.branchAvailabilityService.getProductAvailabilities(branchId).subscribe({
      next: availabilities => {
        this.productAvailabilityMap = new Map(
          availabilities
            .filter(item => item.productId)
            .map(item => [item.productId, item])
        );
        this.filterProducts();
      },
      error: () => {
        this.productAvailabilityMap.clear();
        this.filterProducts();
      }
    });
  }}
