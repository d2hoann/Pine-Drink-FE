import { CommonModule } from '@angular/common';
import { Component, HostBinding, HostListener, Input } from '@angular/core';
import { AdminAction, getAdminAction } from './admin-action';

@Component({
  selector: 'button[appAdminAction]',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span *ngIf="action.icon" class="material-symbols-outlined" aria-hidden="true">{{ action.icon }}</span>
    <ng-content></ng-content>
  `
})
export class AdminActionComponent {
  action = getAdminAction('save');

  @Input() set appAdminAction(value: AdminAction) { this.action = getAdminAction(value); }
  @Input() iconOnly = false;
  @Input() rowAction = false;
  @Input() type: 'button' | 'submit' | 'reset' = 'button';
  @Input() title = '';
  @Input('aria-label') ariaLabel = '';

  @HostBinding('class') get classes(): string {
    return 'ui-btn ui-btn--' + this.action.variant + (this.iconOnly ? ' ui-btn--icon' : '');
  }
  @HostBinding('attr.type') get buttonType(): string { return this.type; }
  @HostBinding('attr.title') get buttonTitle(): string { return this.title || this.action.label; }
  @HostBinding('attr.aria-label') get buttonLabel(): string { return this.ariaLabel || this.title || this.action.label; }

  @HostListener('click', ['$event'])
  @HostListener('keydown.enter', ['$event'])
  @HostListener('keydown.space', ['$event'])
  stopRowActivation(event: Event): void {
    if (this.rowAction) event.stopPropagation();
  }
}
