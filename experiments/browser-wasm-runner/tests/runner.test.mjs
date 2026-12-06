import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { RunController } from '../src/controller.mjs';
import { BudgetFilesystem, byteLength, compareOutput, LABELS, LIMITS, OutputBuffer, validateRequest } from '../src/policy.mjs';
import { examples } from '../src/examples.mjs';

const request = { language: 'c', source: '/* fixture, not compiled */', stdin: '', expected: '' };
function realController(deadlineMs = 2000) {
  const instances = [];
  const controller = new RunController({ deadlineMs, createWorker() {
    const worker = new Worker(new URL('./node-worker.mjs', import.meta.url));
    const entry = { exited: false, started: false }; instances.push(entry);
    const bridge = {
      postMessage: (data) => worker.postMessage(data),
      terminate: () => worker.terminate(),
      onmessage: null, onerror: null,
    };
    worker.on('message', (data) => {
      if (data.type === 'probe-started') entry.started = true;
      bridge.onmessage?.({ data });
    });
    worker.on('error', (error) => bridge.onerror?.(error));
    worker.on('exit', () => { entry.exited = true; });
    return bridge;
  } });
  return { controller, instances };
}

test('comparison v1 newline and trailing whitespace rules', () => {
  assert.equal(compareOutput('hello \t\r\n', 'hello\n'), LABELS.match);
  assert.equal(compareOutput('hello\r', 'hello'), LABELS.match);
  assert.equal(compareOutput('hello\n\n', 'hello\n'), LABELS.different);
  assert.equal(compareOutput(' hello', 'hello'), LABELS.different);
  assert.equal(compareOutput('a  b', 'a b'), LABELS.different);
  assert.equal(compareOutput('', ''), LABELS.match);
  assert.equal(compareOutput('é', 'e\u0301'), LABELS.different);
});
test('source, input, expected-output limits count UTF-8 bytes', () => {
  validateRequest({ ...request, source: 'x'.repeat(LIMITS.sourceBytes), stdin: 'x'.repeat(LIMITS.inputBytes) });
  assert.throws(() => validateRequest({ ...request, source: 'x'.repeat(LIMITS.sourceBytes + 1) }));
  assert.throws(() => validateRequest({ ...request, stdin: 'é'.repeat(LIMITS.inputBytes / 2 + 1) }));
  assert.throws(() => validateRequest({ ...request, expected: 'x'.repeat(LIMITS.expectedBytes + 1) }));
  assert.throws(() => validateRequest({ ...request, language: 'javascript' }));
});
test('each captured stream rejects overflow before retaining text', () => {
  const buffer = new OutputBuffer(4); buffer.append('éé');
  assert.throws(() => buffer.append('x')); assert.equal(buffer.text(), 'éé');
});
test('filesystem contract fixture bounds writes and file count; it is NOT Runno enforcement', () => {
  const fs = new BudgetFilesystem(); fs.write('/work/a', new Uint8Array(LIMITS.writableFsBytes));
  assert.throws(() => fs.write('/work/b', new Uint8Array(1)));
  fs.write('/work/a', new Uint8Array(1)); assert.equal(fs.bytes, 1);
  assert.throws(() => fs.write('/work/../secret', new Uint8Array(0)));
  for (let i = 1; i < LIMITS.writableFiles; i++) fs.write(`/work/f${i}`, new Uint8Array(0));
  assert.throws(() => fs.write('/work/extra', new Uint8Array(0)));
});
test('all requested harmless source examples are present and valid request shapes', () => {
  assert.equal(examples.length, 7); examples.forEach(validateRequest);
  assert.ok(examples.some((example) => example.language === 'cpp'));
});
test('normal source fails closed rather than simulating C execution', async () => {
  const { controller, instances } = realController(); const result = await controller.run(request);
  assert.equal(result.label, LABELS.runtime); assert.match(result.diagnostic, /no source was compiled or executed/);
  assert.ok(instances.every((instance) => instance.exited));
});
test('fixed worker echo fixture handles empty input and multiple lines (not compiled C)', async () => {
  const { controller } = realController();
  for (const stdin of ['', '2 3\n', 'one\ntwo\n']) {
    const result = await controller.run({ ...request, stdin, expected: stdin }, 'echo');
    assert.equal(result.stdout, stdin); assert.equal(result.label, LABELS.match);
  }
});
test('real synchronous WASM trap becomes runtime error and worker exits', async () => {
  const { controller, instances } = realController(); const result = await controller.run(request, 'trap');
  assert.equal(result.label, LABELS.runtime); assert.match(result.diagnostic, /WASM probe trapped/);
  assert.ok(instances[0].exited);
});
test('real synchronous WASM infinite loop is terminated by parent deadline', async () => {
  const { controller, instances } = realController(250); const started = Date.now();
  const result = await controller.run(request, 'loop');
  assert.equal(result.label, LABELS.timeout); assert.ok(instances[0].exited);
  assert.ok(instances[0].started, 'WASM loop actually started before deadline');
  assert.ok(Date.now() - started < 3000); assert.equal(controller.active, null);
});
test('cancellation terminates actual worker, then a new worker can run', async () => {
  const { controller, instances } = realController(); const pending = controller.run(request, 'loop');
  setTimeout(() => void controller.cancel(), 150);
  assert.equal((await pending).label, LABELS.cancelled); assert.ok(instances[0].exited);
  assert.ok(instances[0].started, 'WASM loop actually started before cancellation');
  assert.equal((await controller.run(request, 'echo')).label, LABELS.match);
  assert.equal(instances.length, 2); assert.ok(instances.every((instance) => instance.exited));
});
test('output flood is bounded in worker before it crosses the message boundary', async () => {
  const { controller, instances } = realController(); const result = await controller.run(request, 'flood');
  assert.equal(result.label, LABELS.runtime); assert.equal(result.outputLimited, true);
  assert.equal(byteLength(result.stdout), LIMITS.streamBytes); assert.ok(instances[0].exited);
});
test('one active run only, including while termination is pending', async () => {
  const { controller } = realController(); const pending = controller.run(request, 'loop');
  assert.throws(() => controller.run(request, 'echo'), /already active/);
  const cancelled = controller.cancel();
  assert.throws(() => controller.run(request, 'echo'), /already active/);
  await cancelled; await pending;
});
test('repeated runs leave no workers active', async () => {
  const { controller, instances } = realController();
  for (let i = 0; i < 10; i++) assert.equal((await controller.run(request, 'echo')).label, LABELS.match);
  assert.equal(instances.length, 10); assert.ok(instances.every((instance) => instance.exited));
});
test('stale generation results and post-cancel callbacks do not settle newer runs', async () => {
  const workers = [];
  const controller = new RunController({ createWorker() {
    const worker = { postMessage(data) { this.id = data.id; }, terminate() {}, onmessage: null };
    workers.push(worker); return worker;
  } });
  const pending = controller.run(request); const staleHandler = workers[0].onmessage;
  await controller.cancel(); assert.equal((await pending).label, LABELS.cancelled);
  const current = controller.run(request);
  staleHandler({ data: { id: workers[0].id, type: 'done', result: { label: LABELS.match } } });
  workers[1].onmessage({ data: { id: workers[0].id, type: 'done', result: { label: LABELS.match } } });
  assert.ok(controller.active);
  workers[1].onmessage({ data: { id: workers[1].id, type: 'done', result: { label: LABELS.different } } });
  assert.equal((await current).label, LABELS.different);
});
test('parent also rejects oversized stream messages', async () => {
  let worker;
  const controller = new RunController({ createWorker: () => (worker = { postMessage(data) { this.id = data.id; }, terminate() {} }) });
  const pending = controller.run(request);
  worker.onmessage({ data: { id: worker.id, type: 'output', stream: 'stderr', text: 'x'.repeat(LIMITS.streamBytes + 1) } });
  const result = await pending; assert.equal(result.outputLimited, true); assert.equal(result.stderr, '');
});
