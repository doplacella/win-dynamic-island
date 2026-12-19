import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(rootDir, ".tmp-tests");
const tscBin = path.join(rootDir, "node_modules", "typescript", "bin", "tsc");
const testsDir = path.join(rootDir, "tests");

let exitCode = 0;

try {
  fs.rmSync(outDir, { recursive: true, force: true });

  if (!fs.existsSync(tscBin)) {
    console.error("TypeScript compiler non trovato in node_modules. Esegui prima npm install.");
    process.exit(1);
  }

  const compileRes = spawnSync(process.execPath, [tscBin, "-p", "tsconfig.test.json"], {
    cwd: rootDir,
    stdio: "inherit",
  });
  if (compileRes.status !== 0) {
    process.exit(compileRes.status ?? 1);
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "package.json"), JSON.stringify({ type: "commonjs" }));

  const testFiles = fs
    .readdirSync(testsDir)
    .filter((f) => f.endsWith(".test.mjs"))
    .sort()
    .map((f) => path.join(testsDir, f));

  if (testFiles.length === 0) {
    console.error("Nessun file *.test.mjs trovato in tests/.");
    process.exit(1);
  }

  const testRes = spawnSync(process.execPath, ["--test", ...testFiles], {
    cwd: rootDir,
    stdio: "inherit",
  });
  exitCode = testRes.status ?? 1;
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}

process.exit(exitCode);
