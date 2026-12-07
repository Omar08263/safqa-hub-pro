import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const entries = ['index.html', 'styles.css', 'assets', 'src'];

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });

for (const entry of entries) {
  if (!existsSync(entry)) {
    throw new Error(`Missing required build entry: ${entry}`);
  }
  cpSync(entry, `dist/${entry}`, { recursive: true });
}

console.log(`Prepared dist/ for Safqa Hub Pro v${pkg.version} (Android / Desktop / Web).`);
