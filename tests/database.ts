import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const url = new URL(
  process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || "http://invalid",
);
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname != "/marketnest_test" ||
  url.search ||
  url.protocol !== "postgresql:"
)
  throw Error("Tests require a local marketnest_test PostgreSQL database");
export const database = url.href;
