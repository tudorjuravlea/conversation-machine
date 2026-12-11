# Philosophy

## Eternal logic, ephemeral output

A phoenix burns and rises again from its ashes. The bird is new each time. What makes it the same bird does not burn.

Conversation Machine treats a chatbot the same way. Two kinds of thing live in a bot folder:

- **The logic.** The lock, the owner interview, the captured sources and the decisions. They say what is true, what
  may be said, what happens next and what needs a person. They change slowly, on purpose, through `cm freeze`, with a
  change class and a lineage entry. They are never regenerated. Each bot's `REGENERATE.md` marks them NOT
  REGENERABLE.
- **The output.** Everything in `derived/` and `app/`: the system prompts, the schemas, the generated app, and every
  word the model writes at run time. All of it can be burned and rebuilt. `cm derive` and `cm generate` produce it
  again byte for byte, and G1 checks that nobody edited it in between.

The model's prose is the most ephemeral output of all. It is different every time, and that is fine, as long as it
stays inside what the logic allows. So the design never tries to make the prose permanent. It makes the logic
permanent and checks the prose against it.

This is why a change to a prompt is made in the lock, not in the prompt. A fix made in the output is lost the next
time the output is rebuilt. A fix made in the logic survives every rebuild.

## The lock is the product, the gates are the proof

The valuable thing an owner hands over is not a chatbot. It is a set of agreements: these are our prices, this is the
disclosure legal approved, this is how a booking works, this is when a person takes over. The lock is where those
agreements are written down in a form code can read. Everything the machine produces is derived from it.

A lock on its own is only a promise. The gates turn it into evidence:

- G0 checks that the agreements are consistent with each other and traceable to their sources.
- G1 checks that what was derived from them was not changed by hand.
- G2 and G3 check that a conversation and its widgets kept them.
- G4 checks that the runtime's rules enforce them, under scripted pressure and under the engine's own attacks.

Each gate must be able to fail. Every rule has a fixture with one planted fault that fires it, and planted breaks in
the gate code must make the tests fail. A gate that has never been red proves nothing.

## The model narrates, the rules decide

Language models are good at words and unreliable at facts, counting and keeping promises. So the machine gives them
the words and keeps the rest:

- No figure from model tokens. A price, a date or a time the user sees comes from a tool result or from approved
  content.
- Only a user gesture commits. The model has no write tools.
- A rule the model is only asked to follow is a wish. Anything that must hold every time is code, and a test pins it.
- Escalating to a human is success. An unknown fact becomes a hand-off, never a guess.

## Deterministic, so it can be trusted

No gate calls a model. A model judge can give another verdict tomorrow, and nobody can say why. The gates give the same
verdict on the same input, with a rule id, a file and a turn. When a rule cannot be written down as code, the machine
does not guess at it. It lists it for a person to review.

## Honest blind spots

A gate that claims more than it checks is worse than no gate, because it turns a real fault into a green tick. So the
machine is loud about what it does not know:

- A gate that did not run shows `--` and says why. "Inconclusive" is never a pass.
- A SKIP names each thing that was not checked, so silence never reads as clean.
- Every verify report lists what no gate judged: tone, empathy, brand fit, the truth of backend data, whether a
  person really approved anything.
- The blind-spot catalogue pins faults the engine is **known to miss**, and a test asserts that they are still
  missed. If a gate starts catching one, the catalogue must be updated, so the documentation can never claim coverage
  the code does not have.

The full list is in [BLIND-SPOTS.md](BLIND-SPOTS.md). Read it before you trust a green run with something that
matters. Green means the bot kept every agreement the gates can check. It does not mean the bot is good. That part is
still a person's job, and the machine tells you exactly where.
