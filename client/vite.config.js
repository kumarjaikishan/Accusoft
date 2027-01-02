import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import viteCompression from "vite-plugin-compression";

// Stamps dist/sw.js with a fresh build ID on every production build so installed PWAs
// always detect new deployments and purge old static caches automatically.
const swBuildStampPlugin = () => ({
  name: "accusoft-sw-build-stamp",
  apply: "build",
  closeBundle() {
    const swPath = path.resolve("dist", "sw.js");
    if (!fs.existsSync(swPath)) return;
    const buildId = Date.now().toString(36);
    const content = fs.readFileSync(swPath, "utf8").replace("__ACCUSOFT_BUILD_ID__", buildId);
    fs.writeFileSync(swPath, content, "utf8");
    // Remove pre-compressed sw.js.gz so Nginx never serves a stale build-ID version
    const gzPath = `${swPath}.gz`;
    if (fs.existsSync(gzPath)) fs.unlinkSync(gzPath);
  },
});

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteCompression({
      algorithm: "gzip",
      ext: ".gz",
      threshold: 1024,
      filter: (file) =>
        /\.(js|mjs|css|html|svg|json|webmanifest|txt)$/i.test(file) &&
        !file.endsWith("sw.js"),
    }),
    swBuildStampPlugin(),
  ],
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-router-dom",
      "@reduxjs/toolkit",
      "react-redux",
      "redux-persist",
      "lucide-react",
      "sonner",
      "dayjs"
    ],
  },
  build: {
    outDir: "dist",
    target: "esnext",
    chunkSizeWarningLimit: 600,
    cssCodeSplit: true,
    minify: "oxc",
    rollupOptions: {
      output: {
        manualChunks(id) {
          const nid = id.replace(/\\/g, '/');
          if (nid.includes('node_modules')) {
            if (
              nid.includes('/react/') ||
              nid.includes('/react-dom/') ||
              nid.includes('/react-router-dom/') ||
              nid.includes('/scheduler/') ||
              nid.includes('/react-is/')
            ) {
              return 'vendor';
            }
            if (
              nid.includes('@reduxjs/toolkit') ||
              nid.includes('react-redux') ||
              nid.includes('redux-persist')
            ) {
              return 'redux';
            }
            if (
              nid.includes('lucide-react') ||
              nid.includes('sonner')
            ) {
              return 'ui';
            }
          }
        },
      },
    },
  },
});
