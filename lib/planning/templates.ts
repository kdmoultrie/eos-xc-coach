// EEF-008.5 06.13 Program Templates (VR-092–VR-095). A template is a governed copy of an authorized
// workout, practice, week, block or season. Templates follow the shared lifecycle, so an authorized
// template version never changes; “Use template” starts a new draft record from it.
import type { ContentOf, RecordKind } from './lifecycle';
import type { Block } from './season';
import { addDays } from './week';
import type { Issue } from './workout';

export type TemplateCategory = 'workout' | 'practice' | 'week' | 'block' | 'season';
export const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  'season',
  'block',
  'week',
  'practice',
  'workout',
];

export interface Template<C extends TemplateCategory = TemplateCategory> {
  readonly name: string;
  readonly description: string;
  readonly category: C;
  /** Who it suits, e.g. “Girls G3” or “All groups”. */
  readonly appliesTo: string;
  /** The authorized record version it was made from. */
  readonly source: { readonly recordId: string; readonly version: number };
  readonly content: ContentOf[C];
}

const issue = (level: Issue['level'], code: string, message: string, path: string): Issue => ({
  level,
  code,
  message,
  path,
});

/** Template rules; `rulesFor` is the lifecycle's per-kind rules (passed in to avoid an import cycle). */
export function validateTemplate(
  t: Template,
  rulesFor: (kind: RecordKind, content: ContentOf[RecordKind]) => Issue[],
): Issue[] {
  const out: Issue[] = [];
  if (!t.name.trim()) out.push(issue('error', 'title.empty', 'Name the template.', 'name'));
  if (!t.source.recordId)
    out.push(issue('error', 'template.source', 'A template comes from a saved record.', 'source'));
  if (rulesFor(t.category, t.content).some((i) => i.level === 'error'))
    out.push(issue('error', 'template.content', 'The template’s content breaks its own rules.', 'content'));
  if (!t.description.trim())
    out.push(issue('warning', 'template.description', 'Describe when to use the template.', 'description'));
  return out;
}

export interface UseOptions {
  /** Week: its Monday. Practice: its date. Block: its first Monday. */
  readonly date?: string;
  /** Block: the season and phase it goes into. */
  readonly seasonId?: string;
  readonly phaseId?: string;
}

/**
 * Content for a new draft made from a template. Links that only make sense for the original (a week's
 * practices) are cleared; dates move to the ones given.
 */
export function useTemplate<C extends TemplateCategory>(t: Template<C>, o: UseOptions = {}): ContentOf[C] {
  const c = JSON.parse(JSON.stringify(t.content)) as ContentOf[TemplateCategory];
  switch (t.category) {
    case 'week': {
      const w = c as ContentOf['week'];
      return {
        ...w,
        title: `${w.title} (from template)`,
        weekStart: o.date ?? w.weekStart,
        days: w.days.map((d) => ({ ...d, practiceId: null })),
      } as unknown as ContentOf[C];
    }
    case 'practice': {
      const p = c as ContentOf['practice'];
      return { ...p, date: o.date ?? p.date } as unknown as ContentOf[C];
    }
    case 'block': {
      const b = c as Block;
      const start = o.date ?? b.start;
      const span = Math.round(
        (new Date(`${b.end}T12:00:00Z`).getTime() - new Date(`${b.start}T12:00:00Z`).getTime()) / 86_400_000,
      );
      return {
        ...b,
        seasonId: o.seasonId ?? b.seasonId,
        phaseId: o.phaseId ?? b.phaseId,
        start,
        end: addDays(start, span),
      } as unknown as ContentOf[C];
    }
    default:
      return c as unknown as ContentOf[C];
  }
}
