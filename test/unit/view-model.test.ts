import type {
  ChangeData,
  InfoData,
  InstalledPackageData,
  PackData,
  SearchResultData,
} from '@agenteca/cli/client';
import { describe, expect, it } from 'vitest';
import {
  CODE_PACKS,
  accountView,
  catalogCards,
  catalogIdentity,
  checkView,
  doneMessage,
  editorTools,
  installedAs,
  installedCards,
  limitLines,
  packageView,
  packCards,
  packNames,
  packView,
  planView,
  putFirst,
  unreachable,
  updateCards,
  usageLabel,
  usages,
  webviewStrings,
} from '../../src/view-model';

const installed = [
  {
    name: 'demo',
    identity: 'github.com/acme/demo',
    source: 'git',
    direct: true,
    version: '1.0.0',
    resolvedTag: 'v1.0.0',
    targets: ['claude', 'emacs'],
    files: ['a', 'b'],
    mergedFiles: ['c'],
  },
  {
    name: 'dep',
    identity: 'github.com/acme/dep',
    source: 'git',
    direct: false,
    targets: [],
    files: [],
    mergedFiles: [],
  },
  {
    name: 'local',
    identity: 'local:./pkg',
    source: 'local',
    direct: true,
    targets: ['cursor'],
    files: [],
    mergedFiles: [],
  },
] as unknown as InstalledPackageData[];

describe('cards of the sidebar', () => {
  it('shows direct packages only, with a reference ahub understands', () => {
    expect(installedCards(installed)).toEqual([
      {
        ref: 'github.com/acme/demo',
        name: 'demo',
        description: '3 managed file(s)',
        meta: 'v1.0.0',
        tools: ['claude'],
        action: 'remove',
      },
      {
        ref: './pkg',
        name: 'local',
        description: '0 managed file(s)',
        meta: '',
        tools: ['cursor'],
        action: 'remove',
      },
    ]);
  });

  it('names and opens the installed packages and their updates as the catalog does', () => {
    const catalog = [
      { name: 'acme-demo', title: 'Try things out', registry: 'agenteca', source: 'Acme/demo#v1.0.0' },
    ] as SearchResultData[];
    expect(installedCards(installed, catalog).map((c) => [c.ref, c.title])).toEqual([
      ['acme-demo@agenteca', 'Try things out'],
      ['./pkg', undefined],
    ]);
    const update = { identity: 'github.com/acme/demo', name: 'demo', outdated: true };
    expect(updateCards([update] as never, catalog)[0]).toMatchObject({
      ref: 'acme-demo@agenteca',
      title: 'Try things out',
    });
    expect(updateCards([update] as never)[0]!.ref).toBe('github.com/acme/demo');
  });

  it('knows the package of a private repository, whatever its address says', () => {
    for (const source of [
      'git.example.com/acme/team/tools.git/skills/pdf#v1',
      'https://git.example.com:8443/acme/team/tools.git/skills/pdf',
      'ssh://git@git.example.com:7999/acme/team/tools.git/skills/pdf',
    ])
      expect(catalogIdentity(source)).toBe('git.example.com/acme/team/tools/skills/pdf');
  });

  it('knows an installed package by its source, not by its name', () => {
    const entry = (name: string, source: string) => ({ name, source, registry: 'agenteca' });
    const cards = catalogCards(
      [
        entry('acme-demo', 'Acme/demo#v1.0.0'),
        entry('demo', 'other/demo'),
        entry('here', './pkg'),
        entry('url', 'https://github.com/acme/demo.git'),
      ] as SearchResultData[],
      installed,
    );
    expect(cards.map((c) => c.action)).toEqual(['installed', 'install', 'installed', 'installed']);
    expect(installedAs(installed, 'github.com/acme/dep')).toBeUndefined();
    expect(installedAs(installed, 'local:/abs/pkg', './pkg')?.name).toBe('local');
  });

  it('names a package of a private space as ahub takes it, and knows it once installed', () => {
    const invoices = {
      name: 'invoices',
      registry: 'acme-1a2b3c4d',
      source: 'space:https://agenteca.org/acme-1a2b3c4d/12',
      space: { slug: 'acme-1a2b3c4d', name: 'Acme' },
      reference: 'space:acme-1a2b3c4d/12',
    };
    for (const source of ['space:agenteca.org/acme-1a2b3c4d/12', 'space:http://127.0.0.1:18082/acme/12']) {
      const there = [{ ...installed[0]!, name: 'invoices', identity: source, source: 'space' as const }];
      expect(catalogCards([{ ...invoices, source }], there)).toEqual([
        expect.objectContaining({ ref: 'space:acme-1a2b3c4d/12', space: 'Acme', action: 'installed' }),
      ]);
    }
    expect(catalogCards([invoices], [])[0]!.action).toBe('install');
  });

  it('says what the private spaces let the user install, and who can change it', () => {
    const acme = { space: 'acme-1a2b3c4d', name: 'Acme', rule: 'accepted' as const };
    expect(limitLines()).toEqual([]);
    expect(limitLines([acme], 390)).toEqual([
      'Your private space “Acme” only lets you install the packages it has accepted. Packages not shown: 390.',
    ]);
    expect(limitLines([{ ...acme, rule: 'nothing' }])[0]).toContain('only lets you install its own');
    const view = accountView({
      accounts: [
        { url: 'https://git.example', login: 'bob', registry: 'git-example', expired: true },
        { url: 'https://agenteca.org', login: 'bob', registry: 'agenteca' },
      ],
      spaces: [
        { slug: 's', name: 'Acme', role: 'member', url: 'https://agenteca.org', publicCatalog: 'nothing' },
      ],
      unread: ['Down.'],
    });
    expect(view).toEqual({
      signedIn: true,
      problem: 'Down.',
      accounts: [
        { login: 'bob', url: 'https://agenteca.org', registry: 'agenteca' },
        {
          login: 'bob',
          url: 'https://git.example',
          registry: 'git-example',
          expired: true,
          where: 'git.example',
        },
      ],
      spaces: [{ name: 'Acme', role: 'Member', rule: 'You can only install the packages of the space.' }],
    });
    expect(accountView({ accounts: [], spaces: [] }).signedIn).toBe(false);
  });

  it('marks catalog packages already installed and keeps their web page', () => {
    const results = [
      {
        name: 'demo',
        title: 'Try things out',
        registry: 'agenteca',
        source: 'acme/demo',
        version: '1.1.0',
        tools: ['claude'],
        webUrl: 'https://agenteca.example/packages/1',
        stars: 42,
        rating: { average: 4.5, count: 12 },
        installs: 99,
      },
      {
        name: 'new',
        registry: 'team',
        source: 'acme/new',
        version: 'main',
        description: 'New one',
        stars: 0,
      },
    ] as SearchResultData[];
    expect(catalogCards(results, installed)).toEqual([
      {
        ref: 'demo@agenteca',
        name: 'demo',
        title: 'Try things out',
        description: 'No description.',
        meta: '1.1.0',
        tools: ['claude'],
        webUrl: 'https://agenteca.example/packages/1',
        stars: 42,
        rating: { average: 4.5, count: 12 },
        installs: 99,
        action: 'installed',
      },
      { ref: 'new@team', name: 'new', description: 'New one', meta: '', tools: [], action: 'install' },
    ]);
  });

  it('lists only real updates', () => {
    const cards = updateCards([
      {
        identity: 'github.com/acme/demo',
        name: 'demo',
        current: '1.0.0',
        wanted: '1.1.0',
        latest: '2.0.0',
        outdated: true,
      },
      {
        identity: 'github.com/acme/ok',
        name: 'ok',
        current: '1.0.0',
        wanted: '1.0.0',
        latest: '1.0.0',
        outdated: false,
      },
    ] as never);
    expect(cards).toEqual([
      {
        ref: 'github.com/acme/demo',
        name: 'demo',
        description: 'Latest version: 2.0.0',
        meta: '1.0.0 → 1.1.0',
        tools: [],
        action: 'update',
      },
    ]);
  });
});

describe('assistant proposed when none is recognized', () => {
  it('is the one of the editor, and none in VS Code itself', () => {
    expect(editorTools('Cursor')).toEqual(['cursor']);
    expect(editorTools('Windsurf')).toEqual(['agent-skills']);
    expect(editorTools('Kiro')).toEqual(['agent-skills']);
    expect(editorTools('Visual Studio Code')).toEqual([]);
    expect(editorTools('VSCodium')).toEqual([]);
  });
});

describe('packs', () => {
  const pack = {
    name: 'writing',
    title: 'Écriture',
    description: 'Écrire mieux.',
    registry: 'agenteca',
    count: 2,
    webUrl: 'https://agenteca.org/collections/writing',
    packages: [
      { name: 'demo', registry: 'agenteca', source: 'acme/demo', description: 'A demo' },
      { name: 'pdf', title: 'Read PDF files', registry: 'agenteca', source: 'a/pdf', description: 'PDF' },
    ],
  } as unknown as PackData;

  it('lists the packs of the catalogs', () => {
    expect(packCards([pack])).toEqual([
      {
        ref: 'writing@agenteca',
        name: 'writing',
        title: 'Écriture',
        description: 'Écrire mieux.',
        count: 2,
      },
    ]);
  });

  it('shows the packages of a pack, with those already installed', () => {
    const view = packView(pack, installed);
    expect(view).toMatchObject({ description: 'Écrire mieux.', webUrl: pack.webUrl });
    expect(view.items).toEqual([
      { ref: 'demo@agenteca', name: 'demo', description: 'A demo', installed: true, selected: true },
      {
        ref: 'pdf@agenteca',
        name: 'pdf',
        title: 'Read PDF files',
        description: 'PDF',
        installed: false,
        selected: true,
      },
    ]);
  });

  it('tells the tasks from the software, and ticks what the pack or the link says', () => {
    const task = { kind: 'task', label: 'Read a contract', selected: true, connections: false } as const;
    const app = {
      kind: 'app',
      label: 'Boards',
      brand: 'Trello',
      selected: false,
      connections: true,
    } as const;
    const legal = {
      ...pack,
      offeredCount: 2,
      packages: [{ ...pack.packages![1]!, choice: task }],
      offered: [
        { ...pack.packages![0]!, name: 'trello', source: 'x/trello', choice: app },
        { ...pack.packages![0]!, name: 'gdpr', source: 'x/gdpr', choice: { ...task, selected: false } },
      ],
    };
    expect(packCards([legal])[0]!.count).toBe(4);
    const lines = (only?: string[]) =>
      packView(legal, installed, only).items.map((i) => [i.ref, i.group, i.title, i.description, i.selected]);
    expect(lines()).toEqual([
      ['pdf@agenteca', 'task', 'Read a contract', 'Read PDF files', true],
      ['gdpr@agenteca', 'task', 'Read a contract', 'gdpr', false],
      ['trello@agenteca', 'app', 'Trello', 'Boards', false],
    ]);
    expect(lines(['trello']).map((l) => l[4])).toEqual([false, false, true]);
    // Named as in the catalog: what it does, rather than the same words twice.
    const same = {
      ...pack.packages![1]!,
      description: 'Forms too.',
      choice: { ...task, label: 'Read PDF files' },
    };
    const item = packView({ ...legal, packages: [same] }, installed).items[0]!;
    expect([item.title, item.description]).toEqual(['Read PDF files', 'Forms too.']);
  });
});

describe('package panel', () => {
  const info = {
    name: 'demo',
    version: '1.0.0',
    dep: 'acme/demo#v1.0.0',
    license: 'MIT',
    contents: {
      skills: ['review'],
      agents: [],
      commands: [],
      instructions: [],
      hooks: ['notify'],
      mcpServers: ['tracker'],
    },
    mcpServers: [{ name: 'tracker', command: 'npx', args: ['-y', '@acme/tracker'] }],
    scan: {
      blocked: true,
      summary: { critical: 1, warning: 0, info: 0 },
      findings: [
        { severity: 'critical', ruleId: 'X', path: 'a.md', line: 3, column: 1, message: 'Hidden text' },
      ],
    },
    files: [
      { path: 'a.md', size: 4, text: 'text' },
      { path: 'logo.png', size: 9 },
    ],
  } as unknown as InfoData;

  it('shows what the package installs and runs, and its scan', () => {
    const view = packageView(info, 'demo@agenteca', false, 'https://agenteca.example/packages/1');
    expect(view.contents.map((c) => c.label)).toEqual([
      'Skills',
      'Hooks (commands run automatically)',
      'MCP servers',
    ]);
    expect(view.runs).toEqual([
      { kind: 'hook', name: 'notify', detail: 'starts by itself at certain moments' },
      { kind: 'mcp', name: 'tracker', detail: 'npx -y @acme/tracker' },
    ]);
    expect(view.scan).toEqual({
      blocked: true,
      critical: 1,
      warning: 0,
      findings: [{ severity: 'critical', where: 'a.md:3', message: 'Hidden text' }],
    });
    expect(view.files).toEqual([
      { path: 'a.md', size: 4, text: 'text' },
      { path: 'logo.png', size: 9 },
    ]);
    expect(view.webUrl).toBe('https://agenteca.example/packages/1');
  });

  it('gives the serious reason of a refusal first', () => {
    const finding = (severity: string, message: string) => ({
      severity,
      ruleId: 'X',
      path: 'a.md',
      line: 1,
      column: 1,
      message,
    });
    const view = packageView(
      {
        ...info,
        contents: { ...info.contents, hooks: [], mcpServers: [] },
        mcpServers: [],
        scan: {
          blocked: true,
          summary: { critical: 1, warning: 1, info: 1 },
          findings: [
            finding('info', 'small'),
            finding('warning', 'odd'),
            finding('critical', 'sends your keys'),
          ],
        },
      } as unknown as InfoData,
      'demo@agenteca',
      false,
    );
    expect(view.scan.findings.map((f) => f.message)).toEqual(['sends your keys', 'odd', 'small']);
  });

  it('says which private space it comes from, or which one refuses it', () => {
    const base = {
      name: 'x',
      dep: 'acme/x',
      contents: { skills: [], agents: [], commands: [], instructions: [], hooks: [], mcpServers: [] },
      mcpServers: [],
      scan: { blocked: false, summary: { critical: 0, warning: 0, info: 0 }, findings: [] },
      files: [],
    } as unknown as InfoData;
    const space = { slug: 'acme-1a2b3c4d', name: 'Acme' };
    expect(packageView({ ...base, space }, 'x', false)).toMatchObject({ space: 'Acme' });
    const refused = { space: space.slug, name: 'Acme', rule: 'accepted' as const };
    expect(packageView({ ...base, refused }, 'x', false).refused).toContain('An administrator of the space');
    expect(packageView(base, 'x', false)).not.toHaveProperty('refused');
  });

  it('turns a plan into what is written, removed and run, with its conflicts', () => {
    const plan = {
      planHash: 'f'.repeat(64),
      targets: ['claude'],
      packages: [{ change: 'added' }],
      removedPackages: [],
      files: [
        { path: 'a', action: 'create' },
        { path: 'b', action: 'unchanged' },
        { path: 'c', action: 'conflict' },
      ],
      removals: [{ path: 'd', action: 'missing' }],
      configFiles: [{ path: '.mcp.json', action: 'update', changes: ['+ tracker'] }],
      executables: [
        { kind: 'mcp', name: 'tracker', target: 'claude', detail: 'stdio', command: 'npx -y @acme/tracker' },
        // The same for a second tool: one program, not two.
        { kind: 'mcp', name: 'tracker', target: 'copilot', detail: 'stdio', command: 'npx -y @acme/tracker' },
        // Of another package of the project: this plan does not touch it.
        {
          kind: 'mcp',
          name: 'slack',
          target: 'claude',
          detail: 'http',
          command: 'https://mcp.slack.com/mcp',
          alreadyInstalled: true,
        },
      ],
      scan: { blocked: false, summary: { critical: 0, warning: 0, info: 0 }, findings: [] },
      conflicts: [
        { path: 'c', reason: 'modified' },
        { path: '.mcp.json', reason: 'merge' },
      ],
    } as unknown as ChangeData;
    // An online service is told apart by what it is: its address may be in a variable.
    const jfrog = {
      kind: 'mcp',
      name: 'jfrog',
      target: 'claude',
      detail: 'http',
      command: '${JFROG_URL}/mcp',
    };
    expect(planView('add', { ...plan, executables: [jfrog] } as unknown as ChangeData).runs).toEqual([
      { kind: 'mcp', name: 'jfrog', detail: '${JFROG_URL}/mcp (claude, http)', service: true },
    ]);
    // For Claude Code alone, in a project that also has Codex; an older ahub does not say it.
    const several = { ...plan, targets: ['claude', 'codex'] } as ChangeData;
    expect(planView('add', { ...several, appliesTo: ['claude'] }).targets).toEqual(['claude']);
    expect(planView('add', several).targets).toEqual(['claude', 'codex']);
    expect(planView('add', plan)).toMatchObject({
      write: [
        { path: 'a', action: 'create' },
        { path: 'c', action: 'conflict' },
      ],
      remove: [],
      config: [{ path: '.mcp.json', changes: '+ tracker' }],
      runs: [{ kind: 'mcp', name: 'tracker', detail: 'npx -y @acme/tracker (claude, copilot, stdio)' }],
      conflicts: ['c'],
      empty: false,
    });
  });

  it('says what is wrong in what is installed, the dangerous first, with what to do', () => {
    const audited = (name: string, more: object = {}) => ({
      identity: `github.com/a/${name}`,
      name,
      direct: true,
      targets: ['claude'],
      filesChecked: 1,
      findings: [],
      blocked: false,
      edited: [],
      missing: [],
      ...more,
    });
    const trap = {
      severity: 'critical' as const,
      ruleId: 'P',
      path: 'SKILL.md',
      line: 3,
      column: 1,
      message: 'A trap.',
    };
    const view = (packages: object[], unread = false) =>
      checkView({ scope: 'project', problems: false, filesChecked: 1, unread, packages } as never);

    expect(view([])).toEqual({
      tone: 'info',
      text: 'No package is installed here yet.',
      notes: [],
      items: [],
    });
    expect(view([audited('pdf')])).toMatchObject({
      tone: 'ok',
      text: '1 package checked: no known problem.',
      items: [],
    });
    const found = view(
      [
        audited('mine', { edited: ['a', 'b', 'c', 'd'] }),
        audited('torn', { missing: ['x.md'] }),
        audited('bad', { blocked: true, findings: [trap], missing: ['y.md'] }),
        audited('below', { direct: false, withdrawn: { registry: 'agenteca' } }),
      ],
      true,
    );
    expect(found).toMatchObject({ tone: 'danger', text: '2 packages have a serious problem: remove them.' });
    expect(found.notes).toEqual([expect.stringContaining('could not be read')]);
    expect(found.items.map((i) => [i.name, i.removable, i.repairable])).toEqual([
      ['bad', true, false],
      ['below', false, false],
      ['mine', false, false],
      ['torn', false, true],
    ]);
    expect(found.items[0]!.lines[0]).toEqual({ tone: 'danger', text: 'A trap.', detail: 'SKILL.md, line 3' });
    expect(found.items[2]!.lines[0]!.detail).toBe('a, b, c and 1 more');
  });

  it('gives the webview every text it shows', () => {
    const strings = webviewStrings();
    expect(Object.values(strings).every((v) => v.trim().length > 0)).toBe(true);
  });
});

describe('uses of the catalog', () => {
  it('counts the tags of the results, most frequent first, with readable names', () => {
    const found = usages([
      { tags: ['documents', 'data'] },
      { tags: ['documents'] },
      { tags: ['agent-building', 'documents', 'documents'] },
      { tags: ['agent-building'] },
      {},
    ]);
    expect(found).toEqual([
      { tag: 'documents', label: 'Documents', count: 3 },
      { tag: 'agent-building', label: 'Agent building', count: 2 },
      { tag: 'data', label: 'Data', count: 1 },
    ]);
    expect(usageLabel('machine-learning')).toBe('Machine learning');
    expect(usages(Array.from({ length: 12 }, (_, i) => ({ tags: [`tag-${i}`] }))).length).toBe(8);
  });
});

describe('message once a plan is applied', () => {
  const next = 'Open a new conversation with your assistant to use it.';
  it('says what is ready and what to do now', () => {
    expect(doneMessage('add', ['Read PDF files'])).toBe(`“Read PDF files” is installed. ${next}`);
    expect(doneMessage('add', ['a', 'b'])).toBe(`2 packages installed. ${next}`);
    expect(doneMessage('update', ['demo'])).toBe(`“demo” is up to date. ${next}`);
    expect(doneMessage('update', [])).toBe(`Everything is up to date. ${next}`);
    expect(doneMessage('remove', ['demo'])).toBe('“demo” is removed.');
  });
});

describe('without the catalog', () => {
  const failures = [{ registry: 'agenteca', message: 'registry "agenteca" unreachable: fetch failed' }];
  it('says it plainly, with a way to try again and the technical reason apart', () => {
    const u = unreachable({ results: [], failures });
    expect(u?.text).toMatch(/Check your internet connection/);
    expect(u?.text).not.toMatch(/registry|unreachable|fetch/);
    expect(u?.again).toBe('Try again');
    expect(u?.detail).toBe(failures[0]!.message);
  });
  it('says nothing for an empty search, nor when another catalog answered', () => {
    expect(unreachable({ results: [], failures: [] })).toBeUndefined();
    expect(unreachable({ results: [{}], failures })).toBeUndefined();
    expect(unreachable(undefined)).toBeUndefined();
  });
});

describe('what an editor shows first', () => {
  const entry = (name: string, more: object = {}) => ({ name, registry: 'agenteca', ...more });
  const names = (list: { name: string }[]) => list.map((e) => e.name);

  it('puts the packs for those who write code before the others, which keep their order', () => {
    const packs = ['everyday-life', 'sales', 'data', 'development', 'legal', 'security'].map((n) => entry(n));
    expect(names(putFirst(packs, CODE_PACKS))).toEqual([
      'development',
      'security',
      'data',
      'everyday-life',
      'sales',
      'legal',
    ]);
    expect(names(packs)[0]).toBe('everyday-life');
  });

  it('does not move what comes from a private space or from another catalog', () => {
    const list = [
      entry('ours', { space: { name: 'acme' } }),
      entry('docx'),
      entry('code-review', { registry: 'acme' }),
      entry('pdf'),
      entry('code-review'),
    ];
    expect(putFirst(list, ['code-review'])).toEqual([list[0], list[4], list[2], list[1], list[3]]);
  });

  it('changes nothing without the pack, and loses nothing with it', () => {
    const list = [entry('docx'), entry('pdf')];
    expect(putFirst(list, packNames(undefined))).toEqual(list);
    expect(putFirst(list, ['not-listed', 'pdf'])).toHaveLength(2);
  });

  it('follows the order of the pack: its packages, its other tasks, then the software', () => {
    const pack = {
      packages: [entry('superpowers', { choice: { kind: 'task', selected: true } })],
      offered: [
        entry('github', { choice: { kind: 'app', selected: false } }),
        entry('tdd', { choice: { kind: 'task', selected: false } }),
      ],
    } as unknown as PackData;
    expect(packNames(pack)).toEqual(['superpowers', 'tdd', 'github']);
  });
});
