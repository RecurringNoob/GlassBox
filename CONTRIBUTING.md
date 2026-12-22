# Contributing

Thanks for taking an interest. This project moves money rules into code, so changes to the contract are held to a high bar.

## Setup

```bash
git clone --recurse-submodules https://github.com/RecurringNoob/GlassBox.git
cd GlassBox
```

Prerequisites and how to run everything are in the [Getting started guide](docs/GETTING_STARTED.md).

## Before you open a pull request

Run what CI runs:

```bash
# contracts
cd contracts
forge fmt --check && forge test

# frontend
cd ../frontend && npm ci && npm run lint && npm run build

# backend
cd ../backend && npm ci && npm run typecheck && npm test && npm run build

# ABIs and docs (after `forge build` in contracts/)
cd .. && node frontend/scripts/check-abi.mjs frontend/src/config/contract.ts backend/src/abi.ts
node tools/gen-contract-reference.mjs --check
node tools/check-links.mjs
```

## Changing the contract

1. **Write the failing test first.** A bug fix needs a regression test that fails without the fix.
2. **Keep the invariants.** `test/Invariants.t.sol` must pass. If you add a new place ETH can sit or move, the
   `invariant_balanceEqualsLiabilities` accounting must account for it.
3. **Document it with NatSpec.** Every external function needs `@notice` and `@param` / `@return` tags; the contract reference
   is generated from them.
4. **Regenerate the reference:** `forge build && node tools/gen-contract-reference.mjs`, and commit `docs/CONTRACT_REFERENCE.md`.
   A new external function must also be added to the `GROUPS` list in `tools/gen-contract-reference.mjs`; the script fails
   loudly if you forget.
5. **Update the frontend and backend ABIs** (`frontend/src/config/contract.ts`, `backend/src/abi.ts`). `check-abi.mjs` fails if
   they drift.
6. **Run mutation testing** (`python3 tools/mutation_test.py`) if you changed logic. If a mutant is reported `STALE`, the code it
   targets moved: update its target text in the script.

## Tools

| Tool | Purpose |
|---|---|
| [`tools/gen-contract-reference.mjs`](tools/gen-contract-reference.mjs) | generates `docs/CONTRACT_REFERENCE.md`; `--check` fails if it is stale |
| [`tools/mutation_test.py`](tools/mutation_test.py) | re-introduces known bugs and checks the tests catch each one |
| [`tools/check-links.mjs`](tools/check-links.mjs) | checks relative links and anchors in all Markdown |
| [`frontend/scripts/check-abi.mjs`](frontend/scripts/check-abi.mjs) | checks the hand-written ABIs against the compiled contract |

## Documentation

- Don't hand-edit `docs/CONTRACT_REFERENCE.md`; it is generated.
- Keep numbers in the docs verifiable: if you quote a test count or coverage figure, it should come from a command in
  [Testing](docs/TESTING.md).
- Don't claim more than the code does. Limitations belong in [Security](docs/SECURITY.md).

## Reporting a vulnerability

Please don't open a public issue for a security problem. Contact the maintainers privately first. This is a portfolio
project with no bug bounty, but reports are welcome.

## Commit messages

Short imperative subject (`contracts: fix ...`, `docs: add ...`), then a body explaining *why* when it isn't obvious.
