import { parentPort } from 'node:worker_threads';
globalThis.self = {
  postMessage: (data) => parentPort.postMessage(data),
  onmessage: null,
};
await import('../src/worker.mjs');
parentPort.on('message', (data) => self.onmessage({ data }));
