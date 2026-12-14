import { DEFAULT_INDUSTRY, INDUSTRIES, resolveSelection, setupSchema, type ModuleKey } from '@oboo/shared';

/** The kind of business and the apps picked so far. */
export interface Choice {
  industry: string;
  modules: ModuleKey[];
}

const KEY = 'oboo.start';
const choiceSchema = setupSchema.pick({ industry: true, modules: true });

export const startingSet = (industry: string): Choice => ({
  industry,
  modules: resolveSelection(INDUSTRIES.find(({ key }) => key === industry)?.modules ?? []).modules,
});

/** Kept for this tab only, so a refresh or signing in halfway doesn't lose it. Never holds form details. */
function saved(): Choice | undefined {
  try {
    const choice = choiceSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? 'null')).data;
    return choice && { ...choice, modules: resolveSelection(choice.modules).modules };
  } catch {
    return undefined; // storage is switched off
  }
}

export function saveChoice(choice: Choice | null) {
  try {
    if (choice) sessionStorage.setItem(KEY, JSON.stringify(choice));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage is switched off or full. The choice still lives on the page.
  }
}

/** What to begin with. `asked` is the kind of business picked on the homepage, if any. */
export function firstChoice(asked: string | null): Choice {
  const before = saved();
  const known = INDUSTRIES.some(({ key }) => key === asked);
  if (before && (!known || before.industry === asked)) return before;
  return startingSet(known ? asked! : DEFAULT_INDUSTRY);
}
