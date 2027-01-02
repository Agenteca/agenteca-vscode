import type {
  AuditData,
  AuditedPackageData,
  ChangeData,
  InfoData,
  InstalledPackageData,
  OutdatedPackageData,
  PackChoiceData,
  PackData,
  SearchResultData,
  SpaceData,
  SpaceLimitData,
  SpacesData,
} from '@agenteca/cli/client';
import { hasChanges } from './model';
import type {
  AccountView,
  Card,
  CheckView,
  PackCard,
  PackView,
  PackageView,
  PlanView,
  SidebarState,
  ToolId,
  Usage,
} from './protocol';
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
  'agent-skills',
];

/** The assistant of an editor made from VS Code, by the name the editor gives itself: what its user most likely wants. */
const EDITORS: Array<[RegExp, ToolId]> = [
  [/\bcursor\b/i, 'cursor'],
  [/\b(windsurf|kiro|devin)\b/i, 'agent-skills'],
  [/\btrae\b/i, 'trae'],
  [/\bqoder\b/i, 'qoder'],
  [/\bantigravity\b/i, 'antigravity'],
];
export const editorTools = (appName: string): ToolId[] =>
  EDITORS.filter(([name]) => name.test(appName)).map(([, tool]) => tool);

const asTools = (list: string[] | undefined): ToolId[] =>
  (list ?? []).filter((x): x is ToolId => (TOOL_IDS as string[]).includes(x));

const installedRef = (p: InstalledPackageData) =>
  p.source === 'local' ? p.identity.replace(/^local:/, '') : p.identity;

/** What `ahub` takes to install a result of a search. */
export const catalogRef = (r: Pick<SearchResultData, 'name' | 'registry' | 'reference'>): string =>
  r.reference ?? `${r.name}@${r.registry}`;

/** Identity ahub gives to a package once installed, from its source in a catalog. */
export function catalogIdentity(source: string): string {
  // A package of a private space: its source is already its identity.
  if (source.startsWith('space:')) return source.toLowerCase();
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
export function entriesOf(
  catalog: SearchResultData[],
): (identity: string) => { ref?: string; title?: string } {
  const known = new Map(catalog.map((r) => [catalogIdentity(r.source), r]));
  return (identity) => {
    const entry = known.get(identity.toLowerCase());
    return entry ? { ref: catalogRef(entry), ...titled(entry.title) } : {};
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
    ref: catalogRef(r),
    name: r.name,
    ...titled(r.title),
    description: r.description ?? t('No description.'),
    meta: listedVersion(r.version),
    tools: asTools(r.tools),
    ...(r.webUrl ? { webUrl: r.webUrl } : {}),
    ...(r.stars ? { stars: r.stars } : {}),
    ...(r.rating ? { rating: r.rating } : {}),
    ...(r.installs ? { installs: r.installs } : {}),
    ...(r.space ? { space: r.space.name } : {}),
    action: installedAs(installed, catalogIdentity(r.source)) ? ('installed' as const) : ('install' as const),
  }));
}

/** No catalog answered, so the list is empty for that reason alone: said plainly, the technical reason below. */
export function unreachable(found?: {
  results: unknown[];
  failures: { registry: string; message: string }[];
}): SidebarState['unreachable'] {
  if (!found || found.results.length > 0 || found.failures.length === 0) return undefined;
  return {
    text: t('The catalog cannot be read right now. Check your internet connection, then try again.'),
    note: t('What you already installed keeps working.'),
    detail: found.failures.map((f) => f.message).join('\n'),
    again: t('Try again'),
  };
}

/** What the private spaces of the user let them install, and how many results are left out for that. */
export function limitLines(limits: SpaceLimitData[] = [], hidden = 0): string[] {
  const count = hidden > 0 ? ` ${t('Packages not shown: {0}.', [hidden])}` : '';
  return limits.map((l, i) =>
    l.rule === 'nothing'
      ? t('Your private space “{0}” only lets you install its own packages.', [l.name])
      : t('Your private space “{0}” only lets you install the packages it has accepted.', [l.name]) +
        (i === 0 ? count : ''),
  );
}

const refusedText = (l: SpaceLimitData): string =>
  l.rule === 'nothing'
    ? t('Your private space “{0}” only lets you install its own packages: you cannot install this one.', [
        l.name,
      ])
    : t(
        'Your private space “{0}” has not accepted this package: you cannot install it. An administrator of the space can accept it.',
        [l.name],
      );

const ruleText = (rule: SpaceData['publicCatalog']): string =>
  rule === 'everything'
    ? t('You can also install everything in the public catalog.')
    : rule === 'accepted'
      ? t('From the public catalog, you can install what the space has accepted.')
      : t('You can only install the packages of the space.');

/** Where a code is entered, in words: GitHub, or the address of the site of a company. */
export function codePlace(url: string): string {
  const host = URL.canParse(url) ? new URL(url).host : url;
  return host === 'github.com' ? 'GitHub' : host;
}

/** The account of the user: the official server first, then the others with their address. */
export function accountView({
  accounts,
  spaces,
  unread = [],
}: SpacesData & { unread?: string[] }): AccountView {
  const official = (a: SpacesData['accounts'][number]) => a.registry === 'agenteca';
  return {
    signedIn: accounts.some(official),
    ...(unread.length > 0 ? { problem: unread.join(' ') } : {}),
    accounts: [...accounts]
      .sort((a, b) => Number(official(b)) - Number(official(a)))
      .map((a) => ({
        login: a.login,
        url: a.url,
        ...(a.registry ? { registry: a.registry } : {}),
        ...(a.expired ? { expired: true } : {}),
        ...(official(a) ? {} : { where: a.url.replace(/^https?:\/\//, '') }),
      })),
    spaces: spaces.map((s) => ({
      name: s.name,
      role: s.role === 'admin' ? t('Administrator') : t('Member'),
      rule: ruleText(s.publicCatalog),
      ...(s.webUrl ? { webUrl: s.webUrl } : {}),
    })),
  };
}

/** The packs for those who write code, which an editor shows before the others. */
export const CODE_PACKS = ['development', 'security', 'cloud', 'mobile', 'data'];

/**
 * The entries of the public catalog, those that `names` lists first and in its order. The others follow
 * as they were; those of a private space or of another catalog do not move.
 */
export function putFirst<T extends { name: string; registry: string; space?: unknown }>(
  entries: T[],
  names: string[],
): T[] {
  const open = (e: T) => e.registry === 'agenteca' && !e.space;
  const rank = (e: T) => (names.includes(e.name) ? names.indexOf(e.name) : names.length);
  const sorted = entries.filter(open).sort((a, b) => rank(a) - rank(b));
  return entries.map((e) => (open(e) ? sorted.shift()! : e));
}

/** The packages of a pack in the order it shows them: what it installs, the other tasks, the software. */
export function packNames(pack?: PackData): string[] {
  const all = [...(pack?.packages ?? []), ...(pack?.offered ?? [])];
  const isApp = (r: SearchResultData) => r.choice?.kind === 'app';
  return [...all.filter((r) => !isApp(r)), ...all.filter(isApp)].map((r) => r.name);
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
  if (!choice.label) return { group: 'task' };
  const title = card.title ?? card.name;
  // The pack often names the task as the catalog does: its description then says more than its title again.
  return title === choice.label
    ? { group: 'task', title }
    : { group: 'task', title: choice.label, description: title };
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

const GRAVITY = { critical: 0, warning: 1, info: 2 };

/** The most serious first: it is the reason when the installation is refused. */
const scanView = (scan: InfoData['scan']): PackageView['scan'] => ({
  blocked: scan.blocked,
  critical: scan.summary.critical,
  warning: scan.summary.warning,
  findings: [...scan.findings]
    .sort((a, b) => GRAVITY[a.severity] - GRAVITY[b.severity])
    .map((f) => ({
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
    ...(info.space ? { space: info.space.name } : {}),
    ...(info.refused ? { refused: refusedText(info.refused) } : {}),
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
 * What the plan starts or connects to that was not already there: once each, whatever the number of
 * tools it is for, without the servers left with no address.
 */
function planRuns(plan: ChangeData): PlanView['runs'] {
  const runs = new Map<string, { first: ChangeData['executables'][number]; targets: string[] }>();
  for (const e of plan.executables) {
    if (e.alreadyInstalled || !e.command) continue;
    const key = [e.kind, e.name, e.command].join('\u0000');
    const known = runs.get(key) ?? { first: e, targets: [] };
    if (!known.targets.includes(e.target)) known.targets.push(e.target);
    runs.set(key, known);
  }
  return [...runs.values()].map(({ first: e, targets }) => ({
    kind: e.kind === 'hook' ? ('hook' as const) : ('mcp' as const),
    name: e.name,
    detail: `${e.command} (${targets.join(', ')}, ${e.detail})`,
    ...(e.kind === 'mcp' && e.detail !== 'stdio' ? { service: true } : {}),
  }));
}

export function planView(
  kind: PlanView['kind'],
  plan: ChangeData & { held?: string[]; notes?: string[] },
): PlanView {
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
    held: plan.held ?? [],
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
    check: t('Check my packages'),
    repair: t('Put the files back'),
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
    account: t('Account'),
    accountText: t(
      'Sign in to see and install the packages of the private space of your company, with the account you use on agenteca.org. The public catalog needs no account.',
    ),
    signIn: t('Sign in'),
    openFolder: t('Open a folder'),
    signInPublic: t('Sign in to agenteca.org'),
    signInAgain: t('Sign in again'),
    signInEnded: t('Your sign-in has ended.'),
    workAsk: t('Does your company give you a Google or Microsoft account?'),
    workSignIn: t('Sign in with my work account'),
    company: t('Site of your company'),
    companyText: t(
      'If your company has its own Agenteca site, sign in to it here with your work account. Only enter an address that your company gave you.',
    ),
    companyAsked: t(
      'The package you asked for is on this site. If it is really the site of your company, sign in to see it.',
    ),
    companyAddress: t('Address of the site'),
    companyExample: t('agenteca.your-company.com'),
    signOut: t('Sign out'),
    signedInAs: t('Signed in as {0}'),
    signedInAt: t('Signed in as {0} on {1}'),
    codeText: t('Enter this code on {0}:'),
    openGitHub: t('Copy the code and open {0}'),
    codeWait: t('This page changes by itself as soon as you have agreed on {0}.'),
    spaces: t('Private spaces'),
    noSpace: t(
      'This account is in no private space. An administrator of the space gives the link to join it.',
    ),
    readSpaces: t('Look again'),
    openSpace: t('Open the space'),
    fromSpace: t('Private space: {0}'),
    allTools: t('All tools'),
  };
}

/** What to tell once a plan is applied: what is ready, and what to do now. No title: all the packages. */
const firstOf = (files: string[], shown = 3): string =>
  files.length > shown
    ? t('{0} and {1} more', [files.slice(0, shown).join(', '), files.length - shown])
    : files.join(', ');

/** What looking again at the installed packages found, the dangerous ones first. */
export function checkView(
  data: AuditData & { unread?: boolean },
  titleOf: (ref: string) => string | undefined = () => undefined,
): CheckView {
  const dangerous = (p: AuditedPackageData): boolean => p.blocked || p.withdrawn !== undefined;
  const lines = (p: AuditedPackageData): CheckView['items'][number]['lines'] => [
    ...(p.withdrawn
      ? [
          {
            tone: 'danger' as const,
            text: t('The catalog withdrew it, and advises you to remove it.'),
          },
        ]
      : []),
    ...p.findings
      .filter((f) => f.severity === 'critical')
      .slice(0, 3)
      .map((f) => ({
        tone: 'danger' as const,
        text: f.message,
        detail: f.line ? t('{0}, line {1}', [f.path, f.line]) : f.path,
      })),
    ...(!p.direct && dangerous(p)
      ? [
          {
            tone: 'info' as const,
            text: t('It was installed along with another package: remove that one.'),
          },
        ]
      : []),
    ...(p.missing.length > 0
      ? [
          {
            tone: 'warning' as const,
            text: t('Files are missing: it may no longer work.'),
            detail: firstOf(p.missing),
          },
        ]
      : []),
    ...(p.edited.length > 0
      ? [
          {
            tone: 'info' as const,
            text: t('Changed since it was installed. If it was not you, remove it and install it again.'),
            detail: firstOf(p.edited),
          },
        ]
      : []),
  ];
  // Nothing installed is not a check passed.
  if (data.packages.length === 0)
    return { tone: 'info', text: t('No package is installed here yet.'), notes: [], items: [] };
  const bad = data.packages.filter(dangerous);
  const count = (forms: string, n: number): string => {
    const [one, more] = forms.split('|');
    return (n === 1 ? one! : (more ?? one!)).replace('{0}', String(n));
  };
  return {
    tone: bad.length > 0 ? 'danger' : 'ok',
    text:
      bad.length > 0
        ? count(
            t(
              '{0} package has a serious problem: remove it.|{0} packages have a serious problem: remove them.',
            ),
            bad.length,
          )
        : count(
            t('{0} package checked: no known problem.|{0} packages checked: no known problem.'),
            data.packages.length,
          ),
    notes: [
      ...(data.unread
        ? [t('The list of the packages withdrawn from the catalog could not be read: check again later.')]
        : []),
      ...(bad.length === 0
        ? [t('This check recognises known traps. It does not prove that a package is safe.')]
        : []),
    ],
    items: [...bad, ...data.packages.filter((p) => !dangerous(p))]
      .map((p) => {
        const ref = p.identity.replace(/^local:/, '');
        const title = titleOf(ref);
        return {
          ref,
          name: p.name,
          ...(title ? { title } : {}),
          lines: lines(p),
          removable: p.direct && dangerous(p),
          repairable: p.direct && p.missing.length > 0 && !dangerous(p),
        };
      })
      .filter((i) => i.lines.length > 0),
  };
}

/** What to say of a check that nobody asked for: only a danger. */
export const alertOf = (check: CheckView): string | undefined =>
  check.tone === 'danger' ? check.text : undefined;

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
