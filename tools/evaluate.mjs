import { api, python, run } from './runtime.mjs';
run(python, ['-m', 'scripts.evaluate'], api);
