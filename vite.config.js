import { defineConfig } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'

// Bundle the release as one portable HTML file, including local fonts and cover art.
export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 50000, modulePreload: false, chunkSizeWarningLimit: 850 },
  plugins: [
    {
      name: 'offline-game',
      apply: 'build',
      enforce: 'post',
      writeBundle() {
        const file = 'dist/index.html'
        const read = (path) => readFileSync('dist/' + path, 'utf8')
        const licenses = ['three', '@fontsource/cinzel', '@fontsource/eb-garamond']
          .map((pkg) => readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'))
          .join('\n')
        const page = readFileSync(file, 'utf8') + '\n<!--\n' + licenses + '\n-->'
        writeFileSync(file, page)
        const html = page
          .replace(
            /<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/g,
            (_, path) => '<style>' + read(path) + '</style>',
          )
          .replace(
            /<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/g,
            (_, path) =>
              '<script type="module">' + read(path).replace(/<\/script/gi, '<\\/script') + '</script>',
          )
          .replace(
            './gerhana.webp',
            () => 'data:image/webp;base64,' + readFileSync('public/gerhana.webp', 'base64'),
          )
        writeFileSync('dist/Ashenfall.html', html)
      },
    },
  ],
})
