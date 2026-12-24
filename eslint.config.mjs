// Lint for the rack modules (undefined names / missing imports). Run: cd tests && npm run lint
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const globals = require('./tests/node_modules/globals');
export default [
  { ignores: ['rack/js/vendor/**'] },
  { files: ['rack/js/**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    rules: { 'no-undef': 'error', 'no-redeclare': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error' } },
  { files: ['rack/js/**/worklets/*.js'], languageOptions: { globals: { ...globals.browser, ...globals.worklet } } }
];
