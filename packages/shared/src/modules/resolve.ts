import { CORE_MODULES, MODULE_MAP, type ModuleKey } from './catalog';

/** Every module required (directly or transitively) by `keys`, including `keys` themselves. */
export function withDependencies(keys: readonly ModuleKey[]): Set<ModuleKey> {
  const result = new Set<ModuleKey>();
  const visit = (key: ModuleKey) => {
    if (result.has(key)) return;
    result.add(key);
    MODULE_MAP[key].depends.forEach(visit);
  };
  keys.forEach(visit);
  return result;
}

/**
 * Display order for a workspace: the user's chosen order, core modules first if missing,
 * and any auto-added dependency placed right before the first module that needs it.
 */
export function resolveSelection(selected: readonly ModuleKey[]): {
  modules: ModuleKey[];
  added: ModuleKey[];
} {
  const chosen = [...new Set(selected)];
  const all = withDependencies([...CORE_MODULES, ...chosen]);
  const ordered: ModuleKey[] = [];
  const place = (key: ModuleKey) => {
    if (ordered.includes(key)) return;
    MODULE_MAP[key].depends.forEach(place);
    ordered.push(key);
  };
  CORE_MODULES.forEach(place);
  chosen.forEach(place);
  const added = [...all].filter((k) => !chosen.includes(k) && !CORE_MODULES.includes(k));
  return { modules: ordered, added };
}

/** Topological order (dependencies first) - the order in which install hooks must run. */
export function installOrder(keys: Iterable<ModuleKey>): ModuleKey[] {
  const wanted = new Set(keys);
  const ordered: ModuleKey[] = [];
  const visiting = new Set<ModuleKey>();
  const visit = (key: ModuleKey) => {
    if (ordered.includes(key)) return;
    if (visiting.has(key)) throw new Error(`Circular module dependency at "${key}"`);
    visiting.add(key);
    MODULE_MAP[key].depends.forEach((dep) => wanted.has(dep) && visit(dep));
    visiting.delete(key);
    ordered.push(key);
  };
  wanted.forEach(visit);
  return ordered;
}

/** Installed modules that depend (directly or transitively) on `key`. */
export function dependentsOf(key: ModuleKey, installed: Iterable<ModuleKey>): ModuleKey[] {
  return [...installed].filter((k) => k !== key && withDependencies([k]).has(key));
}
