import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import viteCompression from "vite-plugin-compression";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteCompression({
      algorithm: "gzip",
      ext: ".gz",
      threshold: 1024,
    }),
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
    minify: "esbuild",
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
