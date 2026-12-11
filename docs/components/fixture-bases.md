# Fixture bases (PLAN step 13a)

Folders: `fixtures/lock/minimal/` (en, the G0 base), `examples/makerspace/` (G1, G2, G3 base) and
`fixtures/bases/features/`, built by `fixtures/bases/build.mjs`.

The features base is the makerspace desk with every 1.3.0 field: `match_user` with a detection corpus,
`redact_shapes`, a `listen` slot feeding hand-off `context`, an enum switch with `switch_cases`, a trigger case and a
fact variant group, an internal fact, a source-rule conflict and a fact card bound to a tagged subset. Its four clean
transcripts (`ft-enrol-en`, `ft-break-en`, `ft-lang-es`, `ft-card-en`) pass G2 and G3 (`fixtures/bases/bases.test.mjs`).
G2 and G3 fixtures on it name its lock by a relative path (D-039, D-041).

## 1.4.0 (PLAN step 35)

`fixtures/bases/makerspace-1.3/` is the pre-1.4.0 makerspace (lock 2.0.1, schema 1.0.0, its four clean transcripts,
sources, interview, derived files and seed), frozen when the example moved to schema 1.2.0 and four languages. The
one-rule G1, G2 and G3 fixtures and the evaluation tests that plant faults by turn index are judged on it; the
`fixtures/transcript` and `fixtures/ui` manifests name it in `lock`. Decision D-065.
