import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages phục vụ ở /<repo>/; build local/dev vẫn là /
  base: process.env.VITE_BASE ?? '/',
})
