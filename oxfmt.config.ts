import { defineConfig } from 'oxfmt';

export default defineConfig({
  semi: true,
  singleQuote: true,
  trailingComma: 'all',
  tabWidth: 2,
  printWidth: 80,
  sortPackageJson: true,
  sortImports: {},
  ignorePatterns: [
    '**/dist/',
    '**/.wrangler/',
    '**/worker-configuration.d.ts',
    'apps/server/src/dashboard/components/ui/',
    'node_modules/',
    'pnpm-lock.yaml',
  ],
});
