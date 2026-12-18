import { api, python, run, npm, check } from './runtime.mjs';
check();
run(python, ['-m', 'unittest', 'discover', '-v'], api);
npm('run', 'build');
run(process.execPath, ['--test', 'server/gateway.test.mjs']);
