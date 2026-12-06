import { compareOutput, LABELS, OutputBuffer, validateRequest } from './policy.mjs';

// These fixed WASM modules are harness probes, not compiled student programs.
// Module: export f() { loop { br 0; } }. No imports, memory or host access.
const loop = Uint8Array.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,
  7,5,1,1,102,0,0,10,9,1,7,0,3,64,12,0,11,11]);
// Module: export f() { unreachable; }.
const trap = Uint8Array.from([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,
  7,5,1,1,102,0,0,10,5,1,3,0,0,11]);

self.onmessage = async ({ data: { id, request, probe } }) => {
  const out = new OutputBuffer(); const err = new OutputBuffer();
  let result;
  try {
    validateRequest(request);
    if (!probe) {
      result = { label: LABELS.runtime, diagnostic:
        'C/C++ runtime unavailable. Runno and compiler assets were not acquired; no source was compiled or executed.' };
    } else if (probe === 'loop') {
      const { instance } = await WebAssembly.instantiate(loop, {});
      self.postMessage({ id, type: 'probe-started' });
      instance.exports.f();
    } else if (probe === 'trap') {
      const { instance } = await WebAssembly.instantiate(trap, {});
      instance.exports.f();
    } else if (probe === 'flood') {
      try { for (;;) out.append('x'.repeat(1024)); }
      catch { result = { label: LABELS.runtime, outputLimited: true, diagnostic: 'Harness output budget reached.' }; }
    } else if (probe === 'echo') {
      // Controller/EOF fixture only, not C stdin verification.
      out.append(request.stdin);
      result = { label: compareOutput(out.text(), request.expected) };
    } else throw new Error('Unknown harness probe.');
  } catch (error) {
    result = { label: LABELS.runtime, diagnostic:
      error instanceof WebAssembly.RuntimeError ? 'Fixed WASM probe trapped.' : 'Invalid request or harness error.' };
  }
  for (const [stream, buffer] of [['stdout', out], ['stderr', err]]) {
    self.postMessage({ id, type: 'output', stream, text: buffer.text() });
  }
  self.postMessage({ id, type: 'done', result });
};
