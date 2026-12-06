import { LABELS, LIMITS, OutputBuffer, validateRequest } from './policy.mjs';

export class RunController {
  constructor({ createWorker, deadlineMs = LIMITS.deadlineMs }) {
    this.createWorker = createWorker; this.deadlineMs = deadlineMs;
    this.active = null; this.generation = 0;
  }
  run(request, probe) {
    validateRequest(request);
    if (this.active) throw new Error('One run is already active.');
    const id = ++this.generation;
    return new Promise((resolve) => {
      const state = { id, worker: null, settling: false, resolve,
        stdout: new OutputBuffer(), stderr: new OutputBuffer() };
      this.active = state;
      try {
        state.worker = this.createWorker();
        state.worker.onmessage = ({ data }) => {
          if (this.active !== state || state.settling || data?.id !== id) return;
          if (data.type === 'output') {
            if (!['stdout', 'stderr'].includes(data.stream) || typeof data.text !== 'string') {
              void this.finish(state, { label: LABELS.runtime, diagnostic: 'Invalid worker message.' });
              return;
            }
            try { state[data.stream].append(data.text); }
            catch { void this.finish(state, { label: LABELS.runtime, outputLimited: true }); }
          } else if (data.type === 'done') {
            const result = data.result;
            if (!result || !Object.values(LABELS).includes(result.label)) {
              void this.finish(state, { label: LABELS.runtime, diagnostic: 'Invalid worker outcome.' });
            } else void this.finish(state, result);
          }
        };
        state.worker.onerror = () => void this.finish(state, {
          label: LABELS.runtime, diagnostic: 'Worker failed; no result is trusted.',
        });
        state.timer = setTimeout(() => void this.finish(state, { label: LABELS.timeout }), this.deadlineMs);
        state.worker.postMessage({ id, request, probe });
      } catch {
        void this.finish(state, { label: LABELS.runtime, diagnostic: 'Worker could not start.' });
      }
    });
  }
  async finish(state, result) {
    if (this.active !== state || state.settling) return;
    state.settling = true;
    clearTimeout(state.timer);
    if (state.worker) {
      state.worker.onmessage = null; state.worker.onerror = null;
      try { await state.worker.terminate(); }
      catch {
        // Fail closed: leave controller occupied if termination fails.
        state.resolve({ label: LABELS.runtime, diagnostic: 'Termination failed; reload this isolated page.',
          stdout: '', stderr: '' });
        return;
      }
    }
    this.active = null;
    state.resolve({ ...result, stdout: state.stdout.text(), stderr: state.stderr.text() });
  }
  cancel() {
    if (this.active) return this.finish(this.active, { label: LABELS.cancelled });
  }
}
