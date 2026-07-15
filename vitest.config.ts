import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    exclude: ["tests/browser/**", "node_modules/**", ".next/**", ".tools/**"],
    coverage: { provider: "v8", reporter: ["text", "json-summary"] },
  },
});
