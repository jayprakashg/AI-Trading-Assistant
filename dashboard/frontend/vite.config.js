import { defineConfig } from 'vite';

/**
 * Split heavy third-party libraries into dedicated vendor chunks so the
 * initial bundle stays small and browsers can cache them independently.
 * Pure build-time optimization — no runtime/UI behavior changes.
 */
function vendorChunks(id) {
  if (!id.includes('node_modules')) return undefined;

  // Icon barrel library
  if (id.includes('node_modules/react-icons')) return 'react-icons';

  // Animation
  if (
    id.includes('node_modules/framer-motion') ||
    id.includes('node_modules/motion-dom') ||
    id.includes('node_modules/motion-utils')
  ) {
    return 'framer-motion';
  }

  // Trading chart + its canvas helper
  if (
    id.includes('node_modules/lightweight-charts') ||
    id.includes('node_modules/fancy-canvas')
  ) {
    return 'lightweight-charts';
  }

  // recharts + its runtime dependency graph
  if (
    id.includes('node_modules/recharts') ||
    id.includes('node_modules/react-redux') ||
    id.includes('node_modules/@reduxjs') ||
    id.includes('node_modules/redux-thunk') ||
    id.includes('node_modules/redux') ||
    id.includes('node_modules/reselect') ||
    id.includes('node_modules/victory-vendor') ||
    id.includes('node_modules/@types/d3-') ||
    id.includes('node_modules/d3-') ||
    id.includes('node_modules/clsx') ||
    id.includes('node_modules/decimal.js-light') ||
    id.includes('node_modules/es-toolkit') ||
    id.includes('node_modules/eventemitter3') ||
    id.includes('node_modules/immer') ||
    id.includes('node_modules/tiny-invariant') ||
    id.includes('node_modules/use-sync-external-store')
  ) {
    return 'recharts';
  }

  // Router (react-router v7 resolves to its development bundle)
  if (
    id.includes('node_modules/react-router') ||
    id.includes('node_modules/cookie') ||
    id.includes('node_modules/set-cookie-parser')
  ) {
    return 'react-router';
  }

  // React runtime
  if (
    id.includes('node_modules/react/') ||
    id.includes('node_modules/react-dom/') ||
    id.includes('node_modules/react-is/') ||
    id.includes('node_modules/scheduler/') ||
    id.includes('node_modules/js-tokens/') ||
    id.includes('node_modules/loose-envify')
  ) {
    return 'react';
  }

  // API client
  if (id.includes('node_modules/axios')) return 'axios';

  return undefined;
}

export default defineConfig({
  root: '.',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: vendorChunks,
      },
    },
  },
  optimizeDeps: {
    // Force pre-bundling of the core runtime deps up front so the dev server
    // never re-optimizes them mid-request (which triggers the
    // "Outdated Optimize Dep" / ERR_ABORTED 504 race).
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react-router-dom',
      'react/jsx-runtime',
      'react-icons/fi',
      'axios',
      'framer-motion',
      'lightweight-charts',
      'recharts',
    ],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false,
      },
      '/ws': {
        target: 'http://127.0.0.1:8000',
        ws: true,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
