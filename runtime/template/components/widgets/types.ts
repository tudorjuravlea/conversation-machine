// types.ts — what a widget gets: only the server's output (props, resolved accessible name and role, action labels and
// tokens). Never the model's input (SPEC 14.2 step 3).
/** `asks` (1.6.0, D-307): an item ask's message per item id, filled by the server; the click sends it as the visitor's
 *  message (payload `{ item }`), never through the gesture endpoint. */
export type WidgetAction = { id: string; kind: string; label: string; gesture: boolean; token: string; fields?: string[]; asks?: Record<string, string>; button?: string };
export type WidgetModel = {
  instanceId: string;
  component: string;
  kind: string;
  props: Record<string, unknown>;
  a11y: { label: string; role: string; live?: string };
  actions: WidgetAction[];
  inputs?: {
    contact?: { label: string; kind: string };
    /** 1.5.0 (D-068): the contact step: the bot's ask line, one reply bubble per field, the purpose and retention lines. */
    contactStep?: { ask: string; fields: { id: string; kind: string; label: string; placeholder: string }[]; notes: string[] };
  };
};
export type OnAction = (w: WidgetModel, action: WidgetAction, payload: Record<string, unknown>) => void;
/** `retired` (D-325): a card a newer one replaced; only its deciding actions (commit, select, dismiss) go dead, so link-outs,
 *  navigation and item asks on the same card stay live and its content stays readable. */
export type WidgetProps = { w: WidgetModel; disabled: boolean; retired?: boolean; onAction: OnAction };
/** The actions that decide something (D-325). */
export const DECIDES = new Set(['commit', 'select', 'dismiss']);
/** Is this action's control off: the card is busy or used, or it is retired and the action decides. */
export const deadAction = (p: { disabled: boolean; retired?: boolean }, a: { kind: string }): boolean => p.disabled || (p.retired === true && DECIDES.has(a.kind));
/** Does the card still offer a decision: a deciding action, and for a list or chips card at least one item to pick (D-325). */
export const offersDecision = (w: WidgetModel): boolean => {
  if (!w.actions.some((a) => DECIDES.has(a.kind))) return false;
  if (w.kind === 'option_chips') return rows(w.props.options).length > 0;
  if (w.kind === 'choice_list') return rows(Object.entries(w.props).find(([k, v]) => k !== 'lead' && Array.isArray(v))?.[1]).length > 0;
  return true;
};

export const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
/** The landmark role of a widget: an inline card is never a dialog (no focus move, no modality; E3-14). */
export const roleOf = (role: string): string => (role === 'dialog' || role === 'alertdialog' ? 'region' : role);
/** A read-back row's label from its key: `email_masked` -> "Email", `slot_label` -> "Slot", `first_name` -> "First name". */
export const rowLabel = (key: string): string => {
  const s = key.replace(/_(masked|label|id)$/, '').replace(/_/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : key;
};
export const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') as Record<string, unknown>[] : []);
