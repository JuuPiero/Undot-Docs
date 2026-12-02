import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'
import { piaMarkdown } from './plugins/markdown.ts'

const root = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  base: './',
  plugins: [
    piaMarkdown({ contentDir: path.join(root, 'content') }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
})
