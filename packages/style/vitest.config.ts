import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // ThemeProvider imports the theme `.css.ts` files, whose `style()` needs the
  // file scope this transform injects.
  plugins: [vanillaExtractPlugin()],
  test: {
    // jsdom for the component tests; the pure utils tests run fine under it too.
    environment: 'jsdom',
    // Node 25 and later define their own global `localStorage`, which is undefined
    // unless Node is given a file to back it. The jsdom environment leaves an existing
    // global alone, so without this the tests get Node's empty one instead of jsdom's.
    execArgv: ['--no-experimental-webstorage'],
    setupFiles: ['./tests/setup.ts'],
  },
})
