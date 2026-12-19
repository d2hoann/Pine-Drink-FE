import { registerLocaleData } from '@angular/common';
import localeVi from '@angular/common/locales/vi';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastService } from '../../../../core/services/toast.service';
import { SharedModule } from '../../../../shared/shared.module';
import { ProductFormComponent } from '../../components/product-form/product-form.component';
import { VndPriceInputDirective } from '../../components/product-form/vnd-price-input.directive';
import { ProductDetailComponent } from './product-detail.component';

registerLocaleData(localeVi, 'vi-VN');

describe('Product editor VND price', () => {
  let fixture: ComponentFixture<ProductDetailComponent>;
  let http: HttpTestingController;
  let input: HTMLInputElement;
  const route = { snapshot: { paramMap: convertToParamMap({}) } };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SharedModule, HttpClientTestingModule, RouterTestingModule, VndPriceInputDirective],
      declarations: [ProductDetailComponent, ProductFormComponent],
      providers: [
        { provide: LOCALE_ID, useValue: 'vi-VN' },
        { provide: ActivatedRoute, useValue: route },
        { provide: ToastService, useValue: { success: () => {}, error: () => {} } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    spyOn(TestBed.inject(Router), 'navigate').and.returnValue(Promise.resolve(true));
  });

  afterEach(() => http.verify());

  function start(id?: string): void {
    route.snapshot.paramMap = convertToParamMap(id ? { id } : {});
    fixture = TestBed.createComponent(ProductDetailComponent);
    fixture.detectChanges();
    http.expectOne(req => req.url.endsWith('/categories/active')).flush({ data: [{ id: 'coffee', name: 'Coffee' }] });
    if (id) {
      http.expectOne(req => req.url.endsWith('/products/' + id)).flush({ data: {
        id, name: 'Cappuccino Đá', basePrice: 55000, categoryId: 'coffee', status: 'ACTIVE'
      } });
    } else {
      fixture.componentInstance.form.patchValue({ name: 'Cappuccino Đá', categoryId: 'coffee' });
    }
    fixture.detectChanges();
    input = fixture.nativeElement.querySelector('#product-price-input');
  }

  function enter(value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function submit() {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    return http.expectOne(req => /\/products(?:\/sample)?$/.test(req.url));
  }

  it('keeps 55.000 as 55000 in the preview and create request', () => {
    start();
    enter('55.000');
    expect(fixture.componentInstance.form.controls.price.value).toBe(55000);
    expect(fixture.nativeElement.querySelector('.preview-meta strong').textContent).toContain('55.000');
    const request = submit();
    expect(request.request.method).toBe('POST');
    expect(request.request.body.basePrice).toBe(55000);
    request.flush({ data: { id: 'new', basePrice: 55000 } });
  });

  it('formats an existing price without changing the amount sent on update', () => {
    start('sample');
    expect(input.value).toBe('55.000');
    enter('65000');
    expect(input.value).toBe('65.000');
    const request = submit();
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.basePrice).toBe(65000);
    request.flush({ data: { id: 'sample', basePrice: 65000 } });
  });

  it('keeps the full price in the multipart request when uploading an image', async () => {
    start();
    enter('1.250.000');
    fixture.componentInstance.onImageSelected(new File(['image'], 'coffee.png', { type: 'image/png' }));
    const request = submit();
    const body: FormData = request.request.body;
    expect(body.get('file')).toBeTruthy();
    expect(JSON.parse(await (body.get('request') as Blob).text()).basePrice).toBe(1250000);
    request.flush({ data: { id: 'new', basePrice: 1250000 } });
  });

  it('prevents saving empty, zero and negative prices', () => {
    start();
    for (const value of ['', '0', '-55.000']) {
      enter(value);
      input.dispatchEvent(new Event('blur'));
      fixture.componentInstance.submit();
      expect(fixture.componentInstance.form.controls.price.invalid).toBeTrue();
      expect(fixture.componentInstance.form.controls.price.touched).toBeTrue();
    }
    http.expectNone(req => req.method === 'POST');
  });
});
