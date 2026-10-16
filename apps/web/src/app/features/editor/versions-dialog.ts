import { DatePipe } from '@angular/common';
import { Component, inject, input, output, signal } from '@angular/core';
import { AuthService, readApiError } from '../../core/auth.service';
import { PublishApi, type SiteVersion } from '../../core/publish.api';

/**
 * История версий сайта (UC-12). Версия создается при каждой публикации.
 * Восстановление доступно на тарифе «Про» (FR12-1, FR12-2).
 */
@Component({
  selector: 'app-versions-dialog',
  imports: [DatePipe],
  template: `
    <div class="backdrop" (click)="closed.emit()"></div>
    <div class="dialog" role="dialog" aria-modal="true" aria-label="История версий">
      <header>
        <h2>История версий</h2>
        <button class="x" type="button" (click)="closed.emit()" aria-label="Закрыть">✕</button>
      </header>
      <div class="body">
        @if (!isPro()) {
          <p class="note">Восстановление версий доступно на тарифе «Про». Версии сохраняются при каждой публикации.</p>
        }
        @if (versions(); as list) {
          @for (v of list; track v.id) {
            <div class="row">
              <div>
                <strong>Версия {{ v.number }}</strong>
                @if (v.isPublished) {
                  <span class="pub">опубликована</span>
                }
                <div class="muted small">{{ v.createdAt | date: 'dd.MM.yyyy HH:mm' }}</div>
              </div>
              <button class="btn btn-ghost" type="button" [disabled]="!isPro() || busy()" (click)="restore(v)">Восстановить</button>
            </div>
          } @empty {
            <p class="muted">Версий пока нет — они появятся после первой публикации.</p>
          }
        } @else {
          <p class="muted">Загрузка…</p>
        }
        @if (error()) {
          <div class="form-error">{{ error() }}</div>
        }
      </div>
    </div>
  `,
  styles: `
    .backdrop { position: fixed; inset: 0; background: rgba(16, 24, 40, 0.45); z-index: 50; }
    .dialog { position: fixed; z-index: 51; top: 80px; left: 50%; transform: translateX(-50%); width: min(520px, calc(100vw - 32px)); max-height: calc(100vh - 160px); display: flex; flex-direction: column; background: var(--surface); border-radius: 14px; box-shadow: var(--shadow); }
    header { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid var(--border); }
    header h2 { margin: 0; }
    .x { border: 0; background: none; font-size: 18px; cursor: pointer; color: var(--muted); }
    .body { padding: 12px 20px 20px; overflow: auto; }
    .row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border); }
    .pub { margin-left: 8px; font-size: 12px; background: #d3f9d8; color: #2b8a3e; padding: 1px 8px; border-radius: 999px; }
    .note { background: #f8f9ff; padding: 10px 12px; border-radius: 8px; font-size: 14px; }
    .small { font-size: 13px; }
  `,
})
export class VersionsDialog {
  private readonly api = inject(PublishApi);
  private readonly auth = inject(AuthService);

  readonly siteId = input.required<string>();
  readonly closed = output<void>();
  readonly restored = output<void>();

  protected readonly versions = signal<SiteVersion[] | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly isPro = () => this.auth.user()?.plan.code === 'pro';

  ngOnInit(): void {
    this.api
      .versions(this.siteId())
      .then((v) => this.versions.set(v))
      .catch((err) => this.error.set(readApiError(err).message));
  }

  protected async restore(v: SiteVersion): Promise<void> {
    if (!confirm(`Восстановить версию ${v.number}? Текущее состояние будет сохранено как новая версия.`)) return;
    this.busy.set(true);
    try {
      await this.api.restore(this.siteId(), v.id);
      this.restored.emit();
    } catch (err) {
      this.error.set(readApiError(err).message);
    } finally {
      this.busy.set(false);
    }
  }
}
