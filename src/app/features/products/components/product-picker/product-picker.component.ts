import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize, of, switchMap, timer } from 'rxjs';

import { ComboboxComponent } from '../../../../shared/components/combobox/combobox.component';
import { ComboboxOptionDirective } from '../../../../shared/components/combobox/combobox-option.directive';
import { ProductSummary } from '../../models/product.model';
import { ProductService } from '../../services/product.service';

@Component({
  selector: 'app-product-picker',
  standalone: true,
  imports: [CommonModule, FormsModule, ComboboxComponent, ComboboxOptionDirective],
  template: `
    <app-combobox [inputId]="inputId" [ngModel]="selectedId" (ngModelChange)="selectProduct($event)"
      label="Sản phẩm" [placeholder]="allowAll ? 'Tất cả sản phẩm' : 'Chọn sản phẩm'"
      [remoteSearch]="true" [selectedLabel]="selectedLabel"
      [optionsLoading]="loading" [optionsLoadFailed]="loadFailed"
      (queryChange)="search($event)" (endReached)="loadMore()" (retryOptions)="retry()">
      <ng-container *ngIf="allowAll && !query">
        <ng-template comboOption value="" label="Tất cả sản phẩm"></ng-template>
      </ng-container>
      <ng-template comboOption *ngFor="let product of products; trackBy: trackProduct"
        [value]="product.id" [label]="productLabel(product)"></ng-template>
    </app-combobox>
  `,
  styles: [`:host { display: block; min-width: 0; } app-combobox { width: 100%; }`]
})
export class ProductPickerComponent implements OnInit, OnDestroy {
  @Input() inputId = 'product-picker';
  @Input() allowAll = false;
  @Input() selectedId = '';
  @Input() selectedProduct?: ProductSummary;
  @Output() productChange = new EventEmitter<string>();
  @Output() selectedProductChange = new EventEmitter<ProductSummary | null>();

  products: ProductSummary[] = [];
  loading = true;
  loadFailed = false;
  query = '';

  private nextPage: number | null = 0;
  private request?: Subscription;

  constructor(private readonly productService: ProductService) {}

  ngOnInit(): void {
    if (this.allowAll) {
      this.loading = false;
    } else {
      this.loadPage(0, true);
    }
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  get emptyCatalog(): boolean {
    return !this.query && this.nextPage === null && !this.products.length;
  }

  get selectedLabel(): string {
    if (!this.selectedId) return this.allowAll ? 'Tất cả sản phẩm' : '';
    return this.selectedProduct?.id === this.selectedId ? this.productLabel(this.selectedProduct) : '';
  }

  reload(): void {
    this.reset('');
    this.loadPage();
  }

  search(value: string): void {
    const query = value.trim();
    if (query === this.query) {
      if (!this.request) this.loadPage();
      return;
    }
    this.reset(query);
    this.loadPage(300);
  }

  loadMore(): void {
    if (!this.loading && !this.loadFailed) this.loadPage();
  }

  retry(): void {
    if (this.loadFailed) this.loadPage();
  }

  selectProduct(productId: string): void {
    const product = this.products.find((item) => item.id === productId);
    if (this.selectedId === productId || (!product && !(this.allowAll && productId === ''))) return;
    this.selectedProduct = product;
    this.selectedId = productId;
    this.productChange.emit(productId);
    this.selectedProductChange.emit(product ?? null);
  }

  trackProduct(_: number, product: ProductSummary): string {
    return product.id;
  }

  productLabel(product: ProductSummary): string {
    return `${product.name} · ${product.code}`;
  }

  private reset(query: string): void {
    this.query = query;
    this.products = [];
    this.nextPage = 0;
  }

  private loadPage(delay = 0, showPageLoading = false): void {
    const page = this.nextPage;
    if (page === null) return;
    this.request?.unsubscribe();
    this.loading = true;
    this.loadFailed = false;
    const query = this.query;
    const start = delay ? timer(delay) : of(0);
    this.request = start.pipe(
      switchMap(() => this.productService.getProductPickerPage(page, query, showPageLoading)),
      finalize(() => (this.loading = false))
    ).subscribe({
      next: (result) => {
        const existingIds = new Set(this.products.map((product) => product.id));
        this.products = [...this.products, ...result.content.filter((product) => !existingIds.has(product.id))];
        this.nextPage = result.last ? null : page + 1;
        if (!this.allowAll && !query && !this.selectedId && this.products.length) {
          this.selectProduct(this.products[0].id);
        }
      },
      error: () => (this.loadFailed = true)
    });
  }
}
