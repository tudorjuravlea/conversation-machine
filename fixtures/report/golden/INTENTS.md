# Intent report: Report test desk (report-desk)

Judges nothing and changes nothing (SPEC 31.6, D-118). Lock `a68aadc72300c4105c7d10df80ba6069673c1cb34dcfcd5e1606f52f7b7b8069`, version 1.0.0, schema 1.5.0.

## Inputs

- .report/verify.json: used
- .report/collisions.json: used
- analytics: .report/analytics.json (thresholds: no match after 0.2, rephrase 0.15, escalation 0.3)

## Intents

| Intent | Path | Kind | Handler | Provenance | Phrases | Must match | Must not match | Scenarios d/m/t/h/p/u | Goldens | Findings | Collisions | Captured by | Needs refinement |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desk.rooms | desk.rooms | obligation | handoff handoff.offer | default | en 3 | en 5 | en 3 | 0/0/0/0/0/0 | 1 | — | ask_topic (en) | — | collision, high-escalation |
| ask_hours | desk.hours | informational | answer hours | owner | — | — | — | 1/0/0/0/0/0 | 0 | — | — | — | no-golden, missing-test-type:trap, missing-test-type:pressure, legacy-id |
| ask_topic | desk.topic | transactional | flow pick_topic | inferred | en 3 | en 4 | en 4 | 0/0/0/0/0/1 | 0 | CM-LOCK-007 ERROR medium; CM-LOCK-014 WARN low | desk.rooms (en) | desk.rooms (en, 1) | inferred, no-golden, rigid-voice, thin-corpus, collision, open-finding, legacy-id, high-no-match-after, high-rephrase |

## Observed (analytics)

| Intent | Turns | No match after | Rephrase | Escalation | Outcomes s/f/sw/d |
|---|---|---|---|---|---|
| desk.rooms | 6 | 0 | 0 | 0.6 | 5/0/0/0 |
| ask_hours | 10 | 0 | 0.1 | 0 | 7/1/0/0 |
| ask_topic | 12 | 0.25 | 0.25 | 0.1429 | 4/1/1/1 |

## Uses

| Intent | Facts | Approved lines | Components |
|---|---|---|---|
| desk.rooms | — | handoff.offer | — |
| ask_hours | fact.hours | — | — |
| ask_topic | — | ask.topic, answer.topic, closing.done, handoff.offer, handoff.done, handoff.failed | handoff_card |

## Roll-ups

| Path | Level | Intents | Needs refinement |
|---|---|---|---|
| desk | l0 | desk.rooms, ask_hours, ask_topic | inferred, no-golden, rigid-voice, thin-corpus, collision, missing-test-type:trap, missing-test-type:pressure, open-finding, legacy-id, high-no-match-after, high-rephrase, high-escalation |
| desk.rooms | l1 | desk.rooms | collision, high-escalation |
| desk.hours | l1 | ask_hours | no-golden, missing-test-type:trap, missing-test-type:pressure, legacy-id |
| desk.topic | l1 | ask_topic | inferred, no-golden, rigid-voice, thin-corpus, collision, open-finding, legacy-id, high-no-match-after, high-rephrase |
