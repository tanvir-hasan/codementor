import { z } from "zod";

// CMS wire profile cm.cms.numeric.v1. No JSON numeric tokens in documents.
// Integer fields are canonical decimal strings. CPU fields encode the existing
// PostgreSQL/JavaScript binary64 value as 8 big-endian bytes, lowercase hex.
export const cmsInteger = (min: number, max: number) => z.string().regex(/^[1-9][0-9]*$/)
  .refine(v => v.trim() === v && /^[1-9][0-9]*$/.test(v) && v.length <= String(max).length && BigInt(v) >= BigInt(min) && BigInt(v) <= BigInt(max), "Integer is outside its permitted range.");
export const cmsCpu = z.string().length(16).regex(/^[0-9a-f]{16}$/)
  .refine(v => v > "0000000000000000" && v <= "4000000000000000", "CPU limit must be positive finite binary64, at most 2 seconds.");

export function cpuToWire(value: number): string {
  if (!Number.isFinite(value) || value <= 0 || value > 2) throw new Error("Invalid CPU limit.");
  const bytes = new DataView(new ArrayBuffer(8)); bytes.setFloat64(0, value, false);
  return Array.from({ length: 8 }, (_, i) => bytes.getUint8(i).toString(16).padStart(2, "0")).join("");
}
export function cpuFromWire(value: string): number {
  cmsCpu.parse(value);
  const bytes = new DataView(new ArrayBuffer(8));
  for (let i = 0; i < 8; i++) bytes.setUint8(i, parseInt(value.slice(i * 2, i * 2 + 2), 16));
  return bytes.getFloat64(0, false);
}

// Exact decimal lexeme normalization, before Number can lose information.
// The editor token length bound is lexical, not a restriction on binary64 values.
export function normalizeEditorDecimal(value: string): string {
  if (value.trim() !== value || value.length > 2048 || !/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/.test(value)) throw new Error("Invalid numeric input.");
  const [mantissa, exponent = "0"] = value.toLowerCase().split("e");
  const [whole, fraction = ""] = mantissa.replace(/^-/, "").split(".");
  const power = Number(exponent);
  if (!Number.isSafeInteger(power) || Math.abs(power) > 2048) throw new Error("Invalid exponent.");
  let digits = (whole + fraction).replace(/^0+/, ""), scale = fraction.length - power;
  if (!digits) return "0";
  while (digits.endsWith("0")) { digits = digits.slice(0, -1); scale--; }
  const point = digits.length - scale;
  const plain = point <= 0 ? `0.${"0".repeat(-point)}${digits}` : point >= digits.length ? digits + "0".repeat(point - digits.length) : `${digits.slice(0, point)}.${digits.slice(point)}`;
  return (mantissa.startsWith("-") ? "-" : "") + plain;
}
export function cpuEditorToWire(value: string): string {
  const normalized = normalizeEditorDecimal(value), number = Number(value);
  // Only lossless aliases of the binary64 shortest decimal are accepted. No
  // silently rounded 1.0000000000000001 -> 1 or underflow/clamping.
  if (!Number.isFinite(number) || number <= 0 || number > 2 || normalized !== normalizeEditorDecimal(String(number))) throw new Error("CPU precision would be lost. Use the exact displayed binary64 decimal value.");
  return cpuToWire(number);
}

type Document = Record<string, unknown>;
function mapRows(doc: Document, key: string, map: (row: Document) => Document) {
  return Array.isArray(doc[key]) ? { [key]: (doc[key] as Document[]).map(map) } : {};
}
// Trusted database detail numbers are converted explicitly, never accepted as
// untrusted save input. No migration to the stored numeric column types.
export function detailNumbersToWire(kind: string, doc: Document): Document {
  return { ...doc,
    ...(kind === "subjects" || kind === "lessons" ? { position: String(doc.position) } : {}),
    ...mapRows(doc, "languages", row => ({ ...row, cpu_time_limit: cpuToWire(row.cpu_time_limit as number), memory_limit: String(row.memory_limit) })),
    ...mapRows(doc, "examples", row => ({ ...row, position: String(row.position) })),
    ...mapRows(doc, "tests", row => ({ ...row, position: String(row.position) })),
    ...mapRows(doc, "items", row => ({ ...row, position: String(row.position), max_points: String(row.max_points) })),
  };
}
export function wireToEditorDocument(doc: Document): Document {
  return { ...doc, ...mapRows(doc, "languages", row => ({ ...row, cpu_time_limit: String(cpuFromWire(row.cpu_time_limit as string)) })) };
}
export function editorToWireDocument(kind: string, doc: Document): Document {
  const integer = (v: unknown) => { if (typeof v !== "string") throw new Error("Numeric text required."); return normalizeEditorDecimal(v); };
  return { ...doc,
    ...(kind === "subjects" || kind === "lessons" ? { position: integer(doc.position) } : {}),
    ...mapRows(doc, "languages", row => ({ ...row, cpu_time_limit: cpuEditorToWire(row.cpu_time_limit as string), memory_limit: integer(row.memory_limit) })),
    ...mapRows(doc, "examples", row => ({ ...row, position: integer(row.position) })),
    ...mapRows(doc, "tests", row => ({ ...row, position: integer(row.position) })),
    ...mapRows(doc, "items", row => ({ ...row, position: integer(row.position), max_points: integer(row.max_points) })),
  };
}
