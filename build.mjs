import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const shell = readFileSync(join(here, 'shell.html'), 'utf8');
const js = readFileSync(join(here, 'preview.js'), 'utf8');
if (js.includes('</script')) throw new Error('module source contains </script');
const html = shell.replace('/*__MODULE__*/', () => js);
const outDir = join(here, '..', 'dist');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, '银河圣诞树-三维视觉预览.html'), html);
writeFileSync(join(outDir, 'preview.mjs'), js);
console.log('built', join(outDir, '银河圣诞树-三维视觉预览.html'), html.length, 'bytes');
