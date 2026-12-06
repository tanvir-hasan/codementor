import { RunController } from './controller.mjs';
import { LABELS } from './policy.mjs';
const controller = new RunController({ createWorker: () => new Worker('/src/worker.mjs', { type: 'module' }), deadlineMs: 1000 });
const request = { language: 'c', source: '/* NOT compiled by harness */', stdin: '', expected: '' };
const results = document.querySelector('#results');
const cancel = document.querySelector('#cancel');
cancel.onclick = () => void controller.cancel();
document.querySelector('#check').onclick = async () => {
  const start = document.querySelector('#check'); start.disabled = true; cancel.disabled = false;
  const observations = [];
  const check = async (name, action, expected) => {
    const result = await action();
    observations.push(`${result.label === expected ? 'PASS' : 'FAIL'} ${name}: ${result.label}${result.outputLimited ? ' (output limit)' : ''}`);
    results.textContent = observations.join('\n');
  };
  try {
    await check('empty input/EOF fixture (not C stdin)', () => controller.run(request, 'echo'), LABELS.match);
    await check('public comparator', () => controller.run({ ...request, stdin: 'hello\r\n', expected: 'hello\n' }, 'echo'), LABELS.match);
    await check('fixed WASM trap', () => controller.run(request, 'trap'), LABELS.runtime);
    await check('fixed synchronous WASM infinite loop / parent termination', () => controller.run(request, 'loop'), LABELS.timeout);
    await check('bounded output fixture', () => controller.run(request, 'flood'), LABELS.runtime);
    await check('cancel / real worker termination', () => {
      const pending = controller.run(request, 'loop'); setTimeout(() => void controller.cancel(), 250); return pending;
    }, LABELS.cancelled);
    for (let i = 0; i < 3; i++) await check(`fresh worker reuse check ${i + 1}`, () => controller.run(request, 'echo'), LABELS.match);
    observations.push(`Browser user agent: ${navigator.userAgent}`);
    observations.push(`Cross-origin isolated: ${self.crossOriginIsolated}`);
    observations.push('C/C++ compilation, C stdin, filesystem enforcement and compiler memory: NOT TESTED.');
    results.textContent = observations.join('\n');
  } catch (error) { results.textContent += `\nHarness error: ${error.message}`; }
  finally { await controller.cancel(); start.disabled = false; cancel.disabled = true; }
};
