import { AfterViewInit, Directive, ElementRef, OnDestroy } from '@angular/core';

@Directive({ selector: 'dialog[appAdminDialog]' })
export class AdminDialogDirective implements AfterViewInit, OnDestroy {
  constructor(private readonly element: ElementRef<HTMLDialogElement>) {}

  ngAfterViewInit(): void {
    this.element.nativeElement.showModal();
  }

  ngOnDestroy(): void {
    this.element.nativeElement.close();
  }
}
