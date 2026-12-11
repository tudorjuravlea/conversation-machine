// vitest.live.config.ts — the configuration `cm live` runs (SPEC 31.9; PLAN step 50). Only `cm live` uses it:
// `npx vitest run` reads vitest.config.ts, whose include never matches tests/live/*.live.ts, so a plain test run never
// plays a live run.
//
// The aliases are those of vitest.config.ts (a generated app: `generated/`; the template: the makerspace fixture).
// With CM_LIVE_FAKE set (the fake provider of the engine's tests) the network trap tests/support/no-network.ts is
// loaded, so a test can never reach a provider; with the real provider it is not, since the model call is the point.
import { defineConfig } from 'vitest/config';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dirname;
const app = existsSync(join(here, 'generated', 'app-manifest.json'));
const generated = app ? join(here, 'generated') : join(here, '.fixture', 'makerspace', 'generated');
const engine = app ? join(here, 'generated', 'engine') : join(here, '..', '..', 'scripts', 'lib');

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@engine\/(.*)$/, replacement: `${engine}/$1` },
      { find: /^@generated\/(.*)$/, replacement: `${generated}/$1` },
      { find: /^@\/(.*)$/, replacement: `${here}/$1` },
    ],
  },
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'node',
    include: ['tests/live/**/*.live.ts'],
    setupFiles: process.env.CM_LIVE_FAKE ? ['tests/support/no-network.ts'] : [],
    testTimeout: 24 * 3600 * 1000,
    hookTimeout: 120000,
  },
});
