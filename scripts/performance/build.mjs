import { build } from "vite";
// Profiling uses the installed React build, without changing runtime dependencies.
await build({ configFile: false, mode: "performance", resolve: { alias: { "react-dom/client": "react-dom/profiling" } }, build: { outDir: ".local/performance-dist", emptyOutDir: true } });
