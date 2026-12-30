import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    globals: true,
    css: false,
    env: { VITE_FIREBASE_API_KEY: 'test-api-key' },
    exclude: ['node_modules/**', 'e2e/**'],
  },
})
