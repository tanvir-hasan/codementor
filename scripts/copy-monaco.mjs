import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const destination = path.join(root, "public/monaco");
const marker = path.join(destination, ".codementor-generated");
try {
  await fs.access(destination);
  await fs.access(marker); // Never overwrite a directory not created by this script.
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  const existing = await fs.stat(destination).catch(() => null);
  if (existing) throw new Error("Unrecognized public/monaco directory; refusing overwrite");
  await fs.mkdir(destination, { recursive: true });
  await fs.writeFile(marker, "Generated from the pinned monaco-editor dependency.\n");
}
await fs.cp(path.join(root, "node_modules/monaco-editor/min/vs"), path.join(destination, "vs"), { recursive: true });
console.log("Copied Monaco assets locally; no editor CDN is required.");
