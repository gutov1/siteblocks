"""Схемы для пояснительного документа (черно-белые, в академическом стиле). Запуск: python3 diagrams.py <папка>"""
import os
import sys
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Rectangle

plt.rcParams["font.family"] = "Times New Roman"
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
os.makedirs(OUT, exist_ok=True)


def box(ax, x, y, w, h, text, fs=11, bold=False, dashed=False, fill="white", lw=1.0):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.6", fc=fill, ec="black", lw=lw,
                                ls="--" if dashed else "-"))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=fs, fontweight="bold" if bold else "normal",
            linespacing=1.25)


def group(ax, x, y, w, h, title):
    ax.add_patch(Rectangle((x, y), w, h, fill=False, ec="black", lw=1.1, ls=(0, (5, 3))))
    ax.text(x + 0.6, y + h - 0.6, title, ha="left", va="top", fontsize=12, fontweight="bold")


def arrow(ax, p1, p2, label=None, lpos=None, both=False, dashed=False, fs=10):
    ax.add_patch(FancyArrowPatch(p1, p2, arrowstyle="<|-|>" if both else "-|>", mutation_scale=12, lw=1.0, color="black",
                                 ls="--" if dashed else "-", shrinkA=0, shrinkB=0))
    if label:
        x, y = lpos or ((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
        ax.text(x, y, label, ha="center", va="center", fontsize=fs, style="italic",
                bbox=dict(fc="white", ec="none", pad=0.4))


# ------------------------------------------------------------------ 1. Архитектура
fig, ax = plt.subplots(figsize=(12, 8.8))
ax.set_xlim(0, 120); ax.set_ylim(0, 88); ax.axis("off")

group(ax, 1, 45, 44, 41, "Браузер пользователя")
box(ax, 4, 66, 38, 8, "Angular-приложение (apps/web)\nстраницы, маршруты, guards", fs=11, bold=True)
box(ax, 4, 56, 18, 7.5, "EditorStore\n(сигналы, история)", fs=10)
box(ax, 24, 56, 18, 7.5, "Angular CDK\nDrag and Drop", fs=10)
box(ax, 4, 48, 38, 6, "packages/blocks: рендер блоков на холсте", fs=10, dashed=True)

group(ax, 52, 26, 50, 60, "Сервер (apps/api, Node.js + Fastify)")
box(ax, 55, 68, 44, 8, "Маршруты REST API /api/…\n(проверка данных zod, авторизация JWT)", fs=10.5, bold=True)
mods = ["auth", "sites", "templates", "uploads", "publish", "export", "domains", "billing", "forms"]
for i, m in enumerate(mods):
    box(ax, 55 + (i % 3) * 14.8, 56 - (i // 3) * 6.2, 13.6, 5, m, fs=10)
box(ax, 55, 30, 21, 6, "Хостинг сайтов\nпо заголовку Host", fs=10)
box(ax, 78, 30, 21, 6, "Фоновые задачи\n(DNS, SSL, подписки)", fs=10)
box(ax, 55, 38, 44, 4.6, "packages/blocks: генерация HTML/CSS", fs=10, dashed=True)

box(ax, 55, 6, 21, 10, "PostgreSQL\n(Prisma ORM)\n11 таблиц", fs=10.5, bold=True)
box(ax, 78, 6, 21, 10, "Файлы storage/\nизображения, сайты,\nархивы экспорта", fs=10)

box(ax, 4, 22, 30, 8, "Посетитель сайта\nsalon.localhost:3000", fs=10.5)
box(ax, 106, 62, 13, 8, "DNS\n(TXT-запись)", fs=10)
box(ax, 106, 48, 13, 8, "Платежный\nсервис", fs=10)
box(ax, 106, 34, 13, 8, "Telegram,\ne-mail", fs=10)

arrow(ax, (42, 70), (55, 72), "HTTPS,\nJSON", lpos=(48.5, 76), both=True)
arrow(ax, (34, 26), (55, 33), "GET страниц\nсайта", lpos=(44, 24))
arrow(ax, (34, 28), (55, 70), "POST заявки\n(форма)", lpos=(49.5, 40), dashed=True)
arrow(ax, (65.5, 26), (65.5, 16), "SQL", lpos=(68, 21))
arrow(ax, (88.5, 26), (88.5, 16), "файлы", lpos=(92, 21))
arrow(ax, (99, 66), (106, 66))
arrow(ax, (99, 52), (106, 52))
arrow(ax, (99, 38), (106, 38))
ax.text(23, 39.5, "один и тот же пакет блоков\nиспользуется в браузере и на сервере", ha="center", fontsize=10, style="italic")
plt.savefig(f"{OUT}/architecture.png", dpi=220, bbox_inches="tight")
plt.close()

# ------------------------------------------------------------------ 2. Один источник правды
fig, ax = plt.subplots(figsize=(12, 5.4))
ax.set_xlim(0, 120); ax.set_ylim(0, 54); ax.axis("off")
box(ax, 2, 20, 22, 14, "Блок в базе (JSON)\n{ id, type: \"hero\",\n  props: { title, … } }", fs=10.5)
box(ax, 32, 16, 28, 22, "Описание блока\nBlockDefinition\n\n• fields — поля настроек\n• defaults — значения\n• css — стили\n• render() — HTML", fs=10.5, bold=False)
box(ax, 70, 38, 46, 11, "Холст редактора\nrender(…, mode: \"editor\") + атрибуты data-sb-field", fs=10.5)
box(ax, 70, 21.5, 46, 11, "Публикация\nrender(…, mode: \"publish\") → index.html, styles.css", fs=10.5)
box(ax, 70, 5, 46, 11, "Экспорт\nте же файлы + images/ → ZIP-архив", fs=10.5)
box(ax, 32, 44, 28, 8, "Панель настроек (инспектор)\nстроится из fields", fs=10)
arrow(ax, (24, 27), (32, 27), "type")
arrow(ax, (60, 33), (70, 43.5))
arrow(ax, (60, 27), (70, 27))
arrow(ax, (60, 21), (70, 10.5))
arrow(ax, (46, 38), (46, 44))
ax.text(46, 2, "Изменить блок = изменить одно описание: редактор, опубликованный сайт и экспорт меняются одновременно",
        ha="center", fontsize=10.5, style="italic")
plt.savefig(f"{OUT}/blocks-flow.png", dpi=220, bbox_inches="tight")
plt.close()

# ------------------------------------------------------------------ 3. Цикл редактирования
fig, ax = plt.subplots(figsize=(12, 6.2))
ax.set_xlim(0, 120); ax.set_ylim(0, 62); ax.axis("off")
box(ax, 2, 44, 24, 12, "Действие пользователя\nперетаскивание, ввод\nтекста, смена цвета", fs=10.5)
box(ax, 34, 44, 30, 12, "EditorStore.commit()\nснимок → история (past)\nновое состояние → сигнал", fs=10.5, bold=True)
box(ax, 72, 44, 46, 12, "Сигналы blocks() / theme() изменились →\nAngular перерисовывает только\nизмененные блоки на холсте", fs=10.5)
box(ax, 34, 22, 30, 12, "localStorage\nкопия несохраненного\n(на случай обрыва сети)", fs=10.5)
box(ax, 72, 22, 46, 12, "Таймер 800 мс без новых изменений →\nPUT /api/sites/:id/pages/:id/content", fs=10.5)
box(ax, 72, 2, 46, 12, "Сервер: проверка по JSON-схеме блоков\n→ запись в PostgreSQL → «Все изменения сохранены»", fs=10.5)
box(ax, 2, 22, 24, 12, "Ctrl/Cmd+Z → undo()\nснимок из past\nвозвращается", fs=10.5)
arrow(ax, (26, 50), (34, 50))
arrow(ax, (64, 50), (72, 50))
arrow(ax, (49, 44), (49, 34))
arrow(ax, (64, 41), (80, 34))
arrow(ax, (95, 22), (95, 14))
arrow(ax, (26, 28), (34, 47), dashed=True)
ax.text(18, 40, "отмена", fontsize=10, style="italic")
ax.text(62, 9, "при ошибке сети — повтор\nкаждые 5 секунд", fontsize=10, style="italic", ha="center")
plt.savefig(f"{OUT}/edit-flow.png", dpi=220, bbox_inches="tight")
plt.close()

# ------------------------------------------------------------------ 4. Модель данных (как в ЛР4)
ENT = {
    "plans": ("Тариф (plans)", ["PK  id", "code", "name", "price_month", "max_sites", "custom_domain", "export_allowed"]),
    "users": ("Пользователь (users)", ["PK  id", "email", "password_hash", "name", "status", "failed_logins", "locked_until"]),
    "templates": ("Шаблон (templates)", ["PK  id", "name", "category", "content", "preview_url", "is_premium"]),
    "subscriptions": ("Подписка (subscriptions)", ["PK  id", "FK  user_id", "FK  plan_id", "status", "started_at", "expires_at", "auto_renew"]),
    "sites": ("Сайт (sites)", ["PK  id", "FK  user_id", "FK  template_id", "name", "subdomain", "status", "settings", "published_at", "deleted_at"]),
    "domains": ("Домен (domains)", ["PK  id", "FK  site_id", "hostname", "dns_status", "ssl_status", "ssl_expires_at", "verified_at"]),
    "export_jobs": ("Экспорт (export_jobs)", ["PK  id", "FK  site_id", "status", "archive_url", "validation_report", "created_at"]),
    "payments": ("Платеж (payments)", ["PK  id", "FK  subscription_id", "amount", "status", "provider_payment_id", "paid_at"]),
    "pages": ("Страница (pages)", ["PK  id", "FK  site_id", "title", "slug", "sort_order", "content", "seo"]),
    "site_versions": ("Версия сайта (site_versions)", ["PK  id", "FK  site_id", "number", "snapshot", "created_at", "is_published"]),
    "submissions": ("Заявка (form_submissions)", ["PK  id", "FK  site_id", "FK  page_id", "form_block_id", "data", "created_at"]),
}
W, LH, HH = 46, 4.2, 6
POS = {
    "plans": (2, 196), "users": (62, 196), "templates": (122, 196),
    "subscriptions": (2, 140), "sites": (62, 140), "domains": (122, 140), "export_jobs": (182, 140),
    "payments": (2, 72), "pages": (62, 72), "site_versions": (122, 72), "submissions": (182, 72),
}
BOX = {}
fig, ax = plt.subplots(figsize=(13.5, 12))
ax.set_xlim(0, 230); ax.set_ylim(26, 200); ax.axis("off"); ax.set_aspect("equal")
for k, (title, attrs) in ENT.items():
    x, top = POS[k]
    h = HH + LH * len(attrs) + 1.5
    ax.add_patch(Rectangle((x, top - h), W, h, fc="white", ec="black", lw=1.0, zorder=3))
    ax.add_patch(Rectangle((x, top - HH), W, HH, fc="#e6e6e6", ec="black", lw=1.0, zorder=3))
    ax.text(x + W / 2, top - HH / 2, title, ha="center", va="center", fontsize=10.5, weight="bold", zorder=4)
    for i, a in enumerate(attrs):
        ax.text(x + 2, top - HH - 1 - LH * (i + 0.5), a, ha="left", va="center", fontsize=9.5, zorder=4)
    BOX[k] = (x, top - h, W, h)


def side(k, s, f=0.5):
    x, y, w, h = BOX[k]
    return {"l": (x, y + h * f), "r": (x + w, y + h * f), "t": (x + w * f, y + h), "b": (x + w * f, y)}[s]


def rel(pts, a="1", b="*"):
    xs, ys = zip(*pts)
    ax.plot(xs, ys, color="black", lw=0.9, zorder=2)
    for (p, q), lab in (((pts[0], pts[1]), a), ((pts[-1], pts[-2]), b)):
        dx, dy = q[0] - p[0], q[1] - p[1]
        n = (dx * dx + dy * dy) ** 0.5 or 1
        ux, uy = dx / n, dy / n
        ax.text(p[0] + ux * 2.6 - uy * 1.8, p[1] + uy * 2.6 + ux * 1.8, lab, fontsize=10, ha="center", va="center", zorder=5,
                bbox=dict(fc="white", ec="none", pad=0.2))


rel([side("plans", "b"), side("subscriptions", "t")])
u_l = side("users", "l", 0.4)
rel([u_l, (54, u_l[1]), (54, 146), (36, 146), (36, side("subscriptions", "t")[1])])
rel([side("subscriptions", "b"), side("payments", "t")])
rel([side("users", "b"), side("sites", "t")])
t_b = side("templates", "b", 0.3)
rel([t_b, (t_b[0], 147.5), (92, 147.5), (92, side("sites", "t")[1])], a="0..1")
s_r1 = side("sites", "r", 0.75)
rel([s_r1, (side("domains", "l")[0], s_r1[1])])
s_t = side("sites", "t", 0.92)
rel([s_t, (s_t[0], 144.0), (205, 144.0), (205, side("export_jobs", "t")[1])])
rel([side("sites", "b"), side("pages", "t")])
s_r2 = side("sites", "r", 0.25)
rel([s_r2, (115, s_r2[1]), (115, 76), (145, 76), (145, side("site_versions", "t")[1])])
s_r3 = side("sites", "r", 0.1)
rel([s_r3, (112, s_r3[1]), (112, 79), (200, 79), (200, side("submissions", "t")[1])])
p_r = side("pages", "r", 0.2)
rel([p_r, (117, p_r[1]), (117, 34), (190, 34), (190, side("submissions", "b")[1])], a="0..1")
plt.savefig(f"{OUT}/erd.png", dpi=220, bbox_inches="tight")
plt.close()
print("ok")
