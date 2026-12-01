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
      label="Sản phẩm" placeholder="Chọn sản phẩm" [remoteSearch]="true" [selectedLabel]="selectedLabel"
      [optionsLoading]="loading" [optionsLoadFailed]="loadFailed"
      (queryChange)="search($event)" (endReached)="loadMore()" (retryOptions)="retry()">
      <ng-template comboOption *ngFor="let product of products; trackBy: trackProduct"
        [value]="product.id" [label]="productLabel(product)"></ng-template>
    </app-combobox>
  `,
  styles: [`:host { display: block; min-width: 0; } app-combobox { width: 100%; }`]
})
export class ProductPickerComponent implements OnInit, OnDestroy {
  @Input() inputId = 'product-picker';
  @Output() productChange = new EventEmitter<string>();

  products: ProductSummary[] = [];
  selectedId = '';
  selectedLabel = '';
  loading = true;
  loadFailed = false;

  private query = '';
  private nextPage: number | null = 0;
  private request?: Subscription;

  constructor(private readonly productService: ProductService) {}

  ngOnInit(): void {
    this.loadPage(0, true);
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  get emptyCatalog(): boolean {
    return !this.query && this.nextPage === null && !this.products.length;
  }

  reload(): void {
    this.reset('');
    this.loadPage();
  }

  search(value: string): void {
    const query = value.trim();
    if (query === this.query) return;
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
    if (!product || this.selectedId === productId) return;
    this.selectedId = productId;
    this.selectedLabel = this.productLabel(product);
    this.productChange.emit(productId);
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
        if (!query && !this.selectedId && this.products.length) {
          this.selectProduct(this.products[0].id);
        }
      },
      error: () => (this.loadFailed = true)
    });
  }
}
