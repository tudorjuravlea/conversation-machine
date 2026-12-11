# Decisions: Example Makerspace membership desk

The bot's decision ledger, mirrored by `decisions[]` in the lock. The makerspace and its owner are fictional
(SPEC 22). Entries are deprecated, never deleted.

| Id | Date | Scope | Decision | Status | By |
|---|---|---|---|---|---|
| DEC-001 | 2026-12-01 | scope | The desk answers membership, visits and safety inductions, and books inductions; storage, cancellations and unknowns go to the desk. | approved | owner |
| DEC-002 | 2026-12-01 | languages | English and Spanish, informal address, English by default. | deprecated (DEC-006) | owner |
| DEC-003 | 2026-12-01 | facts | Induction length is 90 minutes (website) not 60 (2025 flyer). | approved | owner |
| DEC-004 | 2026-12-01 | commitments | Bookings and hand-offs happen only through a button the person presses, after a read-back. | approved | owner |
| DEC-005 | 2026-12-01 | privacy | First name and email are asked only to book, kept with the booking record, never sent to the model; the email is repeated only masked. | approved | owner |
| DEC-006 | 2026-12-01 | languages | English, Spanish, French and Dutch; informal address in English, Spanish and Dutch, formal in French; English by default. Supersedes DEC-002. | deprecated (DEC-011) | owner |
| DEC-007 | 2026-12-01 | voice | Free voice by default; the booking keeps approved wording where it asks for the first name and the email and where it reads the booking back, the no-slots line before the hand-off is approved, and the anonymous feedback flow keeps approved wording throughout. | approved | owner |
| DEC-008 | 2026-12-01 | feedback | Anonymous feedback is passed on only after the person taps a choice under their own quoted words; a name is attached only when they type it. | approved | owner |
| DEC-009 | 2026-12-01 | handoff | A hand-off carries a brief: the intents, what stayed unanswered, an AI summary the person can untick, quotes they tick, and an email only if they type it on the card. | approved | owner |
| DEC-010 | 2026-12-01 | records | The workshop lead and the desk volunteer agreed to have their names, roles and short bios shown on profile cards (the people are fictional, SPEC 22). | approved | owner |
| DEC-011 | 2026-12-01 | languages | English only, informal address (engine D-091, PLAN step 41). Supersedes DEC-006. | approved | owner |
