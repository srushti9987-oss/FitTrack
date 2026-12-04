import { defineConfig } from "vitest/config";
export default defineConfig({ test: { environment: "node", testTimeout: 20000, env: { JWT_SECRET: "test-secret-test-secret", NODE_ENV: "test" } } });
