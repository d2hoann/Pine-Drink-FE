import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminActionComponent } from './admin-action.component';
import { AdminAction } from './admin-action';

@Component({
  standalone: true,
  imports: [AdminActionComponent],
  template: `
    <form (submit)="submits = submits + 1; $event.preventDefault()">
      <button id="refresh" appAdminAction="refresh" (click)="clicks = clicks + 1">Làm mới</button>
      <button id="save" appAdminAction="save" type="submit" [disabled]="busy">Lưu chi nhánh</button>
    </form>
    <div (click)="rowClicks = rowClicks + 1" (keydown.enter)="rowKeys = rowKeys + 1">
      <button id="edit" appAdminAction="edit" [rowAction]="true" [iconOnly]="true"
        title="Sửa chi nhánh" aria-label="Sửa chi nhánh Nguyễn Trãi" class="caller-class"
        (click)="clicks = clicks + 1"></button>
    </div>
    <button id="lock" [appAdminAction]="action" [iconOnly]="true"
      [aria-label]="action === 'unlock' ? 'Mở khóa khách hàng' : 'Khóa khách hàng'"></button>
  `
})
class ActionHost {
  busy = false;
  action: AdminAction = 'lock';
  clicks = 0;
  submits = 0;
  rowClicks = 0;
  rowKeys = 0;
}

describe('AdminActionComponent', () => {
  let fixture: ComponentFixture<ActionHost>;
  const button = (id: string): HTMLButtonElement => fixture.nativeElement.querySelector('#' + id);

  beforeEach(() => {
    fixture = TestBed.createComponent(ActionHost);
    fixture.detectChanges();
  });

  it('uses a non-submitting button by default and keeps native submit and disabled behavior', () => {
    button('refresh').click();
    expect(fixture.componentInstance.clicks).toBe(1);
    expect(fixture.componentInstance.submits).toBe(0);
    button('save').click();
    expect(fixture.componentInstance.submits).toBe(1);
    fixture.componentInstance.busy = true;
    fixture.detectChanges();
    button('save').click();
    expect(fixture.componentInstance.submits).toBe(1);
    expect(button('save').textContent).toContain('Lưu chi nhánh');
  });

  it('preserves custom classes, title, accessible labels and row handlers', () => {
    const edit = button('edit');
    expect(edit.classList.contains('caller-class')).toBeTrue();
    expect(edit.classList.contains('ui-btn--icon')).toBeTrue();
    expect(edit.title).toBe('Sửa chi nhánh');
    expect(edit.getAttribute('aria-label')).toBe('Sửa chi nhánh Nguyễn Trãi');
    edit.click();
    edit.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(fixture.componentInstance.clicks).toBe(1);
    expect(fixture.componentInstance.rowClicks).toBe(0);
    expect(fixture.componentInstance.rowKeys).toBe(0);
  });

  it('updates icon, color and accessible label when the action changes', () => {
    expect(button('lock').textContent).toContain('lock');
    expect(button('lock').classList.contains('ui-btn--warning')).toBeTrue();
    fixture.componentInstance.action = 'unlock';
    fixture.detectChanges();
    expect(button('lock').textContent).toContain('lock_open');
    expect(button('lock').classList.contains('ui-btn--warning')).toBeFalse();
    expect(button('lock').classList.contains('ui-btn--default')).toBeTrue();
    expect(button('lock').getAttribute('aria-label')).toBe('Mở khóa khách hàng');
  });
});
