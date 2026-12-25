import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { database } from "./tests/database";
const baseURL = "http://localhost:3190";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  workers: 1,
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: "npm run start -- -p 3190",
    url: baseURL,
    env: {
      DATABASE_URL: database,
      NEXTAUTH_URL: baseURL,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: "",
    },
  },
});
