# Credits

## What we cite

The project cites only books, scientific or research articles, and formal standards (W3C, NIST, ISO and the like),
as the owner decided (D-129; `CONTRIBUTING.md`, "What we cite"). An idea met in a software project, its
documentation, a course or other teaching material is rewritten and reinterpreted in our own words and is not
credited. No third-party source code is copied into this repository.

## Works cited

The research articles, standards and public records behind the 1.8.0 design (intent and term taxonomies, hedges and
certainty, superseded figures, claim-level attribution, harm severity, live reliability, model verifiers and
discovery) are named with their dates in `docs/research/TAXONOMY-GROUNDING-RESEARCH.md`. The standards among them:

- W3C, SKOS Simple Knowledge Organization System Reference (Recommendation, 18 August 2009), and the SKOS Primer.
- ISO 25964-1:2011, Thesauri and interoperability with other vocabularies, part 1: thesauri for information
  retrieval.
- ANSI/NISO Z39.19-2005, Guidelines for the construction, format, and management of monolingual controlled
  vocabularies.
- NIST AI 600-1, Artificial Intelligence Risk Management Framework: Generative AI Profile (July 2024).
- ISO/IEC 23894:2023, Information technology, artificial intelligence: guidance on risk management.

The design ideas behind the generative-UI contract are stated in our own words in `docs/GENUI-SYNTHESIS.md` (ids
`GI-nn`). The conversation-design rules are restated in `docs/research/KB-RULES-PUBLIC.md`.

## Lineage

The engine's shape (a public engine with thin private skills, a frozen lock as the only authority, gates in a fixed
order, a uniform exit-code table, negative fixtures, the mutation runner, the blind-spot probe, the release check and
the decision ledger) comes from the owner's own earlier engine, Fidelity-Machine. See `docs/FIDELITY-PRINCIPLES.md`.

## Dependencies (licence notes, not citations)

Generated bots depend on Next.js, React, the Vercel AI SDK, zod and vitest, under their own licences, installed by the
bot's owner. The engine itself has one development dependency, a JSON Schema validator (ajv with ajv-formats), under
its own licence.
