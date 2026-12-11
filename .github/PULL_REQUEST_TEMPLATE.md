## What this changes

<!-- One or two sentences. Link the issue it closes. -->

## Checklist

- [ ] `CONTRACT.md` changed first, if behaviour, a verb, a flag, an exit code or a rule count changed (`node bin/cm.mjs contract-guard` passes)
- [ ] A new or changed rule has its registry row, its SPEC appendix A row and a one-fault negative fixture (`node bin/cm.mjs negatives` passes)
- [ ] `npm test` passes, and `cd runtime/template && npx vitest run` passes if the template changed
- [ ] `node bin/cm.mjs mutate` passes if a G0, G2 or G3 rule changed
- [ ] `node bin/cm.mjs verify --bot examples/makerspace` exits 0, and the twin still gives exactly its 18 faults
- [ ] `node bin/cm.mjs release-check --ban-file <a file outside the repository>` exits 0
- [ ] A decision the SPEC does not make is in `docs/DECISIONS.md`; a failure worth remembering is in `docs/FAILURES.md`
- [ ] No client, brand or people names, no private paths, no real conversations
