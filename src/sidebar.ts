import * as vscode from 'vscode';
import type { InstalledPackageData, SearchResultData } from '@agenteca/cli/client';
import type { LockReading } from './lock';
import type { PanelManager } from './panel';
import type { FromWebview, SidebarState } from './protocol';
import type { AhubService } from './service';
import { UserError } from './service';
import {
  CODE_PACKS,
  catalogCards,
  catalogIdentity,
  installedAs,
  alertOf,
  checkView,
  catalogRef,
  entriesOf,
  installedCards,
  limitLines,
  unreachable,
  packCards,
  packNames,
  putFirst,
  updateCards,
  usages,
} from './view-model';
import { Watch } from './watch';
import { webviewHtml, webviewOptions } from './webview-host';

/** Catalog, installed packages and updates, in one webview of the sidebar. */
export class SidebarProvider implements vscode.WebviewViewProvider {
  static readonly viewId = 'agenteca.sidebar';
  private view: vscode.WebviewView | undefined;
  private state: SidebarState = {
    tab: 'catalog',
    query: '',
    tools: [],
    usages: [],
    loading: true,
    catalog: [],
    packs: [],
    installed: [],
    updates: [],
    warnings: [],
    limits: [],
  };
  private results: SearchResultData[] = [];
  /** The whole catalog, read at the start: the names of the installed packages come from it. */
  private directory: SearchResultData[] = [];
  private installedData: InstalledPackageData[] = [];
  private loadId = 0;
  private readonly watch = new Watch(
    async () => alertOf(checkView(await this.service.check())),
    (alert) => {
      this.state = { ...this.state, alert };
      this.post();
    },
  );

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly service: AhubService,
    private readonly panels: PanelManager,
    private readonly lock: LockReading,
  ) {
    panels.titleOf = (ref) => entriesOf(this.directory)(ref).title;
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = webviewOptions(this.extensionUri);
    view.webview.html = webviewHtml(view.webview, this.extensionUri, 'sidebar');
    view.webview.onDidReceiveMessage((m: FromWebview) => void this.receive(m));
    view.onDidChangeVisibility(() => view.visible && this.post());
  }

  /** Shows the catalog searched for `query`. */
  async search(query: string): Promise<void> {
    this.state = { ...this.state, tab: 'catalog', query };
    await vscode.commands.executeCommand(`${SidebarProvider.viewId}.focus`);
    await this.load();
  }

  async refresh(): Promise<void> {
    await this.load();
  }

  private post(): void {
    void this.view?.webview.postMessage({ type: 'sidebar', state: this.state });
  }

  private filtered() {
    const { tools, usage } = this.state;
    const visible = this.results.filter(
      (r) =>
        (tools.length === 0 || r.tools?.some((x) => (tools as string[]).includes(x))) &&
        (!usage || r.tags?.includes(usage)),
    );
    return catalogCards(visible, this.installedData);
  }

  private async load(): Promise<void> {
    const id = ++this.loadId;
    if (this.lock.changed()) this.panels.projectChanged();
    this.state = { ...this.state, loading: true };
    this.post();
    const failure = (e: unknown) => {
      if (e instanceof UserError && (e.code === 'NO_WORKSPACE' || e.code === 'NOT_FOUND')) return undefined;
      return e instanceof Error ? e.message : String(e);
    };
    let error: string | undefined;
    const { query } = this.state;
    const [installed, outdated, found, packs, whole, account, code] = await Promise.all([
      this.service.installed().catch((e: unknown) => ((error ??= failure(e)), [])),
      this.service.outdated().catch((e: unknown) => ((error ??= failure(e)), [])),
      this.service.search(query).catch((e: unknown) => ((error ??= failure(e)), undefined)),
      // Without the packs, the rest works: the search says when the catalog is unreachable.
      this.service.packs().catch(() => []),
      // A search typed before the first list came: the installed ones need it for their clear names.
      query && this.directory.length === 0 ? this.service.search('').catch(() => undefined) : undefined,
      // Who is signed in: read on this computer, and only sent where there is a private space.
      this.service.spaces().catch(() => undefined),
      // What an editor shows first when nothing is searched; without it, the order of the catalog.
      query ? undefined : this.service.pack('development@agenteca').catch(() => undefined),
    ]);
    if (id !== this.loadId) return;
    this.installedData = installed;
    this.results = putFirst(found?.results ?? [], packNames(code));
    this.directory = (query ? whole : found)?.results ?? this.directory;
    const foundUsages = usages(this.results);
    const usage = foundUsages.some((u) => u.tag === this.state.usage) ? this.state.usage : undefined;
    const offline = unreachable(found);
    this.state = {
      ...this.state,
      usages: foundUsages,
      usage,
      loading: false,
      ...(error ? { error } : { error: undefined }),
      packs: packCards(putFirst(packs, CODE_PACKS)),
      installed: installedCards(installed, this.directory),
      updates: updateCards(outdated, this.directory),
      catalog: this.filtered(),
      unreachable: offline,
      warnings: [
        ...(found?.unread ?? []),
        ...((!offline && found?.failures.map((f) => `${f.registry}: ${f.message}`)) || []),
      ],
      limits: limitLines(found?.limits, found?.hidden),
      login: (account?.accounts.find((a) => a.registry === 'agenteca') ?? account?.accounts[0])?.login,
    };
    this.post();
    void this.watch.follow(undefined, installed);
  }

  /** Opens the page of a line of the lists; with `action`, computes its plan at once. */
  private async open(ref: string, action?: 'install' | 'update' | 'remove'): Promise<void> {
    const { catalog, installed, updates } = this.state;
    const card = [...catalog, ...installed, ...updates].find((c) => c.ref === ref);
    const entry = this.directory.find((r) => catalogRef(r) === ref);
    // Known from here, a package can be removed even when its page cannot be read.
    const there = installedAs(this.installedData, entry ? catalogIdentity(entry.source) : ref, ref);
    await this.panels.open(
      ref,
      card?.title ?? card?.name ?? ref,
      card?.webUrl ?? entry?.webUrl,
      action,
      there?.identity,
    );
  }

  private async receive(m: FromWebview): Promise<void> {
    switch (m.type) {
      case 'ready':
        this.post();
        await this.load();
        return;
      case 'tab':
        this.state = { ...this.state, tab: m.tab };
        this.post();
        return;
      case 'search':
        this.state = { ...this.state, query: m.query, tools: m.tools };
        await this.load();
        return;
      case 'refresh':
        await this.load();
        return;
      case 'usage':
        this.state = { ...this.state, usage: m.tag };
        this.state = { ...this.state, catalog: this.filtered() };
        this.post();
        return;
      case 'open':
        await this.open(m.ref);
        return;
      case 'openPack':
        await this.panels.openPack(m.ref, this.state.packs.find((p) => p.ref === m.ref)?.title ?? m.ref);
        return;
      case 'act':
        await this.open(m.ref, m.action);
        return;
      case 'account':
        await this.panels.openAccount();
        return;
      case 'check':
        await this.panels.openCheck();
        return;
      case 'updateAll':
        await this.panels.openUpdateAll();
        return;
      case 'openWeb':
        if (/^https?:\/\//.test(m.url)) await vscode.env.openExternal(vscode.Uri.parse(m.url));
        return;
      default:
        return;
    }
  }
}
