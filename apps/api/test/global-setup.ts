import { execSync } from "node:child_process";

/** Перед тестами применяет миграции к тестовой базе (данные очищаются в каждом тесте, см. helpers.ts). */
export default function setup() {
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: "postgresql://amir@localhost:5432/siteblocks_test" },
  });
}
