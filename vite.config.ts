import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import francis from './api/francis.ts'
import detective from './api/detective.ts'

export default defineConfig(({ mode }) => {
  const serverEnv = loadEnv(mode, process.cwd(), '')
  if (!process.env.GEMINI_API_KEY && serverEnv.GEMINI_API_KEY) {
    process.env.GEMINI_API_KEY = serverEnv.GEMINI_API_KEY
  }

  return {
    base: './',
    devtools: {
      apply: 'serve',
    },
    plugins: [
      react(),
      {
        name: 'francis-local-api',
        configureServer(server) {
          server.middlewares.use('/api/francis', (req, res, next) => {
            void francis(req, res).catch(next)
          })
          server.middlewares.use('/api/detective', (req, res, next) => {
            void detective(req, res).catch(next)
          })
        },
      },
    ],
  }
})
