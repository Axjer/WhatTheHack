/// <reference types="vitest/config" />
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { staticEntries } from './build/static-entries.ts';
import { notFoundPage, pages } from './src/routes.ts';

/** build 完成後，用 index.html 產生每個靜態入口檔（各有自己的標題與描述） */
function githubPagesEntries(): Plugin {
  let outDir = 'dist';
  return {
    name: 'github-pages-entries',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      const template = await readFile(join(outDir, 'index.html'), 'utf8');
      for (const { file, html } of staticEntries(template, pages, notFoundPage)) {
        const target = join(outDir, file);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, html);
      }
    },
  };
}

export default defineConfig({
  base: '/WhatTheHack/',
  plugins: [react(), tailwindcss(), githubPagesEntries()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});
