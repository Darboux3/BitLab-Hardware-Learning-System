import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
const { outputFiles } = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  write: false,
  outfile: 'dist/bitlab.js',
  platform: 'browser',
  target: 'es2020',
  define: { 'process.env.NODE_ENV': '"production"' },
  charset: 'utf8',
  minify: true,
  legalComments: 'inline',
})
const template = await readFile('index.html', 'utf8')
const js = outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script')
const css = outputFiles.find((f) => f.path.endsWith('.css')).text
const licenses = await Promise.all(
  ['react', 'react-dom', 'scheduler', 'lucide-react'].map(
    async (pkg) => pkg + '\n' + (await readFile('node_modules/' + pkg + '/LICENSE', 'utf8')),
  ),
)
const html = template
  .replace(/<script id="offline-entry">.*?<\/script>/, '')
  .replace('</head>', () => `<style>${css}</style>\n<!--\n${licenses.join('\n')}\n-->\n</head>`)
  .replace('<script type="module" src="/src/main.tsx"></script>', () => `<script>${js}</script>`)
  .replace(/\r\n?/g, '\n')
if (html.includes('id="offline-entry"') || html.includes('src="/src/main.tsx"') || !html.includes(js))
  throw Error('Portable HTML failed validation')
await writeFile('硬件实验室.html', html)
console.log('Built 硬件实验室.html · ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB')
