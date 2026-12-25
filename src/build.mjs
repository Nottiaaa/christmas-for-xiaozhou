import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const shell = readFileSync(join(here, 'shell.html'), 'utf8');
const js = readFileSync(join(here, 'preview.js'), 'utf8');
if (js.includes('</script')) throw new Error('Invalid module source');
writeFileSync(join(here, '..', 'index.html'), shell.replace('/*__MODULE__*/', () => js));
