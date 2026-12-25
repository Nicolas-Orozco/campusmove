import { writeFile } from 'node:fs/promises';
import { buildOpenApiDocument } from '../src/app.js';

const target = new URL('../../../docs/openapi.json', import.meta.url);
await writeFile(target, `${JSON.stringify(buildOpenApiDocument(), null, 2)}\n`);
console.log('docs/openapi.json actualizado.');
