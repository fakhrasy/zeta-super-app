import {readFileSync,writeFileSync} from 'node:fs';
const t=JSON.parse(readFileSync(new URL('../design-tokens.json',import.meta.url),'utf8'));
const vars=group=>Object.entries(group).filter(([,v])=>'$value' in v).map(([k,v])=>`  --${k}: ${v.$value};`).join('\n');
writeFileSync(new URL('../src/theme.css',import.meta.url),`/* Generated from design-tokens.json by scripts/build-theme.mjs. */\n:root {\n${vars({...t.color,...t.layout})}\n}\n:root[data-theme="dark"] {\n${vars(t.darkColors)}\n}\n`);
