import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ErrorInterceptor } from '../../../../core/interceptors/error.interceptor';
import { AccessControlService } from '../../../../core/services/access-control.service';
import { LoadingService } from '../../../../core/services/loading.service';
import { SharedModule } from '../../../../shared/shared.module';
import { ProductPickerComponent } from '../../../products/components/product-picker/product-picker.component';
import { ReportsPageComponent } from './reports-page.component';

describe('ReportsPageComponent product filter', () => {
  let fixture: ComponentFixture<ReportsPageComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ReportsPageComponent],
      imports: [SharedModule, ProductPickerComponent, HttpClientTestingModule, RouterTestingModule],
      providers: [
        { provide: AccessControlService, useValue: { can: () => false } },
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReportsPageComponent);
  });

  afterEach(() => http.verify());

  function preview(productId: string | null) {
    const request = http.expectOne(req => req.method === 'POST' && req.url.endsWith('/preview'));
    expect(request.request.body).toEqual(jasmine.objectContaining({ branchId: 'branch-1', productId }));
    return request;
  }

  function productPage(page: number, keyword: string | null = null) {
    return http.expectOne(req => req.url.endsWith('/products/summaries')
      && req.params.get('page') === String(page)
      && req.params.get('size') === '20'
      && req.params.get('pickerSearch') === 'true'
      && req.params.get('keyword') === keyword);
  }

  function product(id: number) {
    return { id: String(id), code: 'SP-' + id, name: 'Trà ' + id, status: 'INACTIVE' };
  }

  it('previews without a catalog request and filters from paged results without showing the global logo', fakeAsync(() => {
    const overlay: boolean[] = [];
    const subscription = TestBed.inject(LoadingService).loading$.subscribe(visible => overlay.push(visible));
    const blankReport = { data: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } };
    fixture.detectChanges();
    http.expectNone(req => req.url.endsWith('/products/summaries'));
    http.expectOne(req => req.url.endsWith('/branches/active')).flush({
      data: [{ id: 'branch-1', code: 'CN-1', name: 'Chi nhánh 1' }]
    });
    const initialPreview = preview(null);
    expect(overlay[overlay.length - 1]).toBeFalse();
    http.expectNone(req => req.url.endsWith('/products/summaries'));
    initialPreview.flush(blankReport);
    overlay.length = 0;

    tick();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#reportProduct')!;
    const popup = root.querySelector<HTMLElement>('#reportProduct-options')!.parentElement!;
    expect(input.value).toBe('Tất cả sản phẩm');

    input.click();
    productPage(0).flush({
      data: { content: Array.from({ length: 20 }, (_, index) => product(index + 1)), page: 0, last: false }
    });
    fixture.detectChanges();
    expect(popup.querySelectorAll('[role=option]').length).toBe(21);
    popup.scrollTop = popup.scrollHeight;
    popup.dispatchEvent(new Event('scroll'));
    productPage(1).flush({ data: { content: [product(21)], page: 1, last: true } });

    input.value = 'tra 2000';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    tick(300);
    productPage(0, 'tra 2000').flush({ data: { content: [product(2000)], page: 0, last: true } });
    fixture.detectChanges();
    popup.querySelector<HTMLElement>('[role=option]')!.click();
    fixture.detectChanges();
    expect(input.value).toBe('Trà 2000 · SP-2000');
    http.expectNone(req => req.url.endsWith('/preview'));

    root.querySelector<HTMLButtonElement>('button[title="Xem báo cáo"]')!.click();
    const filteredPreview = preview('2000');
    root.querySelector<HTMLButtonElement>('button[title="Đặt lại bộ lọc"]')!.click();
    expect(filteredPreview.cancelled).toBeTrue();
    preview(null).flush(blankReport);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    expect(input.value).toBe('Tất cả sản phẩm');
    expect(overlay).toEqual([]);
    subscription.unsubscribe();
  }));
});
