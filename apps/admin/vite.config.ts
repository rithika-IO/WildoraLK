import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Internal tool: no offline support needed.
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
