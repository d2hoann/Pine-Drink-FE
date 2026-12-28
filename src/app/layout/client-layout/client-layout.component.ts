import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';

import { NavigationEnd, Router } from '@angular/router';
import { filter, fromEvent, Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { AccessControlService } from '../../core/services/access-control.service';
import { CartService } from '../../features/client/services/cart.service';
import { formatPrice } from '../../shared/utils/format-money';
import { SESSION_KEYS } from '../../core/constants/app.constants';

@Component({
  selector: 'app-client-layout',
  templateUrl: './client-layout.component.html',
  styleUrls: ['./client-layout.component.scss']
})
export class ClientLayoutComponent implements OnInit, AfterViewInit, OnDestroy {

  cartCount = 0;
  cartTotal = 0;
  isMobileNavOpen = false;
  navigationRevealed = true;
  expandedHeaderHeight: number | null = null;
  headerQuery = '';
  @ViewChild('clientHeader', { static: true }) private clientHeader!: ElementRef<HTMLElement>;
  private headerObserver?: ResizeObserver;
  private scrollAnchor = window.scrollY;
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly accessControl: AccessControlService,
    private readonly cartService: CartService,
    private readonly zone: NgZone
  ) {}

  ngOnInit(): void {
    this.syncHeaderQuery();
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.syncHeaderQuery();
      this.closeMobileNav();
      this.scrollAnchor = window.scrollY;
      this.navigationRevealed = this.scrollAnchor <= 8;
    });
    this.zone.runOutsideAngular(() => {
      fromEvent(window, 'scroll', { passive: true }).pipe(takeUntil(this.destroy$)).subscribe(() => {
        const currentY = Math.max(0, window.scrollY);
        if (currentY > 8 && Math.abs(currentY - this.scrollAnchor) < 8) return;
        const reveal = currentY <= 8 || currentY < this.scrollAnchor;
        this.scrollAnchor = currentY;
        if (reveal === this.navigationRevealed && (reveal || !this.isMobileNavOpen)) return;
        this.zone.run(() => {
          this.navigationRevealed = reveal;
          if (!reveal) this.closeMobileNav();
        });
      });
    });

    this.cartService.cartCount$
      .pipe(takeUntil(this.destroy$))
      .subscribe(count => this.cartCount = count);

    this.cartService.cartTotal$
      .pipe(takeUntil(this.destroy$))
      .subscribe(total => this.cartTotal = total);

    const branchId = sessionStorage.getItem(SESSION_KEYS.branchId) || '';
    if (branchId && this.isLoggedIn) {
      this.cartService.getActiveCart(branchId).subscribe({ error: () => this.cartService.clearCart() });
    }
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.headerObserver = new ResizeObserver(() => {
        // Reserve the expanded height even while scrolling hides the navigation.
        // This prevents the page from jumping and accommodates wrapped mobile links.
        if (!this.navigationRevealed && !this.isMobileNavOpen) return;
        const height = this.clientHeader.nativeElement.getBoundingClientRect().height;
        if (height !== this.expandedHeaderHeight) {
          this.zone.run(() => this.expandedHeaderHeight = height);
        }
      });
      this.headerObserver.observe(this.clientHeader.nativeElement);
    });
  }

  ngOnDestroy(): void {
    this.headerObserver?.disconnect();
    this.destroy$.next();
    this.destroy$.complete();
  }

  get isLoggedIn(): boolean {
    return this.authService.isAuthenticated();
  }

  get isAdmin(): boolean {
    return this.accessControl.isAdminConsoleUser();
  }

  get isChatPage(): boolean {
    return this.router.url.startsWith('/chat');
  }

  get chatQueryParams(): { branchId?: string } {
    const branchId = sessionStorage.getItem(SESSION_KEYS.branchId) || undefined;
    return branchId ? { branchId } : {};
  }

  get userDisplayName(): string {
    const user = this.authService.getCurrentUser();
    return user?.fullName || user?.username || user?.email || 'Tài khoản';
  }

  toggleMobileNav(): void {
    this.isMobileNavOpen = !(this.isMobileNavOpen || this.navigationRevealed);
    this.navigationRevealed = false;
  }

  closeMobileNav(): void {
    this.isMobileNavOpen = false;
  }

  get searchContext(): { path: string; placeholder: string } {
    const path = this.router.url.split('?')[0];
    if (path.startsWith('/promotions')) return { path: '/promotions', placeholder: 'Tìm mã hoặc tên ưu đãi…' };
    if (path.startsWith('/stores')) return { path: '/stores', placeholder: 'Tìm cửa hàng hoặc địa chỉ…' };
    if (path.startsWith('/track-order') || path.startsWith('/profile')) return { path: '/track-order', placeholder: 'Nhập mã đơn hàng…' };
    return { path: '/menu', placeholder: 'Tìm đồ uống yêu thích…' };
  }

  updateHeaderQuery(event: Event): void {
    this.headerQuery = (event.target as HTMLInputElement).value;
  }

  searchPage(event: Event): void {
    event.preventDefault();
    this.closeMobileNav();
    this.navigationRevealed = false;
    this.router.navigate([this.searchContext.path], { queryParams: { q: this.headerQuery.trim() || null } });
  }

  private syncHeaderQuery(): void {
    this.headerQuery = this.router.parseUrl(this.router.url).queryParams['q'] || '';
  }

  readonly formatPrice = formatPrice;

  goToCart(): void {
    this.closeMobileNav();
    this.router.navigate(['/cart']);
  }

  logout(): void {
    this.closeMobileNav();
    this.cartService.clearCart();
    this.authService.logout();
    this.router.navigate(['/auth/login']);
  }
}

