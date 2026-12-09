import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-card',
  template: `
    <section class="ui-card">
      <ng-content select="app-page-header"></ng-content>
      <header class="ui-card__head" *ngIf="title">
        <h2 class="ui-card__title">{{ title }}</h2>
        <div class="ui-card__actions"><ng-content select="[actions]"></ng-content></div>
      </header>
      <ng-content select="[toolbar]"></ng-content>
      <div class="ui-card__body" [class.ui-card__body--flush]="flush">
        <ng-content></ng-content>
      </div>
    </section>
  `
})
export class AdminCardComponent {
  @Input() title?: string;
  @Input() flush = false;
}
