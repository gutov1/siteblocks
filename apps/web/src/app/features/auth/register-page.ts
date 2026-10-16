import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, readApiError } from '../../core/auth.service';
import { AuthLayout } from '../../shared/auth-layout';

/** FR1-3: пароль не короче 8 символов, содержит буквы и цифры (та же проверка есть на сервере). */
const PASSWORD_PATTERN = /^(?=.*[A-Za-zА-Яа-яЁё])(?=.*\d).+$/;

@Component({
  selector: 'app-register-page',
  imports: [ReactiveFormsModule, RouterLink, AuthLayout],
  templateUrl: './register-page.html',
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', Validators.maxLength(100)],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(PASSWORD_PATTERN)]],
    // FR1-4: requiredTrue — флажок согласия обязательно должен быть отмечен
    consent: [false, Validators.requiredTrue],
  });

  protected readonly error = signal<string | null>(null);
  /** Ошибки полей, которые вернул сервер (например, «e-mail уже зарегистрирован»). */
  protected readonly serverFields = signal<Record<string, string>>({});
  protected readonly busy = signal(false);

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.serverFields.set({});
    try {
      await this.auth.register(this.form.getRawValue());
      await this.router.navigateByUrl('/');
    } catch (err) {
      const { message, fields } = readApiError(err);
      this.serverFields.set(fields);
      if (!Object.keys(fields).length) this.error.set(message);
    } finally {
      this.busy.set(false);
    }
  }

  /** Текст ошибки для поля пароля: сначала длина, потом состав. */
  protected passwordError(): string | null {
    const c = this.form.controls.password;
    if (!c.touched || c.valid) return this.serverFields()['password'] ?? null;
    if (c.hasError('required')) return 'Введите пароль';
    if (c.hasError('minlength')) return 'Пароль должен быть не короче 8 символов';
    return 'Пароль должен содержать буквы и цифры';
  }
}
