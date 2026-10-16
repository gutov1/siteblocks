import { expect, test } from "@playwright/test";

test("полный путь: тариф «Про», домен, экспорт и заявка с опубликованного сайта", async ({ page, browser }) => {
  // регистрация через интерфейс (UC-1)
  const email = `flow-${Date.now()}@siteblocks.test`;
  await page.goto("/register");
  await page.getByLabel("Имя").fill("Ольга");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel(/Пароль/).fill("e2etest2026");
  await page.locator('input[type="checkbox"]').check();
  await page.getByRole("button", { name: "Зарегистрироваться" }).click();
  await expect(page.getByRole("heading", { name: "Мои сайты" })).toBeVisible();

  // создание сайта из шаблона (UC-2)
  await page.getByRole("button", { name: "+ Создать сайт" }).click();
  await page.locator(".tpl", { hasText: "Салон красоты" }).click();
  await page.getByLabel("Название сайта").fill("Салон Лотос E2E");
  await page.getByRole("button", { name: "Создать сайт", exact: true }).last().click();
  await expect(page).toHaveURL(/\/edit$/);
  await expect(page.locator(".cv-block").first()).toBeVisible();

  // публикация (UC-6)
  await page.getByRole("button", { name: "Опубликовать", exact: true }).click();
  await page.getByRole("button", { name: "Опубликовать с предупреждениями" }).click();
  await expect(page.locator(".publish-panel")).toContainText("Сайт опубликован");
  const siteUrl = (await page.locator(".publish-panel a").first().getAttribute("href"))!;

  // смена тарифа через тестовую оплату (UC-8)
  await page.goto("/billing");
  await page.locator(".plan", { hasText: "Про" }).getByRole("button", { name: "Выбрать" }).click();
  await expect(page.getByRole("heading", { name: /Оплата тарифа/ })).toBeVisible();
  await page.getByRole("button", { name: "Оплатить (тест)" }).click();
  await expect(page.getByRole("heading", { name: "Оплата прошла ✓" })).toBeVisible();

  // настройки сайта: домен (UC-7) и экспорт (UC-9)
  await page.goto("/");
  await page.getByRole("link", { name: "Настройки" }).first().click();
  const domain = `lotos-${Date.now()}.ru`; // домен уникален: один домен нельзя подключить к двум сайтам
  await page.getByLabel("Доменное имя").fill(domain);
  await page.getByRole("button", { name: "Подключить" }).click();
  await expect(page.locator(".dns")).toContainText(`_siteblocks.${domain}`);

  await page.getByRole("button", { name: "Сформировать архив" }).click();
  await expect(page.locator(".export-result")).toContainText("ошибок — 0");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /Скачать архив/ }).click();
  expect((await download).suggestedFilename()).toMatch(/\.zip$/);

  // посетитель отправляет заявку через форму на опубликованном сайте (UC-13)
  const visitor = await browser.newPage();
  await visitor.goto(siteUrl);
  const form = visitor.locator("form[data-sb-form]");
  await form.locator('input[name="f0"]').fill("Анна");
  await form.locator('input[name="f1"]').fill("+79001234567");
  await form.locator('input[name="_consent"]').check();
  await form.getByRole("button", { name: "Записаться" }).click();
  await expect(form.locator(".sb-form-msg")).toContainText("Спасибо");
  await visitor.close();

  // владелец видит заявку в кабинете (UC-11)
  await page.goto("/");
  await page.getByRole("link", { name: "Заявки" }).first().click();
  await expect(page.locator("table")).toContainText("Анна");
  await expect(page.locator("table")).toContainText("+79001234567");
});
