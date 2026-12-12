export const ALL_MODULE_KEYS = [
  'dashboard',
  'inbox',
  'focus',
  'goals',
  'tasks',
  'habits',
  'finance',
  'health',
  'journal',
  'review',
  'insights',
  'devops',
  'documents',
] as const;

export type ModuleKey = (typeof ALL_MODULE_KEYS)[number];

const PATH_MODULE_MAP: Array<[string, ModuleKey]> = [
  ['/dashboard', 'dashboard'],
  ['/life-score', 'dashboard'],
  ['/agenda', 'dashboard'],
  ['/inbox', 'inbox'],
  ['/focus', 'focus'],
  ['/goals', 'goals'],
  ['/milestones', 'goals'],
  ['/tasks', 'tasks'],
  ['/habits', 'habits'],
  ['/accounts', 'finance'],
  ['/categories', 'finance'],
  ['/transactions', 'finance'],
  ['/budgets', 'finance'],
  ['/finance', 'finance'],
  ['/health', 'health'],
  ['/journal', 'journal'],
  ['/reviews', 'review'],
  ['/insights', 'insights'],
  ['/devops', 'devops'],
  ['/documents', 'documents'],
];

export function resolveModuleFromPath(apiSubPath: string): ModuleKey | null {
  for (const [prefix, mod] of PATH_MODULE_MAP) {
    if (apiSubPath === prefix || apiSubPath.startsWith(`${prefix}/`)) {
      return mod;
    }
  }
  return null;
}

export function normalizeAllowedModules(raw: unknown): ModuleKey[] | null {
  if (!Array.isArray(raw)) return null;
  const filtered = raw.filter((item): item is ModuleKey =>
    ALL_MODULE_KEYS.includes(item as ModuleKey)
  );
  return Array.from(new Set(filtered));
}
