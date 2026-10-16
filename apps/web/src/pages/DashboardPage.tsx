import { useAuth } from "../lib/auth";

export function DashboardPage() {
  const { user, logout } = useAuth();
  if (!user) return null;
  const limit = user.plan.maxSites === null ? "без ограничений" : `до ${user.plan.maxSites}`;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">▦</span> SiteBlocks
        </div>
        <div className="topbar-right">
          <span className="plan-badge">Тариф «{user.plan.name}»</span>
          <span className="muted">{user.name || user.email}</span>
          <button className="btn btn-ghost" onClick={logout}>
            Выйти
          </button>
        </div>
      </header>
      <main className="content">
        <div className="page-head">
          <h1>Мои сайты</h1>
          <button className="btn btn-primary" disabled title="Появится на этапе 2">
            + Создать сайт
          </button>
        </div>
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">▦</div>
          <h2>У вас пока нет сайтов</h2>
          <p className="muted">
            Создайте первый сайт из шаблона и соберите его из блоков. На вашем тарифе доступно сайтов: {limit}.
          </p>
        </div>
      </main>
    </div>
  );
}
