import { defineConfig } from "@playwright/test";

const baseURL = process.env.TEST_BASE_URL ?? "http://127.0.0.1:18085";
export default defineConfig({
  testDir: "./tests",
  use: { baseURL },
  webServer: process.env.TEST_BASE_URL ? undefined : {
    command: "npm run build && PORT=18085 DATABASE_PATH=:memory: npm start",
    url: baseURL,
  },
});
