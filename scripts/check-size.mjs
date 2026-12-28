// 첫 화면이 내려받는 JavaScript의 gzip 크기를 확인한다(NFR-01: 250KB 이하).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 250;
const html = readFileSync('dist/index.html', 'utf8');
const files = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
const kb = files.reduce((sum, f) => sum + gzipSync(readFileSync(`dist/${f}`)).length, 0) / 1024;
console.log(`첫 화면 JavaScript: ${kb.toFixed(1)}KB / ${LIMIT_KB}KB`);
if (!files.length || kb > LIMIT_KB) process.exit(1);
