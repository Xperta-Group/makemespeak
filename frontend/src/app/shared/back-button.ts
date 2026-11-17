import { Component, inject, input } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { Icon } from './icon';

/** Botão redondo de voltar, no canto superior direito (como no protótipo). */
@Component({
  selector: 'mms-back',
  imports: [Icon],
  template: `
    <div class="bar">
      <button type="button" (click)="back()" aria-label="Voltar">
        <mms-icon name="chevron-left" [size]="16" [stroke]="2.5" />
      </button>
    </div>
  `,
  styles: `
    .bar { display: flex; justify-content: flex-end; min-height: 32px; }
    button {
      width: 28px; height: 28px; border-radius: 50%; border: none; cursor: pointer;
      background: var(--surface-2); color: var(--text-muted);
      display: flex; align-items: center; justify-content: center;
    }
  `,
})
export class BackButton {
  /** Para onde ir se não houver histórico (ex.: link aberto diretamente). */
  readonly fallback = input('/inicio');
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  back(): void {
    if (window.history.length > 1) this.location.back();
    else this.router.navigateByUrl(this.fallback());
  }
}
