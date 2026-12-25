import { database } from "./tests/database";
export default {
  test: { env: { DATABASE_URL: database }, include: ["tests/*.test.ts"] },
};
