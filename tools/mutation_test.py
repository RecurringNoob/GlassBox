#!/usr/bin/env python3
"""Mutation testing for CampaignManager.sol.

Re-introduces one bug at a time and runs the Foundry suite. A mutant is KILLED if any test fails and
SURVIVED if every test still passes, which would mean a hole in the tests.

    python3 tools/mutation_test.py                        # all mutants
    python3 tools/mutation_test.py 1 4 7                  # a subset, by id
    FORGE_ARGS="--offline --use /path/to/solc" python3 tools/mutation_test.py

Exit status is non-zero if any mutant survives or any mutation target is stale. The original file is always restored.
"""
import os
import shlex
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "contracts/contracts/CampaignManager.sol"

# (id, what the bug would be, exact text to replace, replacement)
MUTANTS = [
    (1, "Withdrawn funds not subtracted from available funds (the original rug-pull)",
        " - campaignWithdrawn[_campaignId]\n", "\n"),
    (2, "Quorum miss does not return the NGO's collateral (stranded ETH)",
        "            stakes[ngo] += stake;\n            emit ProposalExpired", "            emit ProposalExpired"),
    (3, "Forfeited challenger stake dropped on approval (stranded ETH)",
        "stakes[ngo] += stake + challengerStake;", "stakes[ngo] += stake;"),
    (4, "Unchallenged slash not returned to the pool (stranded ETH)",
        "campaignSlashed[campaignId] += stake;", ""),
    (5, "Vote cap in the wrong units (the original wei bug)",
        "MAX_VOTING_POWER = 10 * VOTE_SCALE;", "MAX_VOTING_POWER = 10;"),
    (6, "NGO may vote on its own proposal",
        'require(msg.sender != campaigns[p.campaignId].ngo, "NGO cannot vote on its own proposal");', ""),
    (7, "Votes can be bought after a proposal is created",
        'require(lastDonationAt[p.campaignId][msg.sender] < p.createdAt, "Donated after proposal was created");', ""),
    (8, "Reservation not released on settlement (locks the pool)",
        "campaignReserved[campaignId] -= p.amount;", ""),
    (9, "Executed flag never set (proposals can be settled repeatedly)",
        "p.executed = true;", ""),
    (10, "Challenge stake requirement removed (1-wei challenges)",
         'require(msg.value >= p.stakeAmount, "Challenge stake too low");', ""),
    (11, "A tie counts as approval (yes >= no)",
         "} else if (p.yesVotes > p.noVotes) {", "} else if (p.yesVotes >= p.noVotes) {"),
    (12, "A failed payout reverts instead of falling back to pull-payment",
         "pendingWithdrawals[_to] += _amount;", 'revert("send failed");'),
    (13, "Quorum off by one at the boundary (< becomes <=)",
         "if (p.yesVotes + p.noVotes < quorum) {", "if (p.yesVotes + p.noVotes <= quorum) {"),
    (14, "Challenge window one second too short (<= becomes <)",
         "block.timestamp <= p.createdAt + challengeWindow", "block.timestamp < p.createdAt + challengeWindow"),
    (15, "Voting stays open at the deadline (< becomes <=)",
         'require(block.timestamp < p.deadline, "Voting period has ended");',
         'require(block.timestamp <= p.deadline, "Voting period has ended");'),
    (16, "Settlement only allowed after the deadline (>= becomes >)",
         'require(block.timestamp >= p.deadline, "Voting period has not ended yet");',
         'require(block.timestamp > p.deadline, "Voting period has not ended yet");'),
    (17, "Whale cap removed from voting power",
         "if (power > MAX_VOTING_POWER) power = MAX_VOTING_POWER;", ""),
]


def run_tests(log_path: Path) -> subprocess.CompletedProcess:
    cmd = ["forge", "test", *shlex.split(os.environ.get("FORGE_ARGS", ""))]
    with open(log_path, "w") as log:
        return subprocess.run(cmd, cwd=ROOT / "contracts", stdout=log, stderr=subprocess.STDOUT)


def main() -> int:
    wanted = {int(a) for a in sys.argv[1:]}
    original = SRC.read_text()
    killed, survived, invalid = 0, 0, 0
    print(f"{'ID':<4} {'RESULT':<10} MUTANT")
    try:
        for mid, desc, old, new in MUTANTS:
            if wanted and mid not in wanted:
                continue
            if old not in original:
                print(f"{mid:<4} {'STALE':<10} {desc}  (target text not found; update tools/mutation_test.py)")
                invalid += 1
                continue
            SRC.write_text(original.replace(old, new, 1))
            log = Path(f"/tmp/mutation-{mid}.log")
            result = run_tests(log)
            text = log.read_text()
            if result.returncode == 0:
                print(f"{mid:<4} {'SURVIVED':<10} {desc}")
                survived += 1
            elif "Compiler run failed" in text or "Error (" in text:
                print(f"{mid:<4} {'NOCOMPILE':<10} {desc}  (not a valid mutant)")
                invalid += 1
            else:
                print(f"{mid:<4} {'killed':<10} {desc}")
                killed += 1
    finally:
        SRC.write_text(original)
    print(f"\nkilled: {killed}   survived: {survived}   stale/invalid: {invalid}")
    return 0 if survived == 0 and invalid == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
