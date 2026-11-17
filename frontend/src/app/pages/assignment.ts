import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Api, Assignment } from '../core/api';
import { BackButton } from '../shared/back-button';
import { Exercise } from '../shared/exercise';

/** Exercício atribuído pelo tutor (fora do percurso comum). */
@Component({
  selector: 'mms-assignment',
  imports: [Exercise, BackButton],
  template: `
    <div class="screen">
      <mms-back fallback="/inicio" />
      <div class="muted small">Exercício do teu tutor</div>
      @if (assignment(); as a) {
        <mms-exercise [item]="a.item" [assignmentId]="a.assignment_id" (done)="back()" />
      } @else if (missing()) {
        <div class="card">Este exercício já não existe.</div>
      } @else {
        <div class="muted">A carregar…</div>
      }
    </div>
  `,
  styles: `.small { font-size: 0.8rem; margin-bottom: 10px; }`,
})
export class AssignmentPage {
  private readonly router = inject(Router);
  protected readonly assignment = signal<Assignment | null>(null);
  protected readonly missing = signal(false);

  constructor() {
    const id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
    inject(Api).get<Assignment[]>('/assignments').then((list) => {
      const a = list.find((x) => x.assignment_id === id);
      if (a) this.assignment.set(a);
      else this.missing.set(true);
    });
  }

  protected back(): void {
    this.router.navigateByUrl('/inicio');
  }
}
