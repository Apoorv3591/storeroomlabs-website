import { defineConfig } from 'vite';

export default defineConfig({
  // Set base to '/<repo-name>/' when deploying to a GitHub Pages *project* site.
  base: '/',
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
