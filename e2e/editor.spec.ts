import { expect, test, type Page } from "@playwright/test";

/** Новый пользователь с пустым сайтом для каждого теста (через API — так быстрее, чем через формы). */
async function newUserWithSite(page: Page) {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@siteblocks.test`;
  const reg = await page.request.post("/api/auth/register", { data: { email, password: "e2etest2026", consent: true } });
  expect(reg.ok()).toBeTruthy();
  const res = await page.request.post("/api/sites", { data: { name: `Тест ${Date.now()}` } });
  const site = (await res.json()).site as { id: string; subdomain: string };
  return { email, site };
}

/** Заголовки блоков холста (без заглушки CDK, которая остается в DOM на время анимации переноса). */
const blockTitles = (page: Page) => page.locator(".cv-block:not(.cdk-drag-placeholder) .tb-title").allTextContents();
const expectTitles = (page: Page, titles: string[]) => expect.poll(() => blockTitles(page)).toEqual(titles);

/** Перетаскивание мышью с промежуточными шагами — так, как это делает человек. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 5, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 20 });
  await page.waitForTimeout(150);
  await page.mouse.up();
}

test("UC-3: блок перетаскивается из панели на холст в нужное место и сохраняется", async ({ page }) => {
  const { site } = await newUserWithSite(page);
  await page.goto(`/sites/${site.id}/edit`);
  await expect(page.locator(".cv-block")).toHaveCount(3); // шапка, обложка, подвал
  expect(await blockTitles(page)).toEqual(["Шапка", "Обложка", "Подвал"]);

  const item = page.locator(".palette .item", { hasText: "Отзывы" });
  const footer = page.locator(".cv-block").nth(2);
  const from = (await item.boundingBox())!;
  const to = (await footer.boundingBox())!;
  await drag(page, { x: from.x + 30, y: from.y + 15 }, { x: to.x + to.width / 2, y: to.y + 10 });

  // новый блок встал перед подвалом и выбран
  await expect(page.locator(".cv-block")).toHaveCount(4);
  await expectTitles(page, ["Шапка", "Обложка", "Отзывы", "Подвал"]);
  await expect(page.locator("app-inspector h3")).toHaveText("Отзывы");

  // FR3-4: автосохранение и проверка, что после перезагрузки блок на месте
  await expect(page.locator(".save")).toContainText("сохранены", { timeout: 5000 });
  await page.reload();
  await expect(page.locator(".cv-block")).toHaveCount(4);
  expect(await blockTitles(page)).toEqual(["Шапка", "Обложка", "Отзывы", "Подвал"]);
});

test("UC-3: существующий блок переставляется за ручку, отмена возвращает порядок (FR3-5)", async ({ page }) => {
  const { site } = await newUserWithSite(page);
  await page.goto(`/sites/${site.id}/edit`);
  await expect(page.locator(".cv-block")).toHaveCount(3);

  const hero = page.locator(".cv-block").nth(1);
  await hero.hover();
  const handle = (await hero.locator(".handle").boundingBox())!;
  const header = (await page.locator(".cv-block").nth(0).boundingBox())!;
  await drag(page, { x: handle.x + 10, y: handle.y + 10 }, { x: header.x + header.width / 2, y: header.y + 5 });
  await expectTitles(page, ["Обложка", "Шапка", "Подвал"]);

  await page.keyboard.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
  await expectTitles(page, ["Шапка", "Обложка", "Подвал"]);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+Shift+z" : "Control+Shift+z");
  await expectTitles(page, ["Обложка", "Шапка", "Подвал"]);
});

test("FR3-3: текст редактируется прямо на холсте двойным кликом", async ({ page }) => {
  const { site } = await newUserWithSite(page);
  await page.goto(`/sites/${site.id}/edit`);
  const title = page.locator('.cv-block [data-sb-field="title"]').first();
  await title.dblclick();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+a" : "Control+a");
  await page.keyboard.type("Лучший сайт города");
  await page.keyboard.press("Meta+Enter");
  await expect(page.locator('.cv-block [data-sb-field="title"]').first()).toHaveText("Лучший сайт города");
  // изменение попало и в панель настроек блока
  await expect(page.locator("app-inspector textarea").first()).toHaveValue("Лучший сайт города");
});

test("UC-5: переключатель устройства меняет ширину холста", async ({ page }) => {
  const { site } = await newUserWithSite(page);
  await page.goto(`/sites/${site.id}/edit`);
  await page.getByTitle("Смартфон", { exact: true }).click();
  await expect.poll(async () => (await page.locator(".frame").boundingBox())!.width).toBe(375);
  await page.getByTitle("Планшет", { exact: true }).click();
  await expect.poll(async () => (await page.locator(".frame").boundingBox())!.width).toBe(768);
});

test("UC-6: сайт публикуется и открывается по поддомену", async ({ page, browser }) => {
  const { site } = await newUserWithSite(page);
  await page.goto(`/sites/${site.id}/edit`);
  await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
  // у пустого сайта есть предупреждения (нет SEO-описания, нет изображений) — публикуем с ними
  await page.getByRole("button", { name: "Опубликовать с предупреждениями" }).click();
  await expect(page.locator(".publish-panel")).toContainText("Сайт опубликован");

  const visitor = await browser.newPage();
  await visitor.goto(`http://${site.subdomain}.localhost:3000/`);
  await expect(visitor.locator("h1")).toContainText("Сайт для вашего бизнеса");
  await expect(visitor.locator("[data-sb-field]")).toHaveCount(0); // в опубликованном коде нет служебных атрибутов
  await visitor.close();
});
