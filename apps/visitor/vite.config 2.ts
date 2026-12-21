import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Offline support (service worker + IndexedDB) is added by M4's PWA spike, not in the scaffold.
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
