import { defineConfig } from "vitest/config";

// Lets tests use the same "@/" paths as the app.
export default defineConfig({ resolve: { tsconfigPaths: true } });
