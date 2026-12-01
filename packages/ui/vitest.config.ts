import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // vanilla-extract's `style()` needs a file scope injected by its transform, so the
  // plugin has to run here too, otherwise importing any `.css.ts` throws.
  plugins: [vanillaExtractPlugin()],
  test: {
    environment: 'jsdom',
    // Node 25 and later define their own global `localStorage`, which is undefined
    // unless Node is given a file to back it. The jsdom environment leaves an existing
    // global alone, so without this the tests get Node's empty one instead of jsdom's.
    execArgv: ['--no-experimental-webstorage'],
    setupFiles: ['./tests/setup.ts'],
  },
})
