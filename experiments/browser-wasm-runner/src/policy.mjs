export const LIMITS = Object.freeze({
  sourceBytes: 32 * 1024,
  inputBytes: 8 * 1024,
  expectedBytes: 16 * 1024,
  streamBytes: 16 * 1024,
  writableFsBytes: 1024 * 1024,
  writableFiles: 64,
  deadlineMs: 5000,
});

export const LABELS = Object.freeze({
  match: 'Matches public example',
  different: 'Output differs',
  compilation: 'Compilation error',
  runtime: 'Runtime error',
  timeout: 'Execution timed out',
  cancelled: 'Execution cancelled',
});

export const byteLength = (value) => new TextEncoder().encode(value).byteLength;

export function validateRequest(request) {
  if (!request || !['c', 'cpp'].includes(request.language)) throw new Error('Choose C or C++.');
  for (const [field, limit] of [
    ['source', LIMITS.sourceBytes], ['stdin', LIMITS.inputBytes], ['expected', LIMITS.expectedBytes],
  ]) {
    if (typeof request[field] !== 'string' || byteLength(request[field]) > limit) {
      throw new Error(`${field} exceeds its UTF-8 byte limit or is not text.`);
    }
  }
}

// Public-sample policy v1: CRLF/CR -> LF, strip spaces/tabs at each line end,
// remove at most ONE final LF. Preserve leading spaces, interior whitespace,
// extra blank lines and Unicode exactly. This is not Judge0 comparison parity.
export function normalizeOutput(text) {
  return text.replace(/\r\n?/g, '\n').replace(/[\t ]+$/gm, '').replace(/\n$/, '');
}

export const compareOutput = (actual, expected) =>
  normalizeOutput(actual) === normalizeOutput(expected) ? LABELS.match : LABELS.different;

export class OutputBuffer {
  constructor(limit = LIMITS.streamBytes) { this.limit = limit; this.size = 0; this.parts = []; }
  append(text) {
    const size = byteLength(text);
    if (this.size + size > this.limit) throw new Error('Output limit reached.');
    this.size += size;
    this.parts.push(text);
  }
  text() { return this.parts.join(''); }
}

// Contract fixture only. Not attached to Runno's WASIDrive. Never claim this
// bounds a candidate runtime's files until every mutation path is intercepted.
export class BudgetFilesystem {
  constructor() { this.files = new Map(); this.bytes = 0; }
  write(path, value) {
    if (!/^\/work\/[a-zA-Z0-9_.-]+$/.test(path) || !(value instanceof Uint8Array)) {
      throw new Error('Invalid writable path or bytes.');
    }
    const next = this.bytes - (this.files.get(path)?.length ?? 0) + value.length;
    if (next > LIMITS.writableFsBytes || (!this.files.has(path) && this.files.size >= LIMITS.writableFiles)) {
      throw new Error('Filesystem budget reached.');
    }
    this.files.set(path, value.slice()); this.bytes = next;
  }
}
