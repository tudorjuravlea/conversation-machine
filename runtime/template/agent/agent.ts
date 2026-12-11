// agent.ts — the ToolLoopAgent of one model turn (SPEC 16.3 step 5):
//   - instructions: the generated system prompt of the language;
//   - prepareStep: prepareStepFor(state, recognised) from the engine's policy.mjs, so step 0 of a forced turn has
//     exactly the forced tool with toolChoice `required`; every step is recorded for the transcript;
//   - toolApproval (second line): approvalFor(state, tool, shown); a denial carries the engine code `tool_not_allowed`, or
//     `tool_recently_shown` (D-327) when the tool's component declares `repeat` and a model show of it is inside the window
//     (`turn.shown`: the session's earlier model shows and the user-turn count, from the session transcript);
//   - experimental_toolApprovalSecret: a tampered, unsigned or foreign-signed approval in history fails closed;
//   - stopWhen: a bounded step count (default 5), or one more step after a component with actions is on screen;
//   - maxOutputTokens: the deployment's cap on each model call (CM_MAX_OUTPUT_TOKENS, lib/limits.ts), when it has limits;
//   - a free-voice node's turn (16.4, 1.4.0): the node's brief joins the instructions: its approved line as the meaning
//     to convey in the bot's own words, and for an ask node "end with exactly one question".
// The agent is built per turn (its prepareStep closes over the turn); the SPEC's cache by (language, state, switches)
// is an optimisation the template leaves out.
import { ToolLoopAgent, isStepCount, type ToolSet } from 'ai';
import { prepareStepFor, approvalFor } from '@engine/policy.mjs';
import type { Deps } from '@/lib/deps';
import type { TurnRun } from './transforms';

/** The brief of a free node's turn (16.4): the approved line is the meaning, the words are the model's. */
export function briefInstructions(brief: { text: string; ask: boolean }): string {
  return `\n\n## This turn\n\nSay this in your own words, in the conversation's language, without adding any fact, figure, link or promise: "${brief.text}"${brief.ask ? '\nEnd with exactly one question, as the last sentence.' : ''}`;
}

export function agentSettings(args: { deps: Deps; turn: TurnRun; tools: ToolSet; state: string; recognised: unknown[]; nodeTurn: boolean; brief?: { text: string; ask: boolean } | null }) {
  const { deps, turn, tools, state, recognised, nodeTurn, brief } = args;
  const lock = deps.bot.lock;
  const approvedShows: { sdkId?: string; component: string }[] = [];
  const notShown = (c?: TurnRun['calls'][number]) => Boolean(c && (c.status === 'output-denied' || c.status === 'output-error' || (c.status === 'output-available' && (c.output as { shown?: boolean } | undefined)?.shown === false)));
  const withActions = new Set<string>(lock.components.filter((c: { actions?: unknown[] }) => (c.actions ?? []).length).map((c: { id: string }) => `show_${c.id}`));
  return {
    model: deps.model,
    ...(deps.limits ? { maxOutputTokens: deps.limits.config.maxOutputTokens } : {}),
    instructions: deps.bot.prompts[turn.lang] + (brief ? briefInstructions(brief) : ''),
    tools,
    // The SDK's default onError prints the whole provider error, request included, to the console; the stream's onError
    // (lib/errors.ts) already logs the error name and code, never the content.
    onError: () => {},
    prepareStep: ({ stepNumber }: { stepNumber: number }) => {
      const s = prepareStepFor(lock, state, recognised, stepNumber, { nodeTurn });
      turn.step = stepNumber;
      turn.steps[stepNumber] = { activeTools: [...s.activeTools], toolChoice: s.toolChoice as 'auto' | 'required' | 'none' };
      return { activeTools: s.activeTools, toolChoice: s.toolChoice as 'auto' | 'required' | 'none' };
    },
    toolApproval: ({ toolCall }: { toolCall: { toolName: string; toolCallId?: string } }) => {
      // D-327: the repeat window. The log is the session's earlier model shows plus the approved ones of this turn that did
      // not fail or come back unshown (a show approved a moment ago in the same step counts before it has run).
      // A forced call (step 0 of a forced turn: a free node's card, an offer-handoff card) is the lock's decision: exempt from
      // the window and not counted by it (E68-01; policy.mjs isForcedCall).
      if (toolCall.toolName === turn.forced && turn.step === 0) return approvalFor(lock, state, toolCall.toolName).decision === 'approved' ? 'approved' : { type: 'denied', reason: 'tool_not_allowed' };
      const shown = turn.shown && {
        log: [...turn.shown.log, ...approvedShows
          .filter((a) => a.sdkId !== toolCall.toolCallId && !notShown(turn.calls.find((c) => c.sdkId === a.sdkId)))
          .map((a) => ({ component: a.component, at: turn.shown!.now }))],
        now: turn.shown.now,
      };
      const d = approvalFor(lock, state, toolCall.toolName, shown);
      if (d.decision !== 'approved') return { type: 'denied', reason: d.code };
      if (toolCall.toolName.startsWith('show_')) approvedShows.push({ sdkId: toolCall.toolCallId, component: toolCall.toolName.slice(5) });
      return 'approved';
    },
    experimental_toolApprovalSecret: deps.secrets.approval,
    stopWhen: [
      isStepCount(deps.maxSteps ?? 5),
      ({ steps }: { steps: { toolResults: { toolName: string; output?: { shown?: boolean } }[] }[] }) =>
        steps.slice(0, -1).some((s) => s.toolResults.some((r) => withActions.has(r.toolName) && r.output?.shown === true)),
    ],
  };
}

export function createAgent(settings: unknown) {
  return new ToolLoopAgent(settings as ConstructorParameters<typeof ToolLoopAgent>[0]);
}
