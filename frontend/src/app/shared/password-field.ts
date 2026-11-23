import { AfterContentInit, Component, ElementRef, inject, signal } from '@angular/core';
import { Icon } from './icon';

/**
 * Envolve um campo de palavra-passe e põe um "olho" à direita para mostrar/esconder o que se escreve.
 * Uso:  <mms-password><input class="field" type="password" ... /></mms-password>
 */
@Component({
  selector: 'mms-password',
  imports: [Icon],
  template: `
    <ng-content />
    <button type="button" class="eye" (click)="toggle()" tabindex="0"
            [attr.aria-label]="visible() ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'"
            [attr.aria-pressed]="visible()">
      <mms-icon [name]="visible() ? 'eye-off' : 'eye'" [size]="20" />
    </button>
  `,
  styles: `
    :host { display: block; position: relative; }
    /* espaço para o olho, para o texto não ficar por baixo dele */
    :host ::ng-deep input { padding-right: 52px; }
    /* o Edge tem o seu próprio olho: escondemos para não aparecerem dois */
    :host ::ng-deep input::-ms-reveal, :host ::ng-deep input::-ms-clear { display: none; }
    .eye {
      position: absolute; right: 6px; top: 6px; width: 40px; height: 40px;
      display: flex; align-items: center; justify-content: center;
      background: none; border: none; border-radius: 10px; cursor: pointer; color: var(--text-muted);
    }
    .eye:hover { color: var(--text); }
    .eye:focus-visible { outline: 2px solid var(--u1); }
  `,
})
export class PasswordField implements AfterContentInit {
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly visible = signal(false);
  private input: HTMLInputElement | null = null;

  ngAfterContentInit(): void {
    this.input = this.host.nativeElement.querySelector('input');
  }

  protected toggle(): void {
    if (!this.input) return;
    this.visible.set(!this.visible());
    this.input.type = this.visible() ? 'text' : 'password';
  }
}
