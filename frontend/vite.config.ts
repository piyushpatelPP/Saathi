import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: [
        {
          src: "node_modules/@ricky0123/vad-web/dist/vad.worklet.bundle.min.js",
          dest: "./",
        },
        {
          src: "node_modules/@ricky0123/vad-web/dist/silero_vad_v5.onnx",
          dest: "./",
        },
        {
          src: "node_modules/@ricky0123/vad-web/dist/silero_vad_legacy.onnx",
          dest: "./",
        },
        // vad-web ships its own nested onnxruntime-web copy (older CJS version)
        {
          src: "node_modules/@ricky0123/vad-web/node_modules/onnxruntime-web/dist/ort-wasm*.wasm",
          dest: "./",
        },
        {
          src: "node_modules/@ricky0123/vad-web/node_modules/onnxruntime-web/dist/ort-wasm-threaded.js",
          dest: "./",
        },
        {
          src: "node_modules/@ricky0123/vad-web/node_modules/onnxruntime-web/dist/ort-wasm-threaded.worker.js",
          dest: "./",
        },
        // Also copy top-level onnxruntime-web ESM/WASM assets for direct imports
        {
          src: "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded*.wasm",
          dest: "./",
        },
        {
          src: "node_modules/@ricky0123/vad-web/node_modules/onnxruntime-web/dist/ort-web.min.js",
          dest: "./",
        },
      ],
    }),
  ],
  server: {
    port: 5173,
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/health": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://127.0.0.1:8000",
        ws: true,
      },
    },
  },
});