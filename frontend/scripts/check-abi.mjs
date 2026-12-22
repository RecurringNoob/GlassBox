// Verifies that every function/event in the frontend's hand-written ABI exists, with identical
// input AND output types, in the compiled contract. Run after `forge build`.
//   node scripts/check-abi.mjs [path/to/ts-or-js-file-containing-abi-strings ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Fragment, Interface } from 'ethers';

const here = path.dirname(fileURLToPath(import.meta.url));
const artifact = path.resolve(here, '../../contracts/out/CampaignManager.sol/CampaignManager.json');
if (!fs.existsSync(artifact)) {
  console.error(`Compiled artifact not found: ${artifact}\nRun \`forge build\` in contracts/ first.`);
  process.exit(2);
}
const compiled = new Interface(JSON.parse(fs.readFileSync(artifact, 'utf8')).abi);

const targets = process.argv.slice(2);
if (targets.length === 0) targets.push(path.resolve(here, '../src/config/contract.ts'));

let failures = 0;
let checked = 0;
for (const file of targets) {
  const src = fs.readFileSync(file, 'utf8');
  const lines = [...src.matchAll(/["'`]((?:function|event) [^"'`]+)["'`]/g)].map(m => m[1]);
  for (const line of lines) {
    const frag = Fragment.from(line);
    checked++;
    const types = params => params.map(p => p.type).join(',');
    if (frag.type === 'function') {
      const real = compiled.getFunction(frag.selector);
      if (!real) {
        console.error(`✗ ${file}: no such function in contract: ${line}`);
        failures++;
      } else if (types(frag.outputs) !== types(real.outputs)) {
        console.error(`✗ ${file}: outputs differ for ${frag.name}: ABI says (${types(frag.outputs)}), contract returns (${types(real.outputs)})`);
        failures++;
      }
    } else if (frag.type === 'event') {
      if (!compiled.getEvent(frag.topicHash)) {
        console.error(`✗ ${file}: no such event in contract: ${line}`);
        failures++;
      }
    }
  }
}
if (failures) process.exit(1);
console.log(`✓ ${checked} ABI entries match the compiled contract`);
