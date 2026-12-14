import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_URL, AttemptResult, Item } from '../core/api';
import { errorInfo } from '../core/assessment-errors';
import { soundInfo } from '../core/phonetics';
import { Recorder, RecorderError } from '../core/recorder';
import { canSpeak, speak, speakSoundOnly } from '../core/speech';
import { Icon } from './icon';
import { Mouth } from './mouth';

type State = 'idle' | 'recording' | 'sending' | 'result' | 'error';

/**
 * Um exercício: mostra a palavra/frase e o IPA, grava, envia para avaliação
 * e mostra o resultado som a som (SRS FR-01 a FR-08).
 */
/** Nota mínima para a pronúncia contar como certa e se poder passar ao exercício seguinte. */
export const PASS_SCORE = 80;

@Component({
  selector: 'mms-exercise',
  imports: [Icon, Mouth],
  template: `
    <div class="card prompt">
      @if (target(); as t) {
        <div class="target">Atenção ao som <span class="ipa">/{{ t.symbol }}/</span>, {{ t.name }}</div>
      }
      <div class="text ipa">{{ item().text }}</div>
      <div class="ipa big">{{ item().expected_ipa }}</div>
      @if (speakable) {
        <button class="listen" type="button" (click)="listen()">
          <mms-icon name="speaker" [size]="16" /> Ouvir
        </button>
      }
    </div>

    @switch (state()) {
      @case ('result') {
        @if (result(); as r) {
          <div class="result">
            <div class="label">Esperado</div>
            <div class="sounds">
              @for (s of r.sounds; track $index) {
                <span class="chip ipa">{{ s.expected }}</span>
              }
            </div>
            <div class="label">{{ graded() ? 'Como soou' : 'Disseste' }}</div>
            <div class="sounds">
              @for (s of r.sounds; track $index) {
                <span class="sound">
                  <span class="chip ipa" [class.ok]="s.match" [class.bad]="!s.match">
                    @if (s.accuracy != null) { {{ s.accuracy }}% } @else { {{ s.recognised ?? '–' }} }
                    <mms-icon class="mark" [name]="s.match ? 'check' : 'x'" [size]="11" [stroke]="3.5" />
                  </span>
                  @if (s.accuracy != null) {
                    <span class="heard" [attr.title]="s.uncertain ? 'Em desenvolvimento: a app ainda não reconhece bem este som' : null">
                      ouvi: <span class="ipa">{{ s.recognised ?? '–' }}</span>@if (s.uncertain && s.recognised) {<sup>*</sup>}
                    </span>
                  }
                </span>
              }
            </div>
            @if (uncertain()) {
              <p class="dev-note">* Em desenvolvimento: a app ainda não distingue bem estas vogais,
                por isso o som que diz ter ouvido pode não estar certo. A percentagem continua a valer.</p>
            }

            @if (level(); as lv) {
              <div class="score" [class]="'score ' + lv.cls">
                <div class="level">
                  @if (lv.cls === 'perfect') { <mms-icon name="check" [size]="18" [stroke]="3" /> }
                  {{ lv.label }} <span class="pct">{{ quality() }}%</span>
                </div>
                <div class="muted count">{{ correct() }} de {{ r.sounds.length }} sons certos</div>
                <div class="progress-bar"><span [style.width.%]="quality()"></span></div>
              </div>
            }

            @if (r.approximate && r.score < passScore) {
              <p class="approximate" role="status">
                A app ainda não consegue avaliar este som com rigor, por isso esta nota é só indicativa
                e não te impede de avançar.
              </p>
            }

            @if (allowRetry() && !passed()) {
              <p class="must-retry" role="status">
                Ainda não está certo. Vê a dica e tenta de novo.
              </p>
            }

            @for (h of hints(); track h.expected) {
              <div class="card hint">
                <div class="hint-title">
                  <mms-icon name="x" [size]="14" [stroke]="3" />
                  <span class="ipa">/{{ h.expected }}/</span>
                  @if (h.recognised && !h.uncertain) {
                    <span class="muted">— soou a <span class="ipa">/{{ h.recognised }}/</span>
                      @if (h.accuracy != null) { ({{ h.accuracy }}%) }</span>
                  }
                  @else if (h.accuracy != null) {
                    <span class="muted">— {{ h.accuracy < 20 ? 'quase não se ouviu' : 'ainda não soou bem' }} ({{ h.accuracy }}%)</span>
                  }
                  @else { <span class="muted">— não se ouviu</span> }
                </div>
                @if (h.info) {
                  <p>{{ h.info.howTo }}</p>
                  <mms-mouth [symbol]="h.expected" />
                }
              </div>
            }
          </div>
        }
      }
      @case ('error') {
        <div class="card error-box">
          <mms-icon name="warning" [size]="28" [stroke]="1.8" />
          <div>
            <div class="title">{{ error().title }}</div>
            <div class="muted">{{ error().fix }}</div>
            @if (errorDetail()) { <div class="detail">Detalhe técnico: {{ errorDetail() }}</div> }
          </div>
        </div>
      }
    }

    <div class="spacer"></div>

    @if (state() === 'result' && !allowRetry()) {
      <button class="btn" (click)="finish()">Continuar</button>
    } @else if (state() === 'result' && passed()) {
      <div class="row">
        <button class="btn secondary" (click)="reset()"><mms-icon name="refresh" [size]="18" /> Repetir</button>
        <button class="btn" (click)="finish()">Continuar</button>
      </div>
    } @else if (state() === 'result') {
      <!-- Só se avança quando a pronúncia estiver certa -->
      <button class="btn" (click)="reset()"><mms-icon name="refresh" [size]="18" /> Tentar de novo</button>
    } @else {
      <div class="record-area">
        @if (state() === 'recording') {
          <div class="wave" aria-hidden="true">
            @for (l of recorder.levels(); track $index) {
              <span [style.height.px]="6 + l * 38"></span>
            }
          </div>
          <!-- FR-03: o tempo que falta; a gravação para sozinha no fim -->
          <div class="time-bar" aria-hidden="true">
            <span [style.animation-duration.s]="item().max_seconds"></span>
          </div>
        }
        <button class="rec" [class.stop]="state() === 'recording'" [disabled]="state() === 'sending'"
                (click)="state() === 'recording' ? stop() : start()"
                [attr.aria-label]="state() === 'recording' ? 'Parar e avaliar' : 'Gravar'">
          @switch (state()) {
            @case ('recording') { <span class="square"></span> }
            @case ('sending') { <span class="spinner"></span> }
            @default { <mms-icon name="mic" [size]="28" /> }
          }
        </button>
        <div class="muted hint-text">
          @switch (state()) {
            @case ('recording') { Faltam {{ remaining() }} s · Toca para parar }
            @case ('sending') { A ouvir a tua pronúncia… }
            @case ('error') { Toca para tentar de novo }
            @default { Toca e diz em voz alta }
          }
        </div>
      </div>
      @if (state() === 'error' && attempted() && !allowRetry()) {
        <button class="btn secondary" (click)="finish()">Continuar sem repetir</button>
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1; }
    .prompt { text-align: center; padding: 24px 16px 20px; border-radius: 22px; }
    .target { font-size: 0.82rem; color: var(--text-muted); margin-bottom: 6px; }
    .text { font-size: 2.4rem; font-weight: 700; line-height: 1.15; }
    .big { font-size: 1.35rem; margin: 6px 0 2px; color: var(--accent, var(--u1)); }
    .listen {
      margin-top: 14px; display: inline-flex; align-items: center; gap: 6px; border: none; cursor: pointer;
      background: var(--surface-2); color: var(--text); border-radius: 999px; padding: 9px 18px; font: inherit; font-size: 0.9rem; font-weight: 500;
    }
    .result { margin-top: 10px; }
    .sounds { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .chip {
      position: relative; min-width: 38px; height: 44px; padding: 0 8px; border-radius: 12px; background: var(--surface);
      display: inline-flex; align-items: center; justify-content: center; font-size: 1.25rem; font-weight: 700;
    }
    .sound { display: inline-flex; flex-direction: column; align-items: center; gap: 4px; }
    .heard { font-size: 0.75rem; color: var(--text-muted); }
    .heard .ipa { font-weight: 700; color: var(--text); }
    .dev-note { margin: 0 0 12px; font-size: 0.75rem; color: var(--text-muted); }
    .chip .mark {
      position: absolute; top: -6px; right: -6px; width: 18px; height: 18px; border-radius: 50%;
      align-items: center; justify-content: center; color: #fff;
    }
    .chip.ok { background: var(--ok-bg); color: var(--ok); }
    .chip.ok .mark { background: var(--ok); }
    .chip.bad { background: var(--error-bg); color: var(--error); box-shadow: inset 0 0 0 2px var(--error); }
    .chip.bad .mark { background: var(--error); }
    .chip:not(.ok):not(.bad) .mark { display: none; }
    .must-retry, .approximate { margin: 0 0 12px; padding: 12px 14px; border-radius: 14px; font-size: 0.9rem; text-align: center; color: var(--text); }
    .must-retry { background: color-mix(in srgb, var(--error) 12%, transparent); }
    .approximate { background: color-mix(in srgb, var(--primary) 10%, transparent); }
    .score { font-weight: 600; font-size: 0.95rem; margin: 6px 0 12px; display: flex; flex-direction: column; gap: 8px; }
    .score { --l: var(--ok); }
    .bad { --l: var(--error); }
    .enough { --l: var(--warn); }
    .level { display: flex; align-items: center; gap: 6px; color: var(--l); font-size: 1.2rem; }
    .pct { opacity: 0.8; }
    .count { font-weight: 500; }
    .score .progress-bar > span { background: var(--l); }
    .perfect .level { animation: pop 0.35s ease-out; }
    @keyframes pop { 0% { transform: scale(0.85); opacity: 0; } 70% { transform: scale(1.05); } 100% { transform: scale(1); opacity: 1; } }
    .hint { border-left: 4px solid var(--error); }
    .hint-title { display: flex; align-items: center; gap: 6px; font-weight: 700; flex-wrap: wrap; }
    .hint-title mms-icon { color: var(--error); }
    .hint p { font-size: 0.9rem; margin: 6px 0 10px; }
    .error-box { display: flex; gap: 12px; align-items: flex-start; margin-top: 8px; border-left: 4px solid var(--error); }
    .error-box mms-icon { color: var(--error); }
    .error-box .title { font-weight: 700; margin-bottom: 4px; }
    .detail { font-size: 0.7rem; color: var(--text-muted); opacity: 0.75; margin-top: 6px; }
    .record-area { display: flex; flex-direction: column; align-items: center; padding: 14px 0 8px; }
    .wave { display: flex; align-items: center; gap: 3px; height: 48px; margin-bottom: 14px; }
    .wave span { width: 5px; border-radius: 3px; background: var(--error); transition: height 0.05s; }
    .time-bar { width: 160px; height: 4px; border-radius: 2px; background: var(--surface-2); overflow: hidden; margin-bottom: 14px; }
    .time-bar span { display: block; height: 100%; background: var(--error); transform-origin: left; animation: shrink linear forwards; }
    @keyframes shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }
    .rec {
      width: 84px; height: 84px; border-radius: 50%; border: none; cursor: pointer;
      background: var(--primary); color: var(--on-primary);
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 6px 0 color-mix(in srgb, var(--primary) 55%, black);
    }
    .rec:active:not(:disabled) { transform: translateY(4px); box-shadow: 0 2px 0 color-mix(in srgb, var(--primary) 55%, black); }
    .rec.stop { background: var(--error); color: #fff; box-shadow: 0 0 0 8px var(--error-bg); }
    .rec:disabled { opacity: 0.7; }
    .square { width: 26px; height: 26px; border-radius: 7px; background: #fff; }
    .spinner {
      width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--on-primary);
      border-top-color: transparent; animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .hint-text { margin-top: 12px; font-variant-numeric: tabular-nums; }
    .row { display: flex; gap: 10px; }
    .row .btn { flex: 1; }
  `,
})
export class Exercise implements OnDestroy {
  readonly item = input.required<Item>();
  readonly assignmentId = input<number | null>(null);
  /** Nos testes não se repete (a nota conta a primeira tentativa). */
  readonly allowRetry = input(true);
  /** Prática livre do administrador: avalia sem guardar nada. */
  readonly practice = input(false);
  /** Prática livre de um som no alfabeto fonético (aprendiz): avalia sem guardar nada. */
  readonly soundPractice = input(false);
  /** Emite a pontuação da última tentativa quando o aprendiz carrega em Continuar. */
  readonly done = output<number>();

  protected readonly recorder = inject(Recorder);
  private readonly http = inject(HttpClient);
  protected readonly speakable = canSpeak();

  protected readonly state = signal<State>('idle');
  protected readonly result = signal<AttemptResult | null>(null);
  protected readonly errorCode = signal<string>('UNKNOWN');
  protected readonly errorDetail = signal('');
  protected readonly attempted = signal(false);
  protected readonly elapsed = signal(0);
  private timer?: ReturnType<typeof setInterval>;
  private autoStop?: ReturnType<typeof setTimeout>;

  protected readonly target = computed(() => soundInfo(this.item().target_symbol));
  protected readonly error = computed(() => errorInfo(this.errorCode()));
  protected readonly passScore = PASS_SCORE;
  /** A pronúncia conta como certa a partir de PASS_SCORE (a mesma nota que passa as lições),
   *  ou sempre, nos sons que a app ainda não avalia com fiabilidade. */
  protected readonly passed = computed(() => {
    const r = this.result();
    return !!r && (r.approximate || r.score >= PASS_SCORE);
  });
  /** O motor deu uma nota por som (Azure) em vez de dizer que som ouviu (wav2vec2). */
  protected readonly graded = computed(() => this.result()?.sounds.some((s) => s.accuracy != null) ?? false);
  protected readonly correct = computed(() => this.result()?.sounds.filter((s) => s.match).length ?? 0);
  /** Algum som cujo som ouvido ainda não é fiável (mostra o aviso "em desenvolvimento"). */
  protected readonly uncertain = computed(() => this.result()?.sounds.some((s) => s.uncertain && s.recognised) ?? false);
  /** Qualidade da pronúncia (0–100): média das notas de cada som. Um som sem nota
   *  conta 100 se estiver certo e 0 se estiver errado. Só serve para a mensagem do resultado;
   *  a regra para avançar continua a ser PASS_SCORE sobre a nota do exercício. */
  protected readonly quality = computed(() => {
    const sounds = this.result()?.sounds ?? [];
    if (!sounds.length) return 0;
    const sum = sounds.reduce((acc, s) => acc + (s.accuracy ?? (s.match ? 100 : 0)), 0);
    return Math.round(sum / sounds.length);
  });
  /** Nível mostrado no fim do exercício. */
  protected readonly level = computed(() => {
    if (!this.result()) return null;
    const q = this.quality();
    if (q >= 90) return { label: 'Perfeito!', cls: 'perfect' };
    if (q >= 75) return { label: 'Bom', cls: 'good' };
    if (q >= 55) return { label: 'Suficiente', cls: 'enough' };
    return { label: 'Mau', cls: 'bad' };
  });
  /** Segundos que faltam até a gravação parar sozinha (FR-03). */
  protected readonly remaining = computed(() => Math.max(0, this.item().max_seconds - this.elapsed()));
  /** Uma dica por som errado (no máximo 2, para não sobrecarregar). */
  protected readonly hints = computed(() => {
    const seen = new Set<string>();
    return (this.result()?.sounds ?? [])
      .filter((s) => !s.match && !seen.has(s.expected) && seen.add(s.expected))
      .slice(0, 2)
      .map((s) => ({ ...s, info: soundInfo(s.expected) }));
  });

  constructor() {
    // Quando a lição passa à palavra seguinte, o exercício recomeça do zero
    effect(() => {
      this.item();
      untracked(() => {
        this.clearTimers();
        if (this.recorder.recording()) this.recorder.cancel();
        this.result.set(null);
        this.attempted.set(false);
        this.state.set('idle');
      });
    });
  }

  protected listen(): void {
    // Unidade 1: só o som, sem palavra-exemplo (a voz sintética lê mal "â" ou "ẽ" como texto)
    const it = this.item();
    if (it.learning_level === 1) speakSoundOnly(it.text, it.expected_ipa, soundInfo(it.target_symbol));
    else speak(it.text);
  }

  protected async start(): Promise<void> {
    try {
      await this.recorder.start();
      this.state.set('recording');
      this.elapsed.set(0);
      this.timer = setInterval(() => this.elapsed.update((s) => s + 1), 1000);
      // FR-03: a gravação para sozinha quando chega ao limite deste exercício
      this.autoStop = setTimeout(() => {
        if (this.state() === 'recording') this.stop();
      }, this.item().max_seconds * 1000);
    } catch (e) {
      if (e instanceof RecorderError) this.fail(e.code, e.detail);
      else this.fail('UNKNOWN', String(e));
    }
  }

  protected async stop(): Promise<void> {
    this.clearTimers();
    this.state.set('sending');
    try {
      const wav = await this.recorder.stop();
      const form = new FormData();
      form.append('contentitem_id', String(this.item().contentitem_id));
      if (this.assignmentId() != null) form.append('assignment_id', String(this.assignmentId()));
      form.append('audio', wav, 'gravacao.wav');
      const url = this.practice() ? `${API_URL}/admin/practice`
        : this.soundPractice() ? `${API_URL}/practice` : `${API_URL}/attempts`;
      const r = await firstValueFrom(this.http.post<AttemptResult>(url, form));
      this.result.set(r);
      this.attempted.set(true);
      this.state.set('result');
    } catch (e) {
      if (e instanceof RecorderError) this.fail(e.code, e.detail);
      else if (e instanceof HttpErrorResponse) {
        if (e.status === 0) this.fail('NETWORK');
        else this.fail(e.error?.code ?? 'UNKNOWN', typeof e.error?.detail === 'string' ? e.error.detail : `HTTP ${e.status}`);
      } else this.fail('UNKNOWN', String(e));
    }
  }

  protected reset(): void {
    this.result.set(null);
    this.state.set('idle');
  }

  protected finish(): void {
    this.done.emit(this.result()?.score ?? 0);
  }

  private fail(code: string, detail = ''): void {
    this.errorCode.set(code);
    this.errorDetail.set(detail);
    this.state.set('error');
  }

  private clearTimers(): void {
    clearInterval(this.timer);
    clearTimeout(this.autoStop);
  }

  ngOnDestroy(): void {
    this.clearTimers();
    if (this.recorder.recording()) this.recorder.cancel();
  }
}
