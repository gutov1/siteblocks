import { defineConfig } from "@playwright/test";

/**
 * Сквозные (E2E) тесты интерфейса: настоящий браузер, настоящий сервер и база.
 * Используется установленный Google Chrome (channel: "chrome"), отдельный браузер не скачивается.
 * Если серверы уже запущены (npm run dev), Playwright использует их.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    { command: "npm run dev -w apps/api", url: "http://localhost:3000/api/health", reuseExistingServer: true },
    { command: "npm run dev -w apps/web", url: "http://localhost:5173", reuseExistingServer: true, timeout: 120_000 },
  ],
});
