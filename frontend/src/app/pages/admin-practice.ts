import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Api, Item } from '../core/api';
import { Exercise } from '../shared/exercise';
import { Icon } from '../shared/icon';

const UNITS = ['', 'Vogais', 'Consoantes', 'Palavras', 'Frases'];

type Filter = 'all' | 'sound' | 'word' | 'sentence';

interface Group {
  key: string;
  unit: number;
  lesson: string;
  items: Item[];
}

/** Todos os exercícios pela ordem do percurso (partilhado pelos dois ecrãs, para não pedir duas vezes). */
let cache: Promise<Item[]> | null = null;
function loadItems(api: Api): Promise<Item[]> {
  cache ??= api.get<Item[]>('/content').catch((e) => {
    cache = null;
    throw e;
  });
  return cache;
}

function kindLabel(it: Item): string {
  return it.content_type === 'WORD' ? 'Palavra' : it.content_type === 'SENTENCE' ? 'Frase' : 'Som';
}

/**
 * Admin · Praticar: todos os exercícios, sem níveis nem bloqueios.
 * O administrador não está a aprender: o que pratica não fica guardado.
 */
@Component({
  selector: 'mms-admin-practice',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    <div class="screen">
      <div style="height:16px"></div>
      <h1 class="screen-title" style="margin-bottom:8px">Praticar</h1>
      <p class="subtitle">Todos os exercícios, sem níveis. O que praticas aqui não fica guardado.</p>

      <input class="field" type="search" placeholder="Pesquisar palavra, frase ou IPA" aria-label="Pesquisar exercícios"
             [ngModel]="query()" (ngModelChange)="query.set($event)" />
      <div class="segmented" role="tablist" aria-label="Tipo de exercício">
        @for (f of filters; track f.id) {
          <button type="button" role="tab" [class.active]="filter() === f.id" [attr.aria-selected]="filter() === f.id"
                  (click)="filter.set(f.id)">{{ f.label }}</button>
        }
      </div>

      @if (items() === null) {
        <p class="empty muted">A carregar…</p>
      } @else {
        @for (g of groups(); track g.key) {
          <h2 class="section-title">Unidade {{ g.unit }} · {{ g.lesson }}</h2>
          <div class="list">
            @for (it of g.items; track it.contentitem_id) {
              <a class="item" [routerLink]="['/admin/praticar', it.contentitem_id]">
                <span class="text">
                  <strong>{{ it.text }}</strong>
                  <span class="muted ipa">{{ it.expected_ipa }}</span>
                </span>
                <span class="kind">{{ kindLabel(it) }}</span>
                <mms-icon name="chevron-right" [size]="18" />
              </a>
            }
          </div>
        } @empty {
          <p class="empty muted">Nenhum exercício encontrado.</p>
        }
      }
    </div>
  `,
  styles: `
    .segmented button { font-size: 0.85rem; }
    .list { display: flex; flex-direction: column; gap: 6px; }
    .item {
      display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 14px;
      background: var(--surface); border-radius: 14px; color: var(--text); text-decoration: none;
    }
    .item:hover { background: color-mix(in srgb, var(--text) 6%, var(--surface)); }
    .text { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; min-width: 0; flex: 1; }
    .kind { font-size: 0.7rem; color: var(--text-muted); background: var(--surface-2); padding: 3px 8px; border-radius: 8px; flex-shrink: 0; }
    .empty { text-align: center; margin: 32px 0 64px; }
  `,
})
export class AdminPracticePage {
  protected readonly filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'Todos' },
    { id: 'sound', label: 'Sons' },
    { id: 'word', label: 'Palavras' },
    { id: 'sentence', label: 'Frases' },
  ];
  protected readonly kindLabel = kindLabel;
  protected readonly items = signal<Item[] | null>(null);
  protected readonly query = signal('');
  protected readonly filter = signal<Filter>('all');

  /** Exercícios filtrados e agrupados por unidade e lição, pela ordem do percurso. */
  protected readonly groups = computed<Group[]>(() => {
    const q = normalize(this.query());
    const f = this.filter();
    const out: Group[] = [];
    for (const it of this.items() ?? []) {
      if (f === 'sound' && it.content_type !== 'IPA_SYMBOL' && it.content_type !== 'LETTER') continue;
      if (f === 'word' && it.content_type !== 'WORD') continue;
      if (f === 'sentence' && it.content_type !== 'SENTENCE') continue;
      if (q && !normalize(it.text).includes(q) && !it.expected_ipa.includes(this.query().trim())) continue;
      const lesson = it.lesson_title ?? UNITS[it.learning_level] ?? 'Outros';
      const key = `${it.learning_level}|${lesson}`;
      let g = out.find((x) => x.key === key);
      if (!g) out.push((g = { key, unit: it.learning_level, lesson, items: [] }));
      g.items.push(it);
    }
    return out;
  });

  constructor() {
    loadItems(inject(Api)).then((c) => this.items.set(c)).catch(() => this.items.set([]));
  }
}

/** Admin · um exercício: grava e vê a avaliação, sem guardar; passa ao anterior/seguinte quando quiser. */
@Component({
  selector: 'mms-admin-practice-item',
  imports: [Exercise, RouterLink, Icon],
  template: `
    <div class="screen">
      <div class="top">
        <a class="menu" routerLink="/admin/praticar">
          <mms-icon name="chevron-left" [size]="18" [stroke]="2.5" /> Todos os exercícios
        </a>
        @if (current()) {
          <div class="nav">
            <button type="button" class="step" (click)="go(-1)" [disabled]="index() === 0" aria-label="Exercício anterior">
              <mms-icon name="chevron-left" [size]="18" />
            </button>
            <button type="button" class="step" (click)="go(1)" [disabled]="index() === all().length - 1" aria-label="Exercício seguinte">
              <mms-icon name="chevron-right" [size]="18" />
            </button>
          </div>
        }
      </div>
      @if (current(); as it) {
        <div class="muted small">Unidade {{ it.learning_level }} · {{ it.lesson_title ?? 'Sem lição' }} · {{ index() + 1 }} de {{ all().length }}</div>
        <mms-exercise [item]="it" [practice]="true" (done)="go(1)" />
      } @else if (missing()) {
        <div class="card">Este exercício já não existe.</div>
      } @else {
        <div class="muted">A carregar…</div>
      }
    </div>
  `,
  styles: `
    .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 8px 0 14px; }
    .menu {
      display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px 8px 10px; border-radius: 20px;
      background: var(--surface-2); color: var(--text); font-weight: 600; font-size: 0.9rem; text-decoration: none;
    }
    .menu:hover { background: color-mix(in srgb, var(--text) 10%, var(--surface-2)); }
    .small { font-size: 0.8rem; margin-bottom: 10px; }
    .nav { display: flex; gap: 6px; flex-shrink: 0; }
    .step {
      width: 38px; height: 38px; border-radius: 50%; border: none; cursor: pointer;
      background: var(--surface-2); color: var(--text); display: flex; align-items: center; justify-content: center;
    }
    .step:disabled { opacity: 0.35; cursor: default; }
  `,
})
export class AdminPracticeItemPage {
  private readonly router = inject(Router);
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => Number(p.get('id')))), { initialValue: 0 });
  protected readonly all = signal<Item[]>([]);
  protected readonly missing = signal(false);
  protected readonly index = computed(() => this.all().findIndex((it) => it.contentitem_id === this.id()));
  protected readonly current = computed(() => this.all()[this.index()] ?? null);

  constructor() {
    loadItems(inject(Api))
      .then((items) => {
        this.all.set(items);
        if (this.index() < 0) this.missing.set(true);
      })
      .catch(() => this.missing.set(true));
  }

  protected go(step: number): void {
    const next = this.all()[this.index() + step];
    // replaceUrl: o "voltar" do navegador regressa à lista, não ao exercício anterior
    if (next) this.router.navigate(['/admin/praticar', next.contentitem_id], { replaceUrl: true });
    else this.router.navigateByUrl('/admin/praticar');
  }
}

function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}
