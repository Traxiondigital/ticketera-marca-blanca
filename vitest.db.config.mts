import { defineConfig } from "vitest/config";

// Pruebas que necesitan la base de datos local en marcha (npm run db:start).
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
