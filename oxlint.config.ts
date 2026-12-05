import { defineConfig } from 'oxlint';

export default defineConfig({
  plugins: [
    'eslint',
    'import',
    'oxc',
    'promise',
    'react',
    'typescript',
    'unicorn',
    'vitest',
  ],
  ignorePatterns: [
    '**/dist/',
    '**/.wrangler/',
    '**/*.d.ts',
    'apps/server/src/dashboard/components/ui/',
    'node_modules/',
  ],
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
  },
});
