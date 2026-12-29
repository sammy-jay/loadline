// Runs vitest from the folder's real name. On Windows, "c:\" and "C:\" would otherwise load it twice.
import { realpathSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
const cwd = realpathSync.native(path.join(import.meta.dirname, "..")).replace(/^[a-z]:/, (d) => d.toUpperCase());
process.exit(spawnSync(process.execPath, [path.join(cwd, "node_modules/vitest/vitest.mjs"), "run", ...process.argv.slice(2)], { cwd, stdio: "inherit" }).status ?? 1);
