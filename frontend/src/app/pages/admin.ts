import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminLesson, Api, Item, errorMessage } from '../core/api';
import { BackButton } from '../shared/back-button';
import { Icon } from '../shared/icon';

type Kind = 'IPA_SYMBOL' | 'WORD' | 'SENTENCE';
const KINDS: { value: Kind | ''; label: string }[] = [
  { value: '', label: 'Todos' }, { value: 'IPA_SYMBOL', label: 'Símbolo IPA' },
  { value: 'WORD', label: 'Palavra' }, { value: 'SENTENCE', label: 'Frase' },
];

/** 14 · Catálogo (admin) — SRS FR-13 */
@Component({
  selector: 'mms-admin-catalogue',
  imports: [RouterLink, Icon, BackButton, FormsModule],
  template: `
    <div class="screen">
      <mms-back fallback="/perfil" />
      <h1 class="screen-title" style="margin-bottom:16px">Catálogo de conteúdos</h1>
      <div class="search">
        <mms-icon name="search" [size]="16" />
        <input class="field" placeholder="Pesquisar" [(ngModel)]="query" (ngModelChange)="load()" />
      </div>
      <div class="segmented filters">
        @for (k of kinds; track k.value) {
          <button [class.active]="kind() === k.value" (click)="kind.set(k.value); load()">{{ k.label }}</button>
        }
      </div>
      <a class="btn" routerLink="/admin/item/novo"><mms-icon name="plus" [size]="18" /> Adicionar conteúdo</a>
      @for (it of items(); track it.contentitem_id) {
        <a class="row-card" [routerLink]="['/admin/item', it.contentitem_id]">
          <div class="grow">
            <div class="title">{{ it.text }}</div>
            <div class="muted"><span class="ipa">{{ it.expected_ipa }}</span> · U{{ it.learning_level }} · {{ it.lesson_title }}</div>
          </div>
          <span class="dots" [attr.aria-label]="'Dificuldade ' + it.difficulty">
            @for (d of [1, 2, 3]; track d) { <span [class.on]="d <= it.difficulty"></span> }
          </span>
        </a>
      }
      <p class="muted center">{{ items().length }} conteúdos</p>
    </div>
  `,
  styles: `
    .search { position: relative; }
    .search mms-icon { position: absolute; left: 14px; top: 16px; color: var(--text-muted); }
    .search .field { padding-left: 38px; }
    .filters button { font-size: 0.75rem; min-height: 36px; }
    .dots { display: flex; gap: 4px; }
    .dots span { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid var(--text-muted); }
    .dots span.on { background: var(--text); border-color: var(--text); }
  `,
})
export class AdminCataloguePage {
  private readonly api = inject(Api);
  protected readonly kinds = KINDS;
  protected readonly kind = signal<Kind | ''>('');
  protected readonly items = signal<Item[]>([]);
  protected query = '';

  constructor() {
    this.load();
  }

  protected load(): void {
    const params = `?q=${encodeURIComponent(this.query)}${this.kind() ? '&type=' + this.kind() : ''}`;
    this.api.get<Item[]>('/content' + params).then((i) => this.items.set(i));
  }
}

/** 15 · Editar conteúdo (admin) — texto, IPA, tipo, lição e dificuldade (FR-14) */
@Component({
  selector: 'mms-admin-edit-item',
  imports: [BackButton, FormsModule],
  template: `
    <form class="screen" (ngSubmit)="save()">
      <mms-back fallback="/admin/catalogo" />
      <h1 class="screen-title" style="margin-bottom:20px">{{ id ? 'Editar conteúdo' : 'Novo conteúdo' }}</h1>

      <label class="label">Texto</label>
      <input class="field" name="text" required [(ngModel)]="text" />
      <label class="label">Transcrição IPA esperada (português europeu)</label>
      <input class="field ipa" name="ipa" required [(ngModel)]="ipa" placeholder="/ˈkaʁu/" />

      <label class="label">Tipo</label>
      <div class="segmented">
        @for (k of kinds; track k.value) {
          <button type="button" [class.active]="kind() === k.value" (click)="kind.set($any(k.value))">{{ k.label }}</button>
        }
      </div>

      <label class="label">Lição</label>
      <select class="field" name="lesson" [(ngModel)]="lessonId" required>
        @for (l of lessons(); track l.lesson_id) {
          <option [ngValue]="l.lesson_id">U{{ l.unit_level }} · {{ l.title }}</option>
        }
      </select>

      <div class="two">
        <div>
          <label class="label">Som em foco (opcional)</label>
          <input class="field ipa" name="target" [(ngModel)]="target" placeholder="ex.: ʁ" />
        </div>
        <div>
          <label class="label">Língua</label>
          <input class="field" value="Português (PT)" disabled />
        </div>
      </div>

      <label class="label">Dificuldade</label>
      <div class="segmented">
        @for (d of [1, 2, 3]; track d) {
          <button type="button" [class.active]="difficulty() === d" (click)="difficulty.set(d)">{{ ['Fácil', 'Média', 'Difícil'][d - 1] }}</button>
        }
      </div>

      @if (error()) { <p class="form-error">{{ error() }}</p> }
      <div class="spacer"></div>
      <button class="btn" type="submit" [disabled]="busy()">Guardar</button>
      @if (id) {
        <button class="btn secondary" type="button" (click)="remove()">{{ confirmDelete() ? 'Toca outra vez para apagar' : 'Apagar' }}</button>
      }
    </form>
  `,
  styles: `
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .segmented button { font-size: 0.8rem; }
    select.field { appearance: auto; }
    .field:disabled { opacity: 0.6; }
  `,
})
export class AdminEditItemPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly kinds = KINDS.slice(1);
  protected readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  protected readonly lessons = signal<AdminLesson[]>([]);
  protected readonly kind = signal<Kind>('WORD');
  protected readonly difficulty = signal(1);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly confirmDelete = signal(false);
  protected text = '';
  protected ipa = '';
  protected target = '';
  protected lessonId: number | null = null;

  constructor() {
    this.api.get<AdminLesson[]>('/admin/lessons').then((l) => {
      this.lessons.set(l);
      this.lessonId ??= l[0]?.lesson_id ?? null;
    });
    if (this.id) {
      this.api.get<Item>(`/admin/content/${this.id}`).then((it) => {
        this.text = it.text;
        this.ipa = it.expected_ipa;
        this.target = it.target_symbol ?? '';
        this.lessonId = it.lesson_id;
        this.kind.set(it.content_type as Kind);
        this.difficulty.set(it.difficulty);
      });
    }
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    const body = {
      text: this.text, expected_ipa: this.ipa, content_type: this.kind(), lesson_id: this.lessonId,
      difficulty: this.difficulty(), target_symbol: this.target.trim() || null,
    };
    try {
      if (this.id) await this.api.put(`/admin/content/${this.id}`, body);
      else await this.api.post('/admin/content', body);
      this.router.navigateByUrl('/admin/catalogo');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    try {
      await this.api.delete(`/admin/content/${this.id}`);
      this.router.navigateByUrl('/admin/catalogo');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
