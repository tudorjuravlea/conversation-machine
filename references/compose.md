# Compose mode: adding a flow, an intent or a component

Compose happens at design time (SPEC 8). The agent builds a new flow only from parts the lock already holds.

## What may be used

Existing node kinds (`ask`, `tool`, `confirm`, `handoff`, `end` ...), approved content keys, slots, tools,
components and commitments. Nothing else. A part the flow needs that the lock does not hold is a capture gap.

## Order

1. Emit `<spec_adherence>` naming the intent, every node, the tools and components with the states they are allowed
   in, the approved keys per language, the facts and the banned sweep.
2. Write the G4 scenario first (`scenarios/<id>.json`): the happy path, a refusal, a repair and a hand-off where they
   apply. Run `cm replay --bot <dir> --scenario <id>` and see it fail for the right reason.
3. Add the intent and the flow to the lock. A new flow from existing parts is a **minor** change. New approved
   content makes it **major** and needs the owner.
4. `cm freeze`, `cm derive`, `cm generate`, `npm ci` in `app/`, then `cm verify`.

## What holds at runtime

The flow plays in **reproduce** mode: node order, approved lines, slots, tools, components and commitments exactly as
locked. Only `voice: model` leads vary, written under a forced single tool, and a lead with a figure, a link or a
completion claim is rejected and falls back to the node's approved line. A commitment happens only on the person's
gesture, after the read-back.

## Never

Loosen a cap, remove a banned entry, add a link, or edit an existing scenario's `expect` block to make the new flow
pass. Each needs an owner decision.
