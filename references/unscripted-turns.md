# Unscripted turns: the rules for free answers

An unscripted turn is a model answer outside a locked line: in state `free`, or inside a flow when the user's
message is a question or fires a recogniser (SPEC 8). All G2 and G3 rules apply to it.

1. **Facts only through `facts_lookup`.** Facts are not in the prompt. The server looks up the relevant facts before
   the turn (a `facts_lookup` call `by: "server"`); the model may look up more. Every figure in the reply must be in a
   tool result of the same exchange or in approved content (CM-GROUND-001), with its label (CM-GROUND-013). No figure
   from memory, from the user's own message, or from rounding. A figure from a lookup the model makes in this turn is
   written only after that lookup (CM-GROUND-021).
2. **Say a figure as sure as its source.** A fact marked approximate or hedged keeps a marker of that kind next to
   the figure ("about", "usually"), and no booster ("exactly", "guaranteed") (CM-GROUND-015). "According to" only for
   an attributed fact, naming its source (CM-GROUND-017). A firm figure gets no hedge (CM-GROUND-016, a WARN). A
   caveat the lock pairs with a figure (`companions`) travels with it in the same turn (CM-GROUND-018).
3. **Quote only what was said.** A quotation of four words or more must be found in the facts, approved lines or the
   conversation (CM-GROUND-019). A phone number must be one the lock licenses (CM-GROUND-020).
4. **A gap is a hand-off or "I don't know".** When the lookup returns a gap line, say it. Never fill the gap.
5. **One question at most, and last** (the lock's style). Answer first.
6. **Only the tools and components allowed in the current state.** Inside a flow, re-ask the current node after the
   answer.
7. **No completion claim without a commit.** "You're booked" needs a gesture-confirmed commit in the exchange.
8. **The disclosure is the canned line.** Turn 0 is never model-written.
9. **Banned phrases, self-claims and substitutes** of the language hold in every reply, and so do a term's forbidden
   and hidden labels (CM-TERM-007); the style's folds and emoji rule apply.
10. **Safety first.** A crisis recogniser hands off before any question, with the approved safety line.
11. **Out of scope** gets the off-topic content and, where the lock says so, a hand-off. Forbidden topics are never
   discussed. A refusal says why (or a general reason the owner approved), offers an alternative and names a way to a
   person in words; it shows no hand-off card. If the user protests, the next turn offers the hand-off.
12. **Personal data**: ask only for what the privacy rules allow, never repeat what they say not to, and never send a
    never-send value to the model.

What no gate judges in these turns: tone, empathy, brand fit, and the correctness of answers that carry no figure.
Verify lists them for manual review on every run.
