import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

import { ProductSummary } from '../../../products/models/product.model';
import { ProductService } from '../../../products/services/product.service';
import { Branch } from '../../../branches/models/branch.model';
import { BranchHours } from '../../../branches/models/branch-hours.model';
import { BranchService } from '../../../branches/services/branch.service';
import { VoucherResponse } from '../../../vouchers/models/voucher.model';
import { VoucherService } from '../../../vouchers/services/voucher.service';
import { OrderMode, toOrderMode } from '../../../../shared/utils/order-mode';
import { APP_LOCALE, SESSION_KEYS } from '../../../../core/constants/app.constants';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss']
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  featuredProducts: ProductSummary[] = [];
  featuredIndex = 0;
  previousFeaturedIndex: number | null = null;
  slideDirection = 0;
  vouchers: VoucherResponse[] = [];
  nearbyBranches: Branch[] = [];
  selectedBranch: Branch | null = null;
  loadingProducts = false;
  loadingBranches = false;
  productError = false;
  branchError = false;
  branchHoursByBranchId: Record<string, BranchHours[]> = {};
  orderMode: OrderMode = 'PICKUP';
  readonly failedProductImages = new Set<string>();
  private readonly requests = new Subscription();
  private revealObserver?: IntersectionObserver;
  private removeScrollListener?: () => void;
  private scrollFrame = 0;
  private swipeStart?: { x: number; y: number };

  constructor(
    private readonly router: Router,
    private readonly productService: ProductService,
    private readonly branchService: BranchService,
    private readonly voucherService: VoucherService,
    private readonly translate: TranslateService,
    private readonly host: ElementRef<HTMLElement>,
    private readonly zone: NgZone
  ) { }

  ngOnInit(): void {
    this.loadProducts();
    this.loadBranches();
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const root = this.host.nativeElement;
      if ('IntersectionObserver' in window) {
        this.revealObserver = new IntersectionObserver(entries => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.setAttribute('data-visible', '');
            this.revealObserver?.unobserve(entry.target);
          }
        }, { threshold: 0.12 });
        root.querySelectorAll('[data-reveal]').forEach(element => this.revealObserver?.observe(element));
        root.setAttribute('data-scroll-effects', '');
      }

      const hero = root.querySelector<HTMLElement>('.pine-hero')!;
      let progress = 0;
      let target = 0;
      let lastFrame = 0;
      const render = (time: number) => {
        const elapsed = lastFrame ? time - lastFrame : 16;
        lastFrame = time;
        progress += (target - progress) * (1 - Math.exp(-elapsed / 95));
        const moving = Math.abs(target - progress) > 0.001;
        if (!moving) progress = target;
        hero.style.setProperty('--hero-progress', progress.toFixed(4));
        this.scrollFrame = moving ? window.requestAnimationFrame(render) : 0;
        if (!moving) lastFrame = 0;
      };
      const update = () => {
        const { top, height } = hero.getBoundingClientRect();
        target = reducedMotion.matches ? 0 : Math.min(1, Math.max(0, -top / height));
        if (!this.scrollFrame && target !== progress) this.scrollFrame = window.requestAnimationFrame(render);
      };
      window.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      reducedMotion.addEventListener('change', update);
      this.removeScrollListener = () => {
        window.removeEventListener('scroll', update);
        window.removeEventListener('resize', update);
        reducedMotion.removeEventListener('change', update);
      };
      update();
    });
  }

  ngOnDestroy(): void {
    this.requests.unsubscribe();
    this.revealObserver?.disconnect();
    this.removeScrollListener?.();
    window.cancelAnimationFrame(this.scrollFrame);
  }

  loadProducts(): void {
    this.loadingProducts = true;
    this.productError = false;
    this.slideDirection = 0;
    this.previousFeaturedIndex = null;
    this.failedProductImages.clear();
    this.requests.add(this.productService.getProductSummaries(0, 24, undefined, undefined, 'ACTIVE', false).subscribe({
      next: page => {
        this.featuredProducts = (page.content || [])
          .filter(product => product.status === 'ACTIVE')
          .sort((a, b) => this.highlightPriority(b) - this.highlightPriority(a))
          .slice(0, 4);
        this.featuredIndex = 0;
        this.loadingProducts = false;
      },
      error: () => {
        this.featuredProducts = [];
        this.productError = true;
        this.loadingProducts = false;
      }
    }));
  }

  moveSlide(direction: number): void {
    const count = this.featuredProducts.length;
    if (count < 2) return;
    this.changeSlide((this.featuredIndex + direction + count) % count, direction);
  }

  selectSlide(index: number): void {
    if (index === this.featuredIndex) return;
    this.changeSlide(index, index > this.featuredIndex ? 1 : -1);
  }

  private changeSlide(index: number, direction: number): void {
    this.previousFeaturedIndex = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : this.featuredIndex;
    this.slideDirection = direction;
    this.featuredIndex = index;
  }

  finishSlide(event: AnimationEvent, index: number): void {
    if (event.target === event.currentTarget && this.previousFeaturedIndex === index) this.previousFeaturedIndex = null;
  }

  moveSlideWithKey(event: Event, direction: number): void {
    if (this.featuredProducts.length < 2) return;
    event.preventDefault();
    this.moveSlide(direction);
  }

  startSwipe(event: TouchEvent): void {
    const touch = event.touches[0];
    this.swipeStart = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : undefined;
  }

  endSwipe(event: TouchEvent): void {
    const start = this.swipeStart;
    this.swipeStart = undefined;
    const end = event.changedTouches[0];
    if (!start || !end) return;
    const distance = end.clientX - start.x;
    if (Math.abs(distance) > 45 && Math.abs(distance) > Math.abs(end.clientY - start.y) * 1.35) {
      this.moveSlide(distance < 0 ? 1 : -1);
    }
  }

  tiltCard(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const stage = event.currentTarget as HTMLElement;
    const bounds = stage.getBoundingClientRect();
    stage.style.setProperty('--tilt-x', ((0.5 - (event.clientY - bounds.top) / bounds.height) * 9) + 'deg');
    stage.style.setProperty('--tilt-y', (((event.clientX - bounds.left) / bounds.width - 0.5) * 9) + 'deg');
  }

  resetTilt(event: PointerEvent): void {
    const stage = event.currentTarget as HTMLElement;
    stage.style.removeProperty('--tilt-x');
    stage.style.removeProperty('--tilt-y');
  }

  trackProduct(_: number, product: ProductSummary): string {
    return product.id;
  }

  formatPrice(price: number): string {
    return new Intl.NumberFormat(this.translate.currentLang === 'en' ? 'en' : APP_LOCALE, {
      style: 'currency', currency: 'VND'
    }).format(price);
  }

  navigateToMenu(): void {
    this.persistOrderContext();
    this.router.navigate(['/menu'], {
      queryParams: this.selectedBranch ? { branchId: this.selectedBranch.id, mode: this.orderMode } : { mode: this.orderMode }
    });
  }

  navigateToStores(): void {
    this.router.navigate(['/stores']);
  }

  exploreFeatured(): void {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    this.host.nativeElement.querySelector('#products')?.scrollIntoView({ behavior });
  }

  orderAtBranch(branch: Branch): void {
    this.selectedBranch = branch;
    this.ensureSupportedOrderMode();
    this.navigateToMenu();
  }

  selectOrderMode(mode: OrderMode): void {
    if (!this.canUseOrderMode(mode)) { return; }
    this.orderMode = mode;
    this.persistOrderContext();
  }

  canUseOrderMode(mode: OrderMode, branch: Branch | null = this.selectedBranch): boolean {
    if (!branch) { return false; }
    return mode === 'PICKUP' ? branch.supportsPickup !== false : branch.supportsDelivery === true;
  }

  applyVoucher(voucherCode: string): void {
    void navigator.clipboard?.writeText(voucherCode).catch(() => undefined);
    this.router.navigate(['/promotions']);
  }

  private loadVouchers(): void {
    const branchId = this.selectedBranch?.id || sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    if (!branchId) {
      this.vouchers = [];
      return;
    }

    this.requests.add(this.voucherService.getAvailableForCustomer({ branchId, page: 0, size: 3, sort: 'createdAt,desc' }, false).subscribe({
      next: res => this.vouchers = res?.data?.content || [],
      error: () => this.vouchers = []
    }));
  }

  openProduct(product: ProductSummary): void {
    this.persistOrderContext();
    const branchId = this.selectedBranch?.id || sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    this.router.navigate(['/product', product.id], {
      queryParams: branchId ? { branchId, mode: this.orderMode } : { mode: this.orderMode }
    });
  }

  private highlightPriority(product: ProductSummary): number {
    return (this.isFlagEnabled(product.bestSeller) ? 2 : 0) + (this.isFlagEnabled(product.featured) ? 1 : 0);
  }

  private isFlagEnabled(value: unknown): boolean {
    return value === true || value === 1 || value === 'true' || value === '1';
  }

  loadBranches(): void {
    this.loadingBranches = true;
    this.branchError = false;
    this.requests.add(this.branchService.getActiveBranches(0, 4, false).subscribe({
      next: page => {
        this.loadingBranches = false;
        this.nearbyBranches = page.content || [];
        const storedBranchId = sessionStorage.getItem(SESSION_KEYS.branchId) || '';
        const storedBranch = this.nearbyBranches.find(branch => branch.id === storedBranchId);
        this.selectedBranch = storedBranch || this.nearbyBranches[0] || null;
        this.orderMode = toOrderMode(sessionStorage.getItem(SESSION_KEYS.orderMode));
        this.ensureSupportedOrderMode();
        this.persistOrderContext();
        this.loadVouchers();
        this.loadBranchHours(this.nearbyBranches);
      },
      error: () => {
        this.nearbyBranches = [];
        this.selectedBranch = null;
        this.loadingBranches = false;
        this.branchError = true;
      }
    }));
  }

  getBranchHours(branch: Branch): string {
    const hours = this.branchHoursByBranchId[branch.id] || [];
    if (hours.length === 0) {
      return this.translate.instant('home.stores.hoursUnknown');
    }

    const openDays = hours.filter(item => !item.closed);
    if (openDays.length === 0) {
      return this.translate.instant('home.stores.closedWeek');
    }

    const first = openDays[0];
    const sameTime = openDays.every(item => item.openTime === first.openTime && item.closeTime === first.closeTime);
    const days = this.compactDayRange(openDays.map(item => item.dayOfWeek));
    return sameTime
      ? `${days} · ${this.normalizeTime(first.openTime)} - ${this.normalizeTime(first.closeTime)}`
      : openDays.map(item => `${this.dayLabel(item.dayOfWeek)} ${this.normalizeTime(item.openTime)}-${this.normalizeTime(item.closeTime)}`).join(' · ');
  }

  private loadBranchHours(branches: Branch[]): void {
    this.branchHoursByBranchId = {};
    branches.forEach(branch => {
      this.requests.add(this.branchService.getBranchHours(branch.id, false).subscribe({
        next: hours => {
          this.branchHoursByBranchId = {
            ...this.branchHoursByBranchId,
            [branch.id]: hours.sort((a, b) => a.dayOfWeek - b.dayOfWeek)
          };
        },
        error: () => undefined
      }));
    });
  }

  private dayLabel(dayOfWeek: number): string {
    return this.translate.instant('home.stores.days')[dayOfWeek - 1] || String(dayOfWeek);
  }

  private compactDayRange(days: number[]): string {
    const sortedDays = [...days].sort((a, b) => a - b);
    if (sortedDays.length === 7) { return this.translate.instant('home.stores.everyDay'); }
    if (sortedDays.join(',') === '1,2,3,4,5,6') { return `${this.dayLabel(1)} - ${this.dayLabel(6)}`; }
    if (sortedDays.join(',') === '6,7') { return this.translate.instant('home.stores.weekend'); }
    return sortedDays.map(day => this.dayLabel(day)).join(', ');
  }

  private normalizeTime(value: string): string {
    return value?.slice(0, 5) || '--:--';
  }

  private ensureSupportedOrderMode(): void {
    if (this.canUseOrderMode(this.orderMode)) { return; }
    if (this.canUseOrderMode('PICKUP')) {
      this.orderMode = 'PICKUP';
      return;
    }
    if (this.canUseOrderMode('DELIVERY')) {
      this.orderMode = 'DELIVERY';
    }
  }

  private persistOrderContext(): void {
    if (this.selectedBranch) {
      sessionStorage.setItem(SESSION_KEYS.branchId, this.selectedBranch.id);
      sessionStorage.setItem(SESSION_KEYS.branchName, this.selectedBranch.name);
    }
    sessionStorage.setItem(SESSION_KEYS.orderMode, this.orderMode);
  }
}
