import type {
  ChangeData,
  InfoData,
  InstalledPackageData,
  OutdatedPackageData,
  PackChoiceData,
  PackData,
  SearchResultData,
} from '@agenteca/cli/client';
import { hasChanges } from './model';
import type { Card, PackageView, PackCard, PackView, PlanView, ToolId, Usage } from './protocol';
import { t } from './l10n';

/** Pure logic of the webviews, with no dependency on the VS Code API: testable as is. */

const TOOL_IDS: ToolId[] = [
  'claude',
  'codex',
  'copilot',
  'cursor',
  'opencode',
  'antigravity',
  'codebuddy',
  'deepseek',
  'gemini',
  'junie',
  'kimi',
  'mistral',
  'qoder',
  'qwen',
  'trae',
  'zcode',
];
const asTools = (list: string[] | undefined): ToolId[] =>
  (list ?? []).filter((x): x is ToolId => (TOOL_IDS as string[]).includes(x));

const installedRef = (p: InstalledPackageData) =>
  p.source === 'local' ? p.identity.replace(/^local:/, '') : p.identity;

/** Identity ahub gives to a package once installed, from its source in a catalog. */
export function catalogIdentity(source: string): string {
  const bare = source
    .replace(/#.*$/, '')
    .replace(/^(https?|ssh):\/\/([^/@]*@)?/, '')
    .replace(/^git@([^/:]+):/, '$1/')
    .replace(/^([^/:]+):\d+\//, '$1/')
    // Followed by a folder, where a GitLab subgroup needs it to say where the repository ends.
    .replace(/\.git(?=\/|$)/, '')
    .toLowerCase();
  if (/^(\.{0,2}\/|~|[a-z]:)/.test(bare)) return `local:${bare}`;
  return /^[^/]*\.[^/]*\//.test(bare) ? bare : `github.com/${bare}`;
}

/**
 * The installed package a page is about. Never by name alone: a catalog may call it otherwise
 * (`finance-operations` for `operations`), and two of them may have the same name.
 */
export const installedAs = (
  installed: InstalledPackageData[],
  identity: string,
  ref?: string,
): InstalledPackageData | undefined =>
  installed.find(
    (p) => p.direct && (p.identity.toLowerCase() === identity.toLowerCase() || installedRef(p) === ref),
  );

const titled = (title: string | undefined): { title?: string } => (title ? { title } : {});

/**
 * What the catalog says of an installed package, by its identity: its clear name, and the reference
 * under which its page is opened from the catalog, so that both lists lead to the same page.
 */
function entriesOf(catalog: SearchResultData[]): (identity: string) => { ref?: string; title?: string } {
  const known = new Map(catalog.map((r) => [catalogIdentity(r.source), r]));
  return (identity) => {
    const entry = known.get(identity.toLowerCase());
    return entry ? { ref: `${entry.name}@${entry.registry}`, ...titled(entry.title) } : {};
  };
}

export function installedCards(packages: InstalledPackageData[], catalog: SearchResultData[] = []): Card[] {
  const entryOf = entriesOf(catalog);
  return packages
    .filter((p) => p.direct)
    .map((p) => ({
      ref: installedRef(p),
      name: p.name,
      ...entryOf(p.identity),
      description: t('{0} managed file(s)', [p.files.length + p.mergedFiles.length]),
      meta: p.resolvedTag ?? p.version ?? (p.commit ? p.commit.slice(0, 7) : ''),
      tools: asTools(p.targets),
      action: 'remove' as const,
    }));
}

export function updateCards(packages: OutdatedPackageData[], catalog: SearchResultData[] = []): Card[] {
  const entryOf = entriesOf(catalog);
  return packages
    .filter((p) => p.outdated)
    .map((p) => ({
      ref: p.identity,
      name: p.name,
      ...entryOf(p.identity),
      description: t('Latest version: {0}', [p.latest]),
      meta: `${p.current} → ${p.wanted}`,
      tools: [],
      action: 'update' as const,
    }));
}

/** Version shown in the list: the name of a branch ("main") says nothing there. */
const listedVersion = (version: string | undefined): string => (version && /\d/.test(version) ? version : '');

/** Catalog results; a package already installed (same source) is marked as such. */
export function catalogCards(results: SearchResultData[], installed: InstalledPackageData[]): Card[] {
  return results.map((r) => ({
    ref: `${r.name}@${r.registry}`,
    name: r.name,
    ...titled(r.title),
    description: r.description ?? t('No description.'),
    meta: listedVersion(r.version),
    tools: asTools(r.tools),
    ...(r.webUrl ? { webUrl: r.webUrl } : {}),
    ...(r.stars ? { stars: r.stars } : {}),
    ...(r.rating ? { rating: r.rating } : {}),
    ...(r.installs ? { installs: r.installs } : {}),
    action: installedAs(installed, catalogIdentity(r.source)) ? ('installed' as const) : ('install' as const),
  }));
}

/** The packs of the catalogs, as lines of the list. */
export function packCards(packs: PackData[]): PackCard[] {
  return packs.map((p) => ({
    ref: `${p.name}@${p.registry}`,
    name: p.name,
    title: p.title,
    description: p.description ?? '',
    count: p.count + (p.offeredCount ?? 0),
  }));
}

/** How a pack names one of its packages: the task it does, or the software it connects to. */
function choiceText(card: Card, choice: PackChoiceData): Partial<PackView['items'][number]> {
  if (choice.kind === 'app')
    return { group: 'app', title: choice.brand ?? card.title ?? card.name, description: choice.label ?? '' };
  return choice.label
    ? { group: 'task', title: choice.label, description: card.title ?? card.name }
    : { group: 'task' };
}

/**
 * The packages of a pack, those already installed marked as such: the tasks, then the software.
 * `only`: names of those to tick, in place of what the pack ticks by itself.
 */
export function packView(pack: PackData, installed: InstalledPackageData[], only?: string[]): PackView {
  const all = [...(pack.packages ?? []), ...(pack.offered ?? [])];
  const isApp = (r: SearchResultData) => r.choice?.kind === 'app';
  const results = [...all.filter((r) => !isApp(r)), ...all.filter(isApp)];
  return {
    ...(pack.description ? { description: pack.description } : {}),
    ...(pack.webUrl ? { webUrl: pack.webUrl } : {}),
    items: catalogCards(results, installed).map((c, i) => {
      const choice = results[i]!.choice;
      return {
        ref: c.ref,
        name: c.name,
        ...titled(c.title),
        description: c.description,
        ...(choice ? choiceText(c, choice) : {}),
        installed: c.action === 'installed',
        selected: only ? only.includes(c.name) : (choice?.selected ?? true),
      };
    }),
  };
}

const scanView = (scan: InfoData['scan']): PackageView['scan'] => ({
  blocked: scan.blocked,
  critical: scan.summary.critical,
  warning: scan.summary.warning,
  findings: scan.findings.map((f) => ({
    severity: f.severity,
    where: `${f.path}:${f.line}`,
    message: f.message,
  })),
});

export function packageView(info: InfoData, ref: string, installed: boolean, webUrl?: string): PackageView {
  const c = info.contents;
  const contents = [
    { label: t('Skills'), items: c.skills },
    { label: t('Agents'), items: c.agents },
    { label: t('Commands'), items: c.commands },
    { label: t('Instructions'), items: c.instructions },
    { label: t('Hooks (commands run automatically)'), items: c.hooks },
    { label: t('MCP servers'), items: c.mcpServers },
  ].filter((s) => s.items.length > 0);
  return {
    ref,
    name: info.name,
    ...titled(info.title),
    ...(info.version ? { version: info.version } : {}),
    ...(info.description ? { description: info.description } : {}),
    ...(info.license ? { license: info.license } : {}),
    source: info.dep,
    ...(info.commit ? { commit: info.commit } : {}),
    ...((webUrl ?? info.webUrl) ? { webUrl: (webUrl ?? info.webUrl)! } : {}),
    installed,
    contents,
    runs: [
      ...c.hooks.map((h) => ({
        kind: 'hook' as const,
        name: h,
        detail: t('starts by itself at certain moments'),
      })),
      ...info.mcpServers.map((m) => ({
        kind: 'mcp' as const,
        name: m.name,
        detail: m.command ? [m.command, ...(m.args ?? [])].join(' ') : (m.url ?? ''),
      })),
    ],
    scan: scanView(info.scan),
    files: info.files.map((f) => ({
      path: f.path,
      size: f.size,
      ...(f.text !== undefined ? { text: f.text } : {}),
    })),
  };
}

/**
 * What the plan starts or connects to that was not already there: once each, without the servers left
 * with no address.
 */
function planRuns(plan: ChangeData): PlanView['runs'] {
  const runs = plan.executables
    .filter((e) => !e.alreadyInstalled && e.command)
    .map((e) => ({
      kind: e.kind === 'hook' ? ('hook' as const) : ('mcp' as const),
      name: e.name,
      detail: `${e.command} (${e.target}, ${e.detail})`,
    }));
  return [...new Map(runs.map((r) => [JSON.stringify(r), r])).values()];
}

export function planView(kind: PlanView['kind'], plan: ChangeData & { notes?: string[] }): PlanView {
  return {
    kind,
    planHash: plan.planHash,
    // The tools the change is for; an ahub older than 0.8.2 only gives those of the project.
    targets: plan.appliesTo ?? plan.targets,
    write: plan.files
      .filter((f) => f.action !== 'unchanged')
      .map((f) => ({ path: f.path, action: f.action as 'create' | 'update' | 'conflict' })),
    remove: plan.removals
      .filter((r) => r.action !== 'missing')
      .map((r) => ({ path: r.path, conflict: r.action === 'conflict' })),
    config: plan.configFiles
      .filter((c) => c.action !== 'unchanged')
      .map((c) => ({ path: c.path, changes: c.changes.join(', ') })),
    runs: planRuns(plan),
    scan: scanView(plan.scan),
    conflicts: plan.conflicts.filter((c) => c.reason !== 'merge').map((c) => c.path),
    notes: plan.notes ?? [],
    empty: !hasChanges(plan),
  };
}

/** Texts of the webviews, in the language of the editor. */
/** Names of the uses of the official catalog; any other tag is shown as written. */
const USAGE_LABELS: Record<string, () => string> = {
  'agent-building': () => t('Agent building'),
  audio: () => t('Audio'),
  business: () => t('Business'),
  ci: () => t('Continuous integration'),
  cloud: () => t('Cloud'),
  'code-review': () => t('Code review'),
  data: () => t('Data'),
  deploy: () => t('Deployment'),
  design: () => t('Design'),
  development: () => t('Development'),
  documents: () => t('Documents'),
  finance: () => t('Finance'),
  git: () => t('Git'),
  legal: () => t('Legal'),
  marketing: () => t('Marketing'),
  mcp: () => t('MCP servers'),
  mobile: () => t('Mobile apps'),
  'open-source': () => t('Open source'),
  productivity: () => t('Productivity'),
  refactoring: () => t('Refactoring'),
  security: () => t('Security'),
  testing: () => t('Testing'),
  web: () => t('Web browsing and search'),
};

export function usageLabel(tag: string): string {
  const known = USAGE_LABELS[tag];
  if (known) return known();
  const words = tag.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The uses of the results, most frequent first (then by name), at most `limit`. */
export function usages(results: Array<{ tags?: string[] }>, limit = 8): Usage[] {
  const counts = new Map<string, number>();
  for (const r of results)
    for (const tag of new Set(r.tags ?? [])) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts]
    .map(([tag, count]) => ({ tag, label: usageLabel(tag), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

export function webviewStrings() {
  return {
    search: t('Search the catalog'),
    usagesTitle: t('Explore by use'),
    explore: t('Explore'),
    packsTab: t('Packs'),
    noPack: t('No pack in your catalogs.'),
    packText: t('Choose what you want, then continue.'),
    packTasks: t('What do you want to do?'),
    packApps: t('Which software do you use?'),
    packAppsText: t('Tick only what you already have: you will sign in with your own account.'),
    packSize: t('{0} package|{0} packages'),
    installedTab: t('Installed'),
    updatesTab: t('Updates'),
    install: t('Install'),
    installed: t('Installed'),
    update: t('Update'),
    remove: t('Remove'),
    updateAll: t('Update all'),
    refresh: t('Refresh'),
    loading: t('Loading…'),
    noResult: t('Agenteca: no package found.'),
    nothingInstalled: t('Nothing installed in this project yet.'),
    upToDate: t('Everything is up to date.'),
    seeOnAgenteca: t('See on Agenteca'),
    rated: t('Rated {0} out of 5 ({1})'),
    ghStars: t('{0} stars on GitHub'),
    installCount: t('{0} installs'),
    overview: t('Overview'),
    contents: t('Contents'),
    security: t('Security'),
    chooseFile: t('Choose a file to read it.'),
    notShown: t('not shown'),
    whatItInstalls: t('What this package installs'),
    whatRuns: t('Programs and online services'),
    nothingRuns: t(
      'Nothing starts by itself. If this package contains small programs, your assistant may use them to do what you ask.',
    ),
    nothingToReport: t('Our security check found nothing suspicious.'),
    unusual: t(
      'Our security check noticed {0} unusual thing: have a look before installing.|Our security check noticed {0} unusual things: have a look before installing.',
    ),
    blocked: t('We found a serious problem: Agenteca blocks its installation.'),
    source: t('Source'),
    license: t('License'),
    revision: t('Revision'),
    beforeInstall: t('Before installing'),
    beforeUpdate: t('Before updating'),
    beforeRemove: t('Before removing'),
    installNow: t('Install now'),
    updateNow: t('Update now'),
    removeNow: t('Remove now'),
    planFor: t('Tools:'),
    writes: t(
      'Adds or changes {0} file in the folders of these tools.|Adds or changes {0} files in the folders of these tools.',
    ),
    deletes: t('Deletes {0} file that Agenteca had added.|Deletes {0} files that Agenteca had added.'),
    programs: t('It can start {0} program on your computer.|It can start {0} programs on your computer.'),
    services: t(
      'It connects your assistant to {0} online service.|It connects your assistant to {0} online services.',
    ),
    everyFile: t('See every file'),
    planWrite: t('Files added or changed'),
    planRemove: t('Files removed'),
    planConfig: t('Configuration files changed (only these entries)'),
    noScript: t('Nothing starts during the installation.'),
    cancel: t('Cancel'),
    conflicts: t('These files were edited by hand and would be overwritten or deleted:'),
    overwrite: t('Overwrite these files'),
    chooseTools: t('Install for which tools?'),
    moreTools: t('More tools'),
    everyTool: t('All {0} tools'),
    fewerTools: t('Fewer tools'),
    noTool: t('No tool detected in this project'),
    continue: t('Continue'),
    nothingToDo: t('Agenteca: everything is up to date, nothing to do.'),
    hook: t('Hook'),
    mcp: t('MCP server'),
    tools: t('Tools'),
    allTools: t('All tools'),
  };
}

/** What to tell once a plan is applied: what is ready, and what to do now. No title: all the packages. */
export function doneMessage(kind: 'add' | 'update' | 'remove', titles: string[]): string {
  const one = titles.length === 1 ? t('“{0}”', [titles[0]!]) : undefined;
  if (kind === 'remove') return t('{0} is removed.', [one ?? '']);
  const ready =
    kind === 'update'
      ? one
        ? t('{0} is up to date.', [one])
        : t('Everything is up to date.')
      : one
        ? t('{0} is installed.', [one])
        : t('{0} packages installed.', [titles.length]);
  return `${ready} ${t('Open a new conversation with your assistant to use it.')}`;
}
