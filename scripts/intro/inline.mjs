// Vite plugin: writes the opening (src/intro/) straight into index.html, as
// an inline <style> and <script>, so it starts with the first paint instead
// of waiting for the app's JavaScript bundle. Minified in builds; in dev,
// editing anything in src/intro/ reloads the page.

import fs from 'node:fs'
import path from 'node:path'
import { transformWithEsbuild } from 'vite'

const DIR = path.resolve(import.meta.dirname, '../../src/intro')
const read = (file) => fs.readFileSync(path.join(DIR, file), 'utf8')

export function introInline() {
  let build = false
  return {
    name: 'intro-inline',
    configResolved(config) {
      build = config.command === 'build'
    },
    configureServer(server) {
      server.watcher.add(DIR)
      server.watcher.on('change', (file) => {
        if (file.startsWith(DIR)) server.ws.send({ type: 'full-reload' })
      })
    },
    async transformIndexHtml() {
      const { _about, ...logos } = JSON.parse(read('logos.json'))
      const data = JSON.stringify({ glyphs: JSON.parse(read('glyphs.json')), baked: JSON.parse(read('baked.json')), logos })
      let js = `;(() => {\n${read('intro.js')}\nintro(${data})\n})()`
      let css = read('intro.css')
      if (build) {
        js = (await transformWithEsbuild(js, 'intro.js', { minify: true })).code
        css = (await transformWithEsbuild(css, 'intro.css', { minify: true })).code
      }
      return [
        { tag: 'style', children: css, injectTo: 'head' },
        // At the end of <body>, after the boarding pass it rearranges. An
        // inline script runs right there, before the app's module script
        { tag: 'script', children: js, injectTo: 'body' },
      ]
    },
  }
}
