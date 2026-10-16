import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { AuthLayout, Field } from "../components/AuthLayout";

export function RegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const { user } = await api.register({
        name: String(form.get("name") ?? ""),
        email: String(form.get("email")),
        password: String(form.get("password")),
        consent: form.get("consent") === "on",
      });
      setUser(user);
      navigate("/");
    } catch (err) {
      if (err instanceof ApiError) {
        setFields(err.fields);
        if (!Object.keys(err.fields).length) setError(err.message);
      } else {
        setError("Не удалось связаться с сервером");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Регистрация" subtitle="Создайте аккаунт — первый сайт на тарифе «Старт» бесплатно">
      <form onSubmit={onSubmit} noValidate>
        <Field label="Имя" name="name" autoComplete="name" error={fields.name} />
        <Field label="E-mail" name="email" type="email" autoComplete="email" required error={fields.email} />
        <Field
          label="Пароль (не короче 8 символов, буквы и цифры)"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          error={fields.password}
        />
        <label className="checkbox">
          <input type="checkbox" name="consent" />
          <span>Я даю согласие на обработку персональных данных</span>
        </label>
        {fields.consent && <div className="field-error">{fields.consent}</div>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? "Создаем аккаунт…" : "Зарегистрироваться"}
        </button>
      </form>
      <p className="muted small">
        Уже есть аккаунт? <Link to="/login">Войти</Link>
      </p>
    </AuthLayout>
  );
}
