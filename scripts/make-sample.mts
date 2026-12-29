// Writes the sample stock sheet, for trying the import: npm run sample
import { mkdir, writeFile } from "node:fs/promises";
import { SAMPLE_COLUMNS, SAMPLE_FILE, SAMPLE_ROWS, SAMPLE_SHEET } from "../src/db/sample";
import { plainXlsx } from "../src/lib/read-sheet";

const rows = SAMPLE_ROWS.map((r) => r.map((v) => (/^-?\d+$/.test(v) ? Number(v) : v)));
await mkdir("samples", { recursive: true });
await writeFile(`samples/${SAMPLE_FILE}`, await plainXlsx(SAMPLE_SHEET, SAMPLE_COLUMNS, rows));
console.log(`Written to samples/${SAMPLE_FILE}`);
