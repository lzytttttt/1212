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
if ((result.status ?? 1) !== 0) process.exit(result.status ?? 1);

// .tools-dist/package.json 为 commonjs；新编译子目录也写入 commonjs 标记，避免 Node 将 .js 当作 ESM
for (const sub of ['src', 'src/engine', 'src/data', 'src/art', 'src/sim']) {
  mkdirSync(path.join('.tools-dist', sub), { recursive: true });
  writeFileSync(path.join('.tools-dist', sub, 'package.json'), JSON.stringify({ type: 'commonjs' }));
}
process.exit(0);
