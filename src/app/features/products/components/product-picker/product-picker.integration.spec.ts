import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Subscription } from 'rxjs';
import { ErrorInterceptor } from '../../../../core/interceptors/error.interceptor';
import { LoadingService } from '../../../../core/services/loading.service';
import { SharedModule } from '../../../../shared/shared.module';
import { ProductToppingsPageComponent } from '../../pages/product-toppings-page/product-toppings-page.component';
import { ProductVariantsPageComponent } from '../../pages/product-variants-page/product-variants-page.component';
import { ProductPickerComponent } from './product-picker.component';

const screens = [
  { component: ProductToppingsPageComponent, inputId: 'product-topping-product-select', path: 'toppings' },
  { component: ProductVariantsPageComponent, inputId: 'variant-product-select', path: 'variants' }
];

for (const screen of screens) describe(screen.component.name + ' product picker', () => {
  let fixture: ComponentFixture<ProductToppingsPageComponent | ProductVariantsPageComponent>;
  let http: HttpTestingController;
  let input: HTMLInputElement;
  let popup: HTMLElement;
  let overlayChanges: boolean[];
  let overlaySubscription: Subscription;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [screen.component],
      imports: [SharedModule, ProductPickerComponent, HttpClientTestingModule, RouterTestingModule],
      providers: [{ provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true }]
    });
    http = TestBed.inject(HttpTestingController);
    overlayChanges = [];
    overlaySubscription = TestBed.inject(LoadingService).loading$.subscribe(visible => overlayChanges.push(visible));
    fixture = TestBed.createComponent<ProductToppingsPageComponent | ProductVariantsPageComponent>(screen.component);
  });

  afterEach(() => {
    overlaySubscription.unsubscribe();
    http.verify();
  });

  function productPage(page: number, keyword: string | null = null) {
    return http.expectOne(request => request.url.endsWith('/products/summaries')
      && request.params.get('page') === String(page)
      && request.params.get('size') === '20'
      && request.params.get('pickerSearch') === 'true'
      && request.params.get('keyword') === keyword);
  }

  function product(id: string) {
    return { id, code: 'SP-' + id, name: 'Trà ' + id, status: 'INACTIVE' };
  }

  function start() {
    fixture.detectChanges();
    if (screen.path === 'toppings') {
      http.expectOne(request => request.url.endsWith('/toppings/active')).flush({ data: [] });
    }
    expect(overlayChanges[overlayChanges.length - 1]).toBeTrue();
    productPage(0).flush({
      data: { content: Array.from({ length: 20 }, (_, index) => product(String(index + 1))), page: 0, last: false }
    });
    const firstList = http.expectOne(request => request.url.endsWith('/products/1/' + screen.path));
    tick();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    input = root.querySelector<HTMLInputElement>('#' + screen.inputId)!;
    popup = root.querySelector<HTMLElement>('#' + screen.inputId + '-options')!.parentElement!;
    expect(input.value).toBe('Trà 1 · SP-1');
    http.expectNone(request => request.url.endsWith('/products/summaries'));
    expect(overlayChanges[overlayChanges.length - 1]).toBeFalse();
    overlayChanges.length = 0;
    return firstList;
  }

  function scrollToEnd() {
    popup.scrollTop = popup.scrollHeight;
    popup.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
  }

  function type(query: string) {
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  it('loads one initial page, appends on scroll and retries the failed page', fakeAsync(() => {
    start().flush({ data: { content: [] } });
    input.click();
    fixture.detectChanges();
    expect(popup.querySelectorAll('[role=option]').length).toBe(20);

    scrollToEnd();
    scrollToEnd();
    const nextPage = productPage(1);
    expect(nextPage.request.headers.has('X-Skip-Loading')).toBeFalse();
    expect(popup.textContent).toContain('Đang tải…');
    nextPage.flush({}, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();
    expect(popup.querySelectorAll('[role=option]').length).toBe(20);

    popup.querySelector('button')!.click();
    productPage(1).flush({ data: { content: [product('21')], page: 1, last: true } });
    fixture.detectChanges();
    expect(popup.querySelectorAll('[role=option]').length).toBe(21);
    expect(popup.scrollTop).toBeGreaterThan(0);
    scrollToEnd();
    http.expectNone(request => request.url.endsWith('/products/summaries'));
    expect(overlayChanges).toEqual([]);
    flush();
  }));

  it('cancels stale searches and list requests while preserving the selection', fakeAsync(() => {
    const firstList = start();
    type('tra');
    tick(300);
    const staleSearch = productPage(0, 'tra');
    type('tra 2000');
    expect(staleSearch.cancelled).toBeTrue();
    tick(299);
    http.expectNone(request => request.url.endsWith('/products/summaries'));
    tick(1);
    productPage(0, 'tra 2000').flush({
      data: { content: [product('2000')], page: 0, last: true }
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedProductId).toBe('1');
    expect(popup.querySelectorAll('[role=option]').length).toBe(1);

    popup.querySelector<HTMLElement>('[role=option]')!.click();
    fixture.detectChanges();
    expect(input.value).toBe('Trà 2000 · SP-2000');
    expect(firstList.cancelled).toBeTrue();
    http.expectOne(request => request.url.endsWith('/products/2000/' + screen.path)).flush({ data: { content: [] } });
    http.expectNone(request => request.url.endsWith('/products/summaries'));
    expect(overlayChanges).toEqual([]);
  }));
});
