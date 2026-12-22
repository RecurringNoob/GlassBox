#!/usr/bin/env node
// Generates docs/CONTRACT_REFERENCE.md from the compiled contract, so the reference cannot drift from the code.
//   forge build (in contracts/)  &&  node tools/gen-contract-reference.mjs [--check]
// Sources of truth: compiled ABI + NatSpec (artifact metadata) + `require`/`emit` statements in the Solidity source.
// With --check, exits 1 if the committed file differs from what would be generated (used in CI).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifactPath = path.join(root, 'contracts/out/CampaignManager.sol/CampaignManager.json');
const sourcePath = path.join(root, 'contracts/contracts/CampaignManager.sol');
const outPath = path.join(root, 'docs/CONTRACT_REFERENCE.md');

if (!fs.existsSync(artifactPath)) {
  console.error(`Missing ${artifactPath}. Run \`forge build\` in contracts/ first.`);
  process.exit(2);
}
const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
const source = fs.readFileSync(sourcePath, 'utf8');
const { devdoc = {}, userdoc = {} } = artifact.metadata.output;
// Normalise: some ABI entries omit empty `inputs` / `outputs`.
const abi = artifact.abi.map(x => ({ ...x, inputs: x.inputs ?? [], outputs: x.type === 'event' ? undefined : (x.outputs ?? []) }));

// ---- how the reference is organised (a new external function must be added here, or generation fails) ----
const GROUPS = [
  ['Campaigns', ['createCampaign', 'donate', 'closeCampaign', 'getCampaign', 'getDonation', 'availableFunds']],
  ['Staking and payouts', ['depositStake', 'withdrawStake', 'withdrawPending']],
  ['Proposals', ['createProposal', 'proposalCount', 'getProposal', 'getVotes']],
  ['Voting', ['votingPowerOf', 'vote']],
  ['Challenges', ['challengeProposal']],
  ['Settlement', ['executeProposal']],
];

// ---- parse function bodies out of the source ----
function bodyOf(name) {
  // Anchor on the declaration; a bare name also matches prose in comments (e.g. "donate() -> ...").
  const decl = name === 'constructor' ? /\bconstructor\s*\(/ : new RegExp(`function\\s+${name}\\s*\\(`);
  const m = decl.exec(source);
  if (!m) return null;
  const open = source.indexOf('{', m.index);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(open, i + 1);
  }
  return null;
}
const requiresIn = body => [...body.matchAll(/require\([^;]*?,\s*"([^"]+)"\s*\)\s*;/gs)].map(m => m[1]);
const emitsIn = body => [...new Set([...body.matchAll(/emit\s+(\w+)\s*\(/g)].map(m => m[1]))];

const clean = s => (s ?? '').replace(/\s+/g, ' ').trim();
const escapePipes = s => s.replace(/\|/g, '\\|');
const sigOf = f => `${f.name}(${f.inputs.map(i => i.type).join(',')})`;
const params = list => list.map(i => `${i.type}${i.indexed ? ' indexed' : ''} ${i.name}`.trim()).join(', ');

const abiFns = abi.filter(x => x.type === 'function');
const abiEvents = abi.filter(x => x.type === 'event');
const ctor = abi.find(x => x.type === 'constructor');

const hasSourceFunction = name => new RegExp(`function\\s+${name}\\s*\\(`).test(source);
const writeFns = abiFns.filter(f => hasSourceFunction(f.name));
const getters = abiFns.filter(f => !hasSourceFunction(f.name));

const grouped = new Set(GROUPS.flatMap(([, names]) => names));
const missing = writeFns.map(f => f.name).filter(n => !grouped.has(n));
if (missing.length) {
  console.error(`Functions missing from GROUPS in ${path.basename(import.meta.url)}: ${missing.join(', ')}`);
  process.exit(1);
}
const unknown = [...grouped].filter(n => !writeFns.some(f => f.name === n));
if (unknown.length) {
  console.error(`GROUPS lists functions that no longer exist: ${unknown.join(', ')}`);
  process.exit(1);
}

// Events can also be emitted by internal helpers (e.g. `_send`); credit them to every external function that calls the helper.
const internalFns = [...source.matchAll(/function\s+(_\w+)\s*\(/g)].map(m => m[1]);
const eventsOf = name => {
  const body = bodyOf(name) ?? '';
  const viaHelpers = internalFns.filter(h => new RegExp(`\\b${h}\\s*\\(`).test(body)).flatMap(h => emitsIn(bodyOf(h) ?? ''));
  return [...new Set([...emitsIn(body), ...viaHelpers])];
};
const emittedBy = new Map(); // event -> [function names]
for (const f of writeFns) {
  for (const ev of eventsOf(f.name)) emittedBy.set(ev, [...(emittedBy.get(ev) ?? []), f.name]);
}

// ---- render ----
const out = [];
const w = (...l) => out.push(...l);

w('<!-- GENERATED FILE: do not edit by hand. Source: tools/gen-contract-reference.mjs (run after `forge build`). -->', '');
w('# Contract reference: `CampaignManager`', '');
w(clean(devdoc.title) || '', '');
w('This page is generated from the compiled ABI, the NatSpec comments and the `require` / `emit` statements in',
  '[`CampaignManager.sol`](../contracts/contracts/CampaignManager.sol), so it always matches the code. CI fails if it is stale.', '');
w('**Contents:** [Units](#units-and-conventions) · [Constructor](#constructor) · [Functions](#functions) · [Public getters](#public-getters) · [Events](#events)', '');

w('## Units and conventions', '');
w('- **ETH amounts are in wei** (1 ETH = 10^18 wei) everywhere on-chain.');
w('- **Votes are raw integers scaled by `VOTE_SCALE` (10^9).** One whole vote is `1e9` raw units, so a 1 ETH donor has `1e9` and a 4 ETH donor `2e9`.');
w('- **Campaign ids start at 1; proposal ids start at 0.**');
w('- **Time is unix seconds** (`block.timestamp`).');
w('- Every revert uses a string message, listed below under each function.', '');

w('## Constructor', '');
const cdoc = devdoc.methods?.constructor ?? {};
w('```solidity', `constructor(${params(ctor.inputs)})`, '```', '');
w('Parameters are immutable once deployed.', '');
w('| Parameter | Type | Description |', '|---|---|---|');
for (const i of ctor.inputs) w(`| \`${i.name}\` | \`${i.type}\` | ${escapePipes(clean(cdoc.params?.[i.name]))} |`);
w('', '**Reverts:**', ...requiresIn(bodyOf('constructor') ?? '').map(r => `- \`"${r}"\``), '');

w('## Functions', '');
for (const [group, names] of GROUPS) {
  w(`### ${group}`, '');
  for (const name of names) {
    const f = writeFns.find(x => x.name === name);
    const sig = sigOf(f);
    const d = devdoc.methods?.[sig] ?? {};
    const u = userdoc.methods?.[sig] ?? {};
    const body = bodyOf(name) ?? '';
    const returns = f.outputs.length ? ` returns (${params(f.outputs)})` : '';
    w(`#### \`${name}\``, '');
    w('```solidity', `function ${name}(${params(f.inputs)}) external${f.stateMutability === 'nonpayable' ? '' : ' ' + f.stateMutability}${returns}`, '```', '');
    if (clean(u.notice)) w(clean(u.notice), '');
    if (clean(d.details)) w(clean(d.details), '');
    if (f.stateMutability === 'payable') w('> Send ETH with the call (`msg.value`).', '');
    if (f.inputs.length) {
      w('| Parameter | Type | Description |', '|---|---|---|');
      for (const i of f.inputs) w(`| \`${i.name}\` | \`${i.type}\` | ${escapePipes(clean(d.params?.[i.name]))} |`);
      w('');
    }
    if (f.outputs.length) {
      w('| Returns | Type | Description |', '|---|---|---|');
      f.outputs.forEach((o, idx) => {
        const key = o.name || `_${idx}`;
        const desc = d.returns?.[key] ?? d.returns?.[`_${idx}`] ?? '';
        w(`| ${o.name ? `\`${o.name}\`` : '(unnamed)'} | \`${o.type}\` | ${escapePipes(clean(desc))} |`);
      });
      w('');
    }
    const reverts = requiresIn(body);
    if (reverts.length) w('**Reverts:** ' + reverts.map(r => `\`"${r}"\``).join(' · '), '');
    const emits = eventsOf(name);
    if (emits.length) w('**Emits:** ' + emits.map(e => `[\`${e}\`](#${e.toLowerCase()})`).join(' · '), '');
  }
}

w('## Public getters', '');
w('Auto-generated by Solidity for public state variables and constants.', '');
const consts = getters.filter(g => g.inputs.length === 0);
const maps = getters.filter(g => g.inputs.length > 0);
w('### Constants and configuration', '', '| Name | Type | Description |', '|---|---|---|');
for (const g of consts) {
  const sig = sigOf(g);
  const desc = clean(userdoc.methods?.[sig]?.notice) || clean(devdoc.stateVariables?.[g.name]?.details) || clean(devdoc.methods?.[sig]?.details);
  w(`| \`${g.name}()\` | \`${g.outputs.map(o => o.type).join(', ')}\` | ${escapePipes(desc)} |`);
}
w('', '### State lookups', '', '| Getter | Returns | Description |', '|---|---|---|');
for (const g of maps) {
  const sig = sigOf(g);
  const desc = clean(userdoc.methods?.[sig]?.notice) || clean(devdoc.stateVariables?.[g.name]?.details);
  const ret = g.outputs.map(o => `${o.type}${o.name ? ' ' + o.name : ''}`).join(', ');
  w(`| \`${g.name}(${g.inputs.map(i => i.type).join(', ')})\` | \`${ret}\` | ${escapePipes(desc)} |`);
}
w('');

w('## Events', '', '| Event | Parameters | Emitted by |', '|---|---|---|');
for (const e of abiEvents) {
  w(`| <a id="${e.name.toLowerCase()}"></a>\`${e.name}\` | \`${params(e.inputs)}\` | ${(emittedBy.get(e.name) ?? []).map(f => `\`${f}\``).join(', ')} |`);
}
w('');

const rendered = out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
if (process.argv.includes('--check')) {
  const current = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '';
  if (current !== rendered) {
    console.error('docs/CONTRACT_REFERENCE.md is out of date. Run: node tools/gen-contract-reference.mjs');
    process.exit(1);
  }
  console.log('✓ docs/CONTRACT_REFERENCE.md is up to date');
} else {
  fs.writeFileSync(outPath, rendered);
  console.log(`✓ wrote ${path.relative(root, outPath)} (${writeFns.length} functions, ${getters.length} getters, ${abiEvents.length} events)`);
}
