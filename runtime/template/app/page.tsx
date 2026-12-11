// page.tsx — a server component (SPEC 12.5): it starts the session (turn 0 is built before any user input, with no
// model call; it is stored with the first accepted turn, app/api/chat/route.ts) and hands the conversation view turn 0 as its initial message, the languages and each language's folds.
// A limit error (also the model provider's credit or rate refusal, lib/errors.ts) shows the lock's limit line when it has one.
// An app whose configuration check failed (lib/config-check.ts) starts no session and says it is unavailable.
// Per-answer ratings (D-317): the rating labels go to the view only when the lock opts in and the server has a channel
// (lib/ratings.ts ratingsOffered); the page decides from the server environment and passes no setting to the client.
import { Thread } from '@/components/thread/Thread';
import { serverDeps, sessionSwitches } from '@/lib/server-deps';
import { startSession } from '@/lib/start-session';
import { newSessionStore } from '@/agent/data';
import { detachedDeps, mintSessionId } from '@/lib/session-id';
import { say } from '@/lib/bot';
import { LIMIT_KEY, LIMIT_KEYS, limitText } from '@/lib/limits';
import { ratingLabels, ratingsOffered, type RatingLabels } from '@/lib/ratings';

export const dynamic = 'force-dynamic';

export default function Page() {
  // One line per limit cause, each falling back to the general limit line (D-309).
  const limitLines = (l: string) => Object.fromEntries(Object.keys(LIMIT_KEYS).map((c) => [c, limitText(serverDeps().bot, l, c as keyof typeof LIMIT_KEYS)]).filter(([, t]) => t));
  const deps = serverDeps();
  const lock = deps.bot.lock;
  if (deps.unavailable?.length) {
    return (
      <main className="unavailable">
        <h1>{lock.meta.name}</h1>
        <p role="status">This assistant is not available right now. Please try again later.</p>
      </main>
    );
  }
  // Nothing is stored for a page load (M6-EVAL E6-02): the id is minted and signed (lib/session-id.ts), turn 0 is built
  // on a detached store, and the chat route rebuilds it when the first message of this id is accepted.
  const now = Date.now();
  const sessionId = mintSessionId(deps.secrets.token, now);
  const startedAt = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const { message } = startSession({ ...detachedDeps(deps, newSessionStore(sessionId)), record: undefined }, { sessionId, startedAt, switches: sessionSwitches() });
  const styles = Object.fromEntries(deps.bot.languages.map((l) => [l, { emoji: lock.style.per_language[l].emoji, folds: lock.style.per_language[l].folds ?? [] }]));
  const lang = lock.meta.defaultLanguage;
  const ratings = ratingsOffered(deps.bot, deps.env ?? {})
    ? Object.fromEntries(deps.bot.languages.map((l) => [l, ratingLabels(deps.bot, l)]).filter(([, r]) => r)) as Record<string, RatingLabels>
    : undefined;
  // The optional approved line for a card that a newer one replaced (D-325); a language without it shows no note.
  const supersededLines = Object.fromEntries(deps.bot.languages.map((l) => [l, say(deps.bot, 'label.superseded', l)]).filter(([, t]) => t));
  const superseded = Object.keys(supersededLines).length ? supersededLines : undefined;
  return (
    <Thread
      sessionId={sessionId}
      initial={message}
      languages={deps.bot.languages}
      languageNames={Object.fromEntries(deps.bot.languages.map((l) => [l, new Intl.DisplayNames([l], { type: 'language' }).of(l) ?? l]))}
      language={lang}
      styles={styles}
      languageSelector={(lock.meta as { language_policy?: { reply?: string } }).language_policy?.reply !== 'match_user'}
      ratings={ratings}
      superseded={superseded}
      labels={{ title: lock.meta.name, input: 'Message', send: 'Send', language: 'Language', you: 'You said', assistant: 'Assistant said', error: 'Something went wrong. Please try again.', retry: 'Try again', limited: say(deps.bot, LIMIT_KEY, lang) || 'You have reached the limit for now. Please try again later.', limitedBy: limitLines(lang) }}
    />
  );
}
