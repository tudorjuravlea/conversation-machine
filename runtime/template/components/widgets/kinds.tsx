// kinds.tsx — the renderer of each component kind: one renderer per component kind (SPEC 14.1). A kind not listed renders
// nothing.
import type { ComponentType } from 'react';
import type { WidgetProps } from './types';
import { OptionChips } from './OptionChips';
import { ChoiceList } from './ChoiceList';
import { FactCard } from './FactCard';
import { ConfirmCard } from './ConfirmCard';
import { HandoffCard } from './HandoffCard';
import { ProfileCard, CoverCard, ChecklistCard, CommunityCard, CalendarCard, KanbanCard } from './Cards';
import { CoverCarousel } from './CoverCarousel';

export const KINDS: Record<string, ComponentType<WidgetProps>> = {
  option_chips: OptionChips,
  choice_list: ChoiceList,
  fact_card: FactCard,
  confirm_card: ConfirmCard,
  handoff_card: HandoffCard,
  profile_card: ProfileCard,
  cover_card: CoverCard,
  checklist_card: ChecklistCard,
  community_card: CommunityCard,
  calendar_card: CalendarCard,
  kanban_card: KanbanCard,
  cover_carousel: CoverCarousel,
};
