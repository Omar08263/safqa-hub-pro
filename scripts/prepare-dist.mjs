import { cpSync, mkdirSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
for (const entry of ['index.html', 'styles.css', 'assets', 'src']) {
  cpSync(entry, `dist/${entry}`, { recursive: true });
}
console.log('Prepared dist/ for cross-platform packaging (Android / Desktop / Web).');
