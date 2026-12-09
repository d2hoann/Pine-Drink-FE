import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  template: `
    <span class="ui-badge" [attr.data-status]="code">
      {{ labels?.[code] || (code | businessLabel:'status':(code | businessLabel:'order')) }}
    </span>
  `
})
export class AdminStatusBadgeComponent {
  @Input() status = '';
  @Input() labels?: Record<string, string>;

  get code(): string {
    return this.status.toUpperCase();
  }
}
