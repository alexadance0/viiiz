import { build } from 'vite'

await build({
  configFile: false,
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist/mcp-preview',
    rolldownOptions: { output: { codeSplitting: false } },
    lib: { entry: 'src/mcp/preview.tsx', formats: ['es'], fileName: () => 'chart.js', cssFileName: 'chart' },
  },
})
