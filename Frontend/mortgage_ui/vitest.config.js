import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    globals:     true,
    environment: "jsdom",
    environmentOptions: {
      jsdom: {
        // Give jsdom a valid base URL so axios isURLSameOrigin doesn't throw
        url: "http://localhost:5173",
      },
    },
    setupFiles: ["./src/__tests__/setup.js"],
    css: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include:  ["src/**/*.{js,jsx}"],
      exclude:  ["src/__tests__/**", "src/main.jsx"],
    },
  },
});
