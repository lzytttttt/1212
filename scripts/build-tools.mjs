import { rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

rmSync('.tools-dist', { recursive: true, force: true });
mkdirSync('.tools-dist', { recursive: true });
writeFileSync(
  path.join('.tools-dist', 'package.json'),
  JSON.stringify({ type: 'commonjs' }, null, 2)
);

const tscBin = path.join('node_modules', 'typescript', 'bin', 'tsc');
const result = spawnSync(process.execPath, [tscBin, '-p', 'tsconfig.tools.json'], {
  stdio: 'inherit'
});
process.exit(result.status ?? 1);
