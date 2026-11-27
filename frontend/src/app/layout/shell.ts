import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ModeService } from '../core/mode.service';
import { Icon } from '../shared/icon';

interface NavItem {
  path: string;
  label: string;
  icon?: string;
  glyph?: string;
}

/*
 * Barra de navegação com 5 itens, com o Início ao centro como no protótipo.
 * Um dos 5 é sempre o IPA (decisão da reunião 4).
 */
const LEARNER_NAV: NavItem[] = [
  { path: '/aulas', label: 'Percurso', icon: 'book' },
  { path: '/ipa', label: 'IPA', glyph: 'ə' },
  { path: '/inicio', label: 'Início', icon: 'home' },
  { path: '/progresso', label: 'Progresso', icon: 'chart' },
  { path: '/perfil', label: 'Perfil', icon: 'user' },
];

const TUTOR_NAV: NavItem[] = [
  { path: '/tutor/catalogo', label: 'Catálogo', icon: 'list' },
  { path: '/ipa', label: 'IPA', glyph: 'ə' },
  { path: '/tutor', label: 'Painel', icon: 'home' },
  { path: '/tutor/exercicios', label: 'Exercícios', icon: 'edit' },
  { path: '/perfil', label: 'Perfil', icon: 'user' },
];

/** Administrador: experimenta qualquer exercício e mantém o catálogo. */
const ADMIN_NAV: NavItem[] = [
  { path: '/admin/praticar', label: 'Praticar', icon: 'mic' },
  { path: '/ipa', label: 'IPA', glyph: 'ə' },
  { path: '/admin/catalogo', label: 'Catálogo', icon: 'list' },
  { path: '/perfil', label: 'Perfil', icon: 'user' },
];

@Component({
  selector: 'mms-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <main><router-outlet /></main>
    <nav aria-label="Navegação principal">
      <div class="brand"><img class="logo" src="icons/logo.png?v=2" alt="" width="40" height="40" /> MakeMeSpeak</div>
      <div class="inner">
        @for (item of nav(); track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">
            <span class="dot">
              @if (item.icon) {
                <mms-icon [name]="item.icon" [size]="20" />
              } @else {
                <span class="glyph ipa">{{ item.glyph }}</span>
              }
            </span>
            <span class="label">{{ item.label }}</span>
          </a>
        }
      </div>
    </nav>
  `,
  styles: `
    /* A barra fica sempre no fundo; só o conteúdo (main) faz scroll */
    :host { display: flex !important; flex-direction: column; overflow: hidden !important; }
    main {
      flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch;
      overscroll-behavior: contain;
    }
    main > ::ng-deep * > .screen { padding-bottom: 24px; }
    nav {
      flex-shrink: 0;
      background: var(--surface); border-top: 1px solid var(--border);
      padding-bottom: var(--safe-bottom);
    }
    .inner {
      max-width: var(--content-max); margin: 0 auto; height: calc(var(--nav-h) + 8px);
      display: flex; justify-content: space-around; align-items: center;
    }
    /* Ícone + nome: mais fácil para crianças e para quem ainda não conhece a app */
    a {
      flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px;
      color: var(--text-muted); text-decoration: none; font-size: 0.68rem; font-weight: 500;
    }
    .dot {
      width: 48px; height: 32px; border-radius: 16px;
      display: flex; align-items: center; justify-content: center;
    }
    a.active { color: var(--text); font-weight: 600; }
    a.active .dot { background: var(--primary); color: var(--on-primary); }
    .glyph { font-size: 1.35rem; font-weight: 700; line-height: 1; }
    .brand { display: none; }

    /* Páginas dentro da app (com navegação) podem usar mais largura no computador */
    main > ::ng-deep * > .screen { max-width: var(--content-wide); }

    /* Computador: a barra passa para a esquerda (exceto na pré-visualização de telemóvel do VS Code), na vertical, com o nome da app */
    @media (min-width: 1024px) {
      :host-context(html:not(.phone-preview)) { flex-direction: row; }
      :host-context(html:not(.phone-preview)) nav {
        order: -1; width: 232px; border-top: none; border-right: 1px solid var(--border);
        padding: 28px 16px; display: flex; flex-direction: column; gap: 28px;
      }
      :host-context(html:not(.phone-preview)) .brand {
        display: flex; align-items: center; gap: 10px; padding: 0 8px;
        font-weight: 700; font-size: 1.15rem; color: var(--text);
      }
      :host-context(html:not(.phone-preview)) .logo { width: 40px; height: 40px; display: block; }
      :host-context(html:not(.phone-preview)) .inner { flex-direction: column; align-items: stretch; justify-content: flex-start; height: auto; gap: 6px; margin: 0; }
      :host-context(html:not(.phone-preview)) a {
        flex: none; flex-direction: row; gap: 12px; padding: 6px 8px; border-radius: 14px;
        font-size: 0.95rem;
      }
      :host-context(html:not(.phone-preview)) a:hover { background: color-mix(in srgb, var(--text) 6%, transparent); color: var(--text); }
      :host-context(html:not(.phone-preview)) .dot { width: 44px; height: 36px; border-radius: 12px; }
      :host-context(html:not(.phone-preview)) a.active { background: color-mix(in srgb, var(--primary) 14%, transparent); }
    }
  `,
})
export class Shell {
  private readonly modeService = inject(ModeService);
  protected readonly nav = computed(() => {
    const mode = this.modeService.mode();
    return mode === 'admin' ? ADMIN_NAV : mode === 'tutor' ? TUTOR_NAV : LEARNER_NAV;
  });
}
