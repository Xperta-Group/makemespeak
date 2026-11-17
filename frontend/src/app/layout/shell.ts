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
  { path: '/tutor/alunos', label: 'Alunos', icon: 'users' },
  { path: '/ipa', label: 'IPA', glyph: 'ə' },
  { path: '/tutor', label: 'Painel', icon: 'home' },
  { path: '/tutor/exercicios', label: 'Exercícios', icon: 'edit' },
  { path: '/perfil', label: 'Perfil', icon: 'user' },
];

@Component({
  selector: 'mms-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <main><router-outlet /></main>
    <nav aria-label="Navegação principal">
      <div class="inner">
        @for (item of nav(); track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active"
             [routerLinkActiveOptions]="{ exact: true }" [attr.aria-label]="item.label"
             [title]="item.label">
            <span class="dot">
              @if (item.icon) {
                <mms-icon [name]="item.icon" [size]="20" />
              } @else {
                <span class="glyph ipa">{{ item.glyph }}</span>
              }
            </span>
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
      background: var(--bg); border-top: 1px solid var(--border);
      padding-bottom: var(--safe-bottom);
    }
    .inner {
      max-width: var(--content-max); margin: 0 auto; height: var(--nav-h);
      display: flex; justify-content: space-around; align-items: center;
    }
    a { color: var(--text-muted); text-decoration: none; }
    .dot {
      width: 40px; height: 40px; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
    }
    a.active .dot { background: var(--primary); color: var(--on-primary); }
    .glyph { font-size: 1.35rem; font-weight: 600; line-height: 1; }
  `,
})
export class Shell {
  private readonly modeService = inject(ModeService);
  protected readonly nav = computed(() =>
    this.modeService.mode() === 'tutor' ? TUTOR_NAV : LEARNER_NAV,
  );
}
