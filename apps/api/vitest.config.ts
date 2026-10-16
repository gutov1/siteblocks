import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["./test/global-setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://amir@localhost:5432/siteblocks_test",
      JWT_SECRET: "test-secret-test-secret-test-secret",
      STORAGE_DIR: path.join(os.tmpdir(), "siteblocks-test-storage"),
    },
    fileParallelism: false,
  },
});
