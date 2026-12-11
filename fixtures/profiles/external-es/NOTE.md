# External-profile bot: en and es

The engine ships one built-in text profile, `en` (D-091, PLAN step 41). This bot proves that another language still
works as an external profile (SPEC 13.6): it is the features base as it stood before step 41 (en and es,
`reply: match_user`), with `meta.profiles_path: "profiles"` and the former built-in Spanish profile turned into
`profiles/es.json` and `profiles/es.corpus.json` (shapes named `engine:email` and `engine:phone`, and a `prompt` block
for the system prompt's guidance lines). `cm freeze` recorded both hashes in `meta.profiles`.

- `cm profile-check --profile fixtures/profiles/external-es/profiles/es.json` exits 0;
- `cm lint --bot fixtures/profiles/external-es --transcripts 'transcripts/*.json'` exits 0 (G0, then G2 on
  `ft-lang-es`, where the user writes Spanish and the language changes by detection);
- `fixtures/profiles/external-es.test.mjs` also derives it, and the template tests generate and run it.

The fixtures that need two languages are built on it: `fixtures/lock/CM-LOCK-030` and
`fixtures/transcript/CM-PERSONA-007`. Change it only through `cm freeze`; an edit to either profile file is a major
lock change (CM-LOCK-003). It carries the marker lists, quotes and stop words of SPEC 31.2 and their corpus (PLAN step 43),
and the four 1.8.0 prompt lines (`figureDisplay`, `traits`, `tone`, `moment`; PLAN step 47).
