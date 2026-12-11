// vitest configuration of the runtime template (SPEC 16.2 tests/, 17).
//
// Two modes, chosen by what is on disk:
//   app       a generated app (`cm generate`): `generated/` holds this bot's derived files and the engine copies.
//   template  the template inside the engine repository: tests/support/global-setup.ts writes a fixture
//             `.fixture/<bot>/generated/` for the makerspace example and the features base with the engine's own
//             generate library, and `@generated` points at the makerspace one. `@engine` is the engine's scripts/lib,
//             byte-identical to what `cm generate` copies.
// No test touches the network: tests/support/no-network.ts fails any outbound fetch or socket.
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
    include: app ? ['tests/app/**/*.test.ts', 'tests/app/**/*.test.tsx', 'tests/replay/**/*.test.ts'] : ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    globalSetup: app ? [] : ['tests/support/global-setup.ts'],
    setupFiles: ['tests/support/no-network.ts'],
    testTimeout: 60000,
    hookTimeout: 120000,
  },
});
