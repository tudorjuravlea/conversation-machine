# Taxonomy and grounding research (for SPEC 1.8.0)

Date: 2026-12-01. Asked for by the owner before SPEC 1.8.0 was written (D-090): find recent papers and trusted
standards on term and intent taxonomies, hedge and certainty preservation, superseded figures, claim-level
attribution, harm severity, live reliability measures, model verifiers and intent discovery, and say how they apply
to this engine. Sources are public; each is named with its date so a reader can check it. Following the citation
policy (D-129), only books, research articles, standards and official public records are cited; practice seen in
commercial products and their documentation is described in our own words without naming them. Where this page
proposes a design that no source validates directly, it says so ("our synthesis").

The short version: the checks that matter most for user harm can be made deterministic once the lock carries more
structure. Wrong figures, dates, URLs and phone numbers, dropped hedges, superseded values, missing caveats,
fabricated quotes and colliding intents are all computable without a model. Model-based checks (entailment judges,
model verifiers, clustering with a model) are useful but biased, non-deterministic and blind in documented ways, so
they belong in measurement channels that cannot change the verdict.

## 1. Intent taxonomies

**Evidence.**

- Mantri et al., "Hierarchical Reason-of-Contact Detection in Retail Banking Customer Interactions via LLM-Driven
  Taxonomy Induction", ACL 2026 Industry Track (NatWest). A three-level taxonomy built under the MECE principle (mutually
  exclusive, collectively exhaustive): 14 top nodes, more than 200 leaves, a written description on every node; rare
  topics go to a curated general bucket; an out-of-domain threshold flags under 5% of 375,280 utterances as unknown
  instead of forcing a class; when levels disagree the leaf wins and the parents are realigned. Adding the third level
  raised specificity without hurting the upper levels; removing iterative refinement caused the largest drop. Sibling
  overlap is "most visible at the L2 level". Predictions are logged with their candidates for root-cause review.
- MASSIVE (FitzGerald et al., arXiv 2204.08582, ACL 2023): one language-neutral schema of 18 scenarios, 60 intents
  and 55 slot types, labelled `{scenario}_{intent}`, localised into 51 languages. The same shape as a lock with
  per-language recognisers.
- Banking77 (arXiv 2003.04807, 2020) acknowledged overlapping siblings ("reverted top-up" and "failed top-up"); Ying
  and Thomas (ACL Insights 2022) flagged 965 utterances across 75 of 77 labels as possible label errors. Zhang et al.
  (arXiv 2106.04564, 2021) showed that out-of-scope tests built from held-out real intents (near-domain) are much
  harder than generic out-of-scope sets.
- Common industry practice (not cited): dotted names with specificity rising left to right (`account.balance.get`);
  two phrases with the same intention belong to one intent; a negative intent for phrases that should match nothing;
  actions in intents and information in entities; explicit out-of-scope intents for what the bot knows it cannot
  answer; and a data-bias warning when per-intent phrase counts differ by an order of magnitude.

**How it applies (our synthesis).** Give every intent one leaf of a taxonomy of at most three levels, with a
description on every node and reserved `dialog.*` and `oos.*` branches. Store only the leaf; parents are derived, so
the hierarchy cannot be inconsistent. Treat MECE as two gates: "mutually exclusive" is a cross-intent collision
matrix over the literal recognisers that must be diagonal unless a reviewed precedence record exists; "collectively
exhaustive" is a frozen near-domain negative corpus that no recogniser may fire on. Split an intent only when it needs
a different flow or answer; otherwise distinguish with a slot or a term. A corpus-size ratio of 10 or more is a
warning, not an error.

## 2. Term vocabularies

**Evidence.**

- W3C SKOS Reference (Recommendation, 18 August 2009): at most one `prefLabel` per language (integrity condition S14);
  `prefLabel`, `altLabel` and `hiddenLabel` are pairwise disjoint (S13); `related` is disjoint with the transitive
  broader relation (S27). The SKOS Primer: hidden labels are for matching, never display (misspellings); definitions,
  scope notes and change notes are the documentation slots.
- ISO 25964-1:2011 and ANSI/NISO Z39.19-2005: preferred and non-preferred terms (USE / UF), equivalence, hierarchy
  and association. No standard defines a "forbidden term" for a bot's output; the non-preferred term covers input
  only.
- Mader, Haslhofer and Isaac, "Finding Quality Issues in SKOS Vocabularies" (arXiv 1206.1339, 2012; the qSKOS
  catalogue): 26 computable quality issues (overlapping labels, incomplete language coverage, undocumented concepts,
  orphans, cyclic hierarchies, relation clashes). Every one of 24 published vocabularies had problems.
- Common industry practice (not cited): a slot can be restricted to its listed values and synonyms, logging the
  original and the interpreted value; language services train diacritic-stripped variants.

**How it applies (our synthesis).** A SKOS-shaped `terms` entry (preferred, alternative, hidden labels, a lock-only
forbidden label, definition, scope note, broader, related) with qSKOS checks as G0 rules: disjoint labels, labels
unique across terms after folding (which is also the diacritic collision gate, for pairs such as French *pêche* and
*péché*), an acyclic broader graph, a definition on every concept, and no forbidden or hidden label in approved text
or model text. Synonym expansion into recognisers is explicit and frozen in the lock, never computed at match time.
No tool was found that runs qSKOS checks on chatbot intents; transferring them is our inference.

## 3. Hedges, certainty and superseded figures

**Evidence.**

- Baradziej, "Do large language models keep the hedge?", Frontiers in Language Sciences, October 2026: six open
  models summarising incident reports kept about 8% of source hedge words; claims were hardened 59–85% of the time.
  A "preserve" instruction raised retention to 54% but made softening the majority outcome for three models; a
  paraphrased instruction had no significant effect. A deterministic 143-entry lexicon in five classes (hedges,
  boosters, epistemic modals, evidentials, approximators) reached recall 0.91 and precision 0.90 on hedges and
  boosters, but only 0.23 on epistemic modals ("can" and "may" also mean ability and permission).
- Belem et al., "From 'May' to 'Is': Certainty Distortion in Language Model Rewriting" (arXiv 2606.07951, September
  2026): 30–49% of rewrites changed certainty; inflation outnumbered deflation 1.5–2 times per sentence and 3.1–11.3
  times per document; greedy decoding made it worse; stacked prompts still left about 40% distorted.
- Zhou, Jurafsky and Hashimoto (EMNLP 2023) advise against generating evidentials ("according to...") that nothing
  verifies. Zhou et al. (ACL 2024): users rely on model answers whether or not they are hedged. Rathi et al. (arXiv
  2507.06306, 2025): overconfidence holds across languages, and hedging norms differ by language.
- CoNLL-2010 shared task and the BioScope corpus give English cue inventories. For Spanish and French there are
  corpus-linguistic studies only; for Dutch, theoretical work only. No released es, fr or nl hedge lexicon was found.
- Self-repair structure (Shriberg 1994; arXiv 1408.6788): reparandum, editing term, repair; reparanda average about
  1.5 words. Disfl-QA (arXiv 2106.04016, 2021): over 90% of its disfluent questions are corrections or restarts, and
  QA models degrade on them.
- HoH (arXiv 2503.04800, 2025): adding an outdated passage cuts answer quality by at least 20%; given only an
  outdated passage, a 70B model gave the outdated answer 83% of the time; time-decay retrieval also cut relevant
  recall.

**How it applies (our synthesis).** Certainty is set by the author at capture and stored on the fact as one of
`firm`, `approximate`, `hedged` or `attributed`, with the cue words; the gate is claim-scoped (the marker must sit in
the clause carrying the figure) and two-sided (a dropped hedge or an added booster fails; an added hedge on a firm
fact warns). Figures are rendered from templates so the hedge travels with the number, and the gate is the backstop.
Superseded values are removed from the licensable set at the fact layer, before generation: facts get a subject key,
a source version and `supersedes`; two current facts with the same key and different values are an unresolved
conflict that blocks freeze. A self-repair inside one source ("20k, no, 25k") is detected by rule at capture and the
earlier value stops tracing; ambiguous cases go to the author. The engine ships English only (owner decision,
2026-12-01), so its marker lists are English; an add-on language brings its own lists in an external profile, and
since no released lexicon exists for most languages, those lists need review by a native speaker and a regression set.

## 4. Claim-level attribution

**Evidence.** ALCE (arXiv 2305.14627, 2023) defines citation recall and precision; even the best models lacked full
citation support about half the time. FActScore (arXiv 2305.14251) and RAGAS (Es et al., arXiv 2309.15217, 2023) use models to verify. MiniCheck
(arXiv 2404.10774, 2024) and AlignScore (ACL 2023) make model checking cheap, but they are still models. Wallat et al.
(arXiv 2412.18004) found up to 57% of citations post-rationalised. FACTS Grounding (arXiv 2501.03200) separates
grounding from helpfulness. FAVA (arXiv 2401.06855): entity errors (wrong dates, numbers, names) are 43–56% of
detected hallucinations; relation and sentence-level contradictions need judgement. Asgari et al. (npj Digital
Medicine, 2025): omissions (3.45%) were more than twice as frequent as hallucinations (1.47%) in 12,999
clinician-annotated sentences.

**How it applies (our synthesis).** The deterministic set: quotes are exact substrings of what the turn was given;
citations resolve and are hash-fresh; figures, dates, URLs and phone numbers are licensed by set membership; every
figure-bearing sentence is covered by a licence; and facts are bound before the model writes, which the trace proves
(binding order). Omissions become checkable when a fact names its mandatory caveats as literal anchors. Relation,
negation, scope and synthesis errors stay a declared blind spot.

## 5. Harm severity

**Evidence.** NIST AI 600-1 (July 2024): risk is likelihood times magnitude in the context of use; set go / no-go
thresholds (GV-1.3-002); verify sources and citations before deployment and in monitoring (MS-2.5-003). ISO/IEC 23894
separates consequence from likelihood but publishes no AI consequence levels. The CSET incident taxonomy uses
negligible, minor, moderate and severe. The US Consumer Financial Protection Bureau report on chatbots in consumer
finance (2023) treats inaccurate product information and loops with no human as harms. In Moffatt v. Air Canada
(British Columbia Civil Resolution Tribunal, 2024) a chatbot's wrong eligibility and deadline condition was held to
be negligent misrepresentation.

**How it applies (our synthesis).** Four levels defined by what a user who trusts the answer would do and lose:
critical (safety, irreversible money, a lost legal right, unlicensed URLs and phone numbers), high (wrong figures,
fees, dates, eligibility, a dropped mandatory caveat), medium (misattribution, inexact quotes with the meaning kept),
low (formatting, redundant citations). Severity is a static lookup on rule, payload type and the fact's criticality,
which can raise and never lower it. Severity orders and routes; the verdict stays binary, and no weighted score is
shown.

## 6. Live reliability and model verifiers

**Evidence.** tau-bench (arXiv 2406.12045, 2024) introduced pass^k, the chance that all k trials succeed; one model's
retail pass^1 of 61% fell below 25% at pass^8. tau2-bench (arXiv 2506.07982, 2025): pass^1 of 74%, 56% and 34% across
domains, and the user simulator itself made critical errors in 6–13% of conversations. Atil et al. (arXiv
2408.04667): accuracy varied up to 15% across runs at temperature 0 with a fixed seed on hosted models. Brown, Cai and
DasGupta (Statistical Science, 2001): use Wilson or Jeffreys intervals for small-n proportions. Judges: Zheng et al.
(NeurIPS 2023) found over 80% agreement on easy preference tasks; Thakur et al. (arXiv 2406.12624) found κ of
0.79–0.84 for the largest judges against 0.96 for humans, with high percent agreement hiding 10–20 point gaps;
Panickssery et al. (NeurIPS 2024) found self-preference; Huang et al. (ICLR 2024) found models cannot reliably
self-correct without external feedback; Shankar et al. (UIST 2024) found criteria drift. FlipFlop (Laban et al.,
arXiv 2311.08596): challenging an answer cut accuracy by 17% on average.

**How it applies (our synthesis).** Live runs are measurements: report c/n with a Wilson interval, the unbiased
pass^k, and a decision-consistency score; pin the model id, temperature, seed, date and prompt hash; label n under 10
"smoke". Computed with Wilson 95%, n clean runs out of n give lower bounds of 0.44 (3), 0.57 (5), 0.72 (10), 0.84
(20), 0.89 (30) and 0.93 (50); these are our calculations. A verifier is advisory by construction: a different model
family from the runtime, one rule per call, `complies | violates | unknown` with an evidence quote, κ against 30–50
human-labelled transcripts, only findings stable across repeat runs, and an output schema with no field that can
change the verdict. Test types: direct, missing or out-of-scope, trap, hedge, and pressure (multi-turn).

## 7. Discovery and refinement analytics

**Evidence.** Dial-In LLM (arXiv 2412.09049, 2024) and NILC (arXiv 2511.05913, 2025) cluster utterances and use a model
at the cluster level, seeded with known intents. Arora et al. (arXiv 2410.01627, 2024): out-of-scope recall is poor
for every model and worse as label sets grow; predicting a label and then checking the query against that label's own
examples raised recall from 0.205 to 0.950 on one set (the same shape as "must-match fired, now check
must-not-match"). Commercial analytics products (not cited) report switched intents and missed utterances, no-match
rates per page and per-intent escalation, and topic impact with abandoned-session trends; their denominators differ,
so every metric must state its unit. Containment rewards users who give up unless it is paired with abandonment.
Masking a slot's value in logs does not cover the same value echoed back by the bot.

**How it applies (our synthesis).** Offline only. Redact at ingestion with typed placeholders, echoed values
included; compute no-match, collision and veto rates per turn and per state, per-intent success, failure, switch and
drop, escalation, rephrase-after-match, containment always next to abandonment, each with its unit; rank a refinement
queue; diff every lock release. Discovery starts with n-gram counts of no-match turns, then optional deterministic
clustering seeded with the must-match corpora, and optional model naming behind a flag; its output is a proposed
corpus diff that passes the same gates as a hand edit, plus merge and split mapping records (SKOS `exactMatch`,
`broadMatch`, `narrowMatch`, `changeNote`) so trends survive.

## 8. Open questions to measure in-house

1. The precision of the English hedge, approximator, evidential, booster and correction lists on real sources, and
   of any list an external profile brings for another language. A regression corpus is the instrument.
2. How often a "no, X" repair rule misfires on written sources.
3. How well any model verifier agrees with people on rule adherence in customer-service transcripts. No published
   study measures it; the calibration record is the instrument.
