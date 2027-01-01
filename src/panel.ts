import type { PackData } from '@agenteca/cli/client';
import * as vscode from 'vscode';
import { AccountPanel } from './account';
import { t } from './l10n';
import type { LockReading } from './lock';
import type { FromWebview, PanelState, ToolId } from './protocol';
import { type AhubService, type ChangeKind, UserError } from './service';
import { checkView, doneMessage, installedAs, packageView, packView, planView } from './view-model';
import { webviewHtml, webviewOptions } from './webview-host';

const ALL = '*';
const PACK = 'pack:';
const CHECK = 'check:';

/**
 * One panel per package (or per pack: several packages, ticked): its content, then the plan of an installation, update or removal,
 * applied only after the user approves that exact plan (planHash).
 */
class PackagePanel {
  private state: PanelState;
  private kind: ChangeKind = 'add';
  private tools: ToolId[] | undefined;
  private overwrite: string[] = [];
  /** The plan is being applied: what changes in the project comes from here. */
  private applying = false;
  /** The project changed while this page was busy, or showed a plan: it follows once it is free. */
  private behind = false;
  private reads = 0;
  /** What the project calls the package that is shown, whatever its catalog calls it. */
  identity: string | undefined;
  /** The pack that is shown, as its catalog tells it. */
  private packData: PackData | undefined;
  /** In a pack, the packages left ticked. */
  private chosen: string[] = [];
  /** On the page of the check, opens the page of a package with its plan. */
  act: ((ref: string, name: string, action: 'install' | 'update' | 'remove') => void) | undefined;
  titleOf: ((ref: string) => string | undefined) | undefined;
  /** In a pack opened by a link, the names of the packages it ticks. */
  only: string[] | undefined;

  constructor(
    readonly panel: vscode.WebviewPanel,
    private readonly ref: string,
    title: string,
    private readonly webUrl: string | undefined,
    private readonly service: AhubService,
    private readonly lock: LockReading,
    private readonly onChanged: () => void,
    private readonly signIn: () => Promise<void>,
  ) {
    this.state = { title };
    panel.webview.onDidReceiveMessage((m: FromWebview) => void this.receive(m));
  }

  private post(): void {
    void this.panel.webview.postMessage({ type: 'panel', state: this.state });
  }

  private set(changes: Partial<PanelState>): void {
    this.state = { ...this.state, ...changes };
    for (const [k, v] of Object.entries(changes))
      if (v === undefined) delete (this.state as unknown as Record<string, unknown>)[k];
    this.post();
    if (this.behind && !this.held()) void this.projectChanged();
  }

  /** Something was asked on this page, or a plan is shown: it is left alone. */
  private held(): boolean {
    return this.state.plan !== undefined || this.state.busy !== undefined;
  }

  async load(): Promise<void> {
    if (this.ref === ALL) return;
    if (this.ref === CHECK) return this.loadCheck();
    if (this.lock.changed()) this.onChanged();
    if (this.ref.startsWith(PACK)) return this.loadPack();
    this.set({ busy: t('Agenteca: reading the package…') });
    try {
      const [info, installed] = await Promise.all([
        this.service.info(this.ref),
        this.service.installed().catch(() => []),
      ]);
      const there = installedAs(installed, info.identity, this.ref);
      this.identity = there?.identity ?? info.identity;
      // Opened by a link, it is only known by its reference in a catalog.
      const title = info.title ?? (/^(space:|[^/]+@)/.test(this.state.title) ? info.name : undefined);
      if (title) this.panel.title = title;
      this.set({
        ...(title ? { title } : {}),
        pkg: packageView(info, this.ref, there !== undefined, this.webUrl),
        busy: undefined,
        error: undefined,
        signIn: undefined,
      });
    } catch (e) {
      this.fail(e);
    }
  }

  /** Said once by ahub, whether it installed or failed: what it counts, with a way to turn it off at once. */
  private explain(notices: string[]): void {
    for (const notice of notices)
      void vscode.window.showInformationMessage(notice, t('Turn off')).then(async (choice) => {
        if (choice) await this.service.setInstallCount(false).catch(() => undefined);
      });
  }

  private fail(e: unknown): void {
    if (e instanceof UserError) this.explain(e.notices);
    const signIn = e instanceof UserError && e.code === 'AUTH_REQUIRED';
    this.set({
      busy: undefined,
      error: signIn
        ? t('This comes from a private space: sign in with an account that is in this space.')
        : e instanceof Error
          ? e.message
          : String(e),
      signIn: signIn || undefined,
      openFolder: (e instanceof UserError && e.code === 'NO_WORKSPACE') || undefined,
    });
  }

  /** Someone signed in or out: what this panel may show, or install, is no longer the same. */
  async accountChanged(): Promise<void> {
    if (this.ref !== ALL && !this.state.plan && !this.state.busy) await this.load();
  }

  /** The packages of the project changed, from another page or elsewhere: only what depends on it is read again. */
  async projectChanged(): Promise<void> {
    if (this.applying) return;
    this.behind = this.held();
    if (this.ref === CHECK) return this.behind ? undefined : this.loadCheck();
    if (this.behind || !(this.state.pkg || this.packData)) return;
    const read = ++this.reads;
    const installed = await this.service.installed().catch(() => undefined);
    if (!installed || read !== this.reads || this.applying) return;
    this.behind = this.held();
    if (this.behind) return;
    // “… is installed”, said of an earlier change, may have become false.
    const done = undefined;
    if (this.packData) this.set({ pack: packView(this.packData, installed, this.only), done });
    else if (this.state.pkg) {
      const there = installedAs(installed, this.identity ?? '', this.ref);
      this.identity = there?.identity ?? this.identity;
      this.set({ pkg: { ...this.state.pkg, installed: there !== undefined }, done });
    }
  }

  private async loadCheck(): Promise<void> {
    this.set({ busy: t('Checking your packages…') });
    try {
      const check = checkView(await this.service.check(), this.titleOf);
      this.set({ check, busy: undefined, error: undefined });
    } catch (e) {
      this.set({ busy: undefined, error: e instanceof Error ? e.message : String(e) });
    }
  }

  private async loadPack(): Promise<void> {
    this.set({ busy: t('Agenteca: reading the catalog…') });
    try {
      const [pack, installed] = await Promise.all([
        this.service.pack(this.ref.slice(PACK.length)),
        this.service.installed().catch(() => []),
      ]);
      if (!pack) return;
      this.packData = pack;
      this.panel.title = pack.title;
      this.set({
        title: pack.title,
        pack: packView(pack, installed, this.only),
        busy: undefined,
        error: undefined,
      });
    } catch (e) {
      this.set({ busy: undefined, error: e instanceof Error ? e.message : String(e) });
    }
  }

  async start(action: 'install' | 'update' | 'remove', tools?: ToolId[]): Promise<void> {
    const kind = action === 'install' ? 'add' : action;
    // The tools picked for an installation are not those of a later update.
    if (tools || kind !== this.kind) this.tools = tools;
    this.kind = kind;
    this.set({
      busy: t('Agenteca: {0} — computing the plan…', [this.state.title]),
      error: undefined,
      done: undefined,
      chooseTools: undefined,
    });
    try {
      const plan = await this.service.plan(
        this.kind,
        this.packages(),
        this.tools,
        this.overwrite,
        this.pack(),
      );
      this.set({ busy: undefined, plan: planView(this.kind, plan) });
    } catch (e) {
      if (e instanceof UserError && e.code === 'NO_TARGET')
        this.set({ busy: undefined, chooseTools: true, plan: undefined });
      else this.fail(e);
    }
  }

  /** The pack that says how its packages are installed, when its catalog tells it. */
  private pack(): string | undefined {
    return this.state.pack?.items.some((i) => i.group) ? this.ref.slice(PACK.length) : undefined;
  }

  private packages(): string[] {
    if (this.ref.startsWith(PACK)) return this.chosen;
    if (this.ref === ALL) return [];
    return [this.kind === 'add' ? this.ref : (this.identity ?? this.ref)];
  }

  /** Names of the packages of the plan; none when it is about all of them. */
  private titles(): string[] {
    if (this.ref === ALL) return [];
    if (!this.ref.startsWith(PACK)) return [this.state.title];
    return this.chosen.map((ref) => {
      const item = this.state.pack?.items.find((i) => i.ref === ref);
      return item?.title ?? item?.name ?? ref;
    });
  }

  private async apply(planHash: string): Promise<void> {
    if (!this.state.plan || this.state.plan.planHash !== planHash || this.state.plan.scan.blocked) return;
    this.set({ busy: t('Agenteca: {0}…', [this.state.title]) });
    this.applying = true;
    try {
      const done = await this.service.apply(
        this.kind,
        this.packages(),
        planHash,
        this.tools,
        this.overwrite,
        this.pack(),
      );
      this.onChanged();
      this.applying = false;
      this.behind = false;
      this.overwrite = [];
      const message = doneMessage(this.kind, this.titles());
      this.set({
        busy: undefined,
        plan: undefined,
        done: message,
        ...(this.state.pkg ? { pkg: { ...this.state.pkg, installed: this.kind !== 'remove' } } : {}),
      });
      if (this.state.pack) await this.loadPack();
      void vscode.window.showInformationMessage(message);
      this.explain(done.notices);
    } catch (e) {
      this.applying = false;
      this.fail(e);
    }
  }

  private async receive(m: FromWebview): Promise<void> {
    switch (m.type) {
      case 'ready':
        this.post();
        return;
      case 'plan':
        // Only packages of the pack that is shown.
        if (m.refs) this.chosen = m.refs.filter((r) => this.state.pack?.items.some((i) => i.ref === r));
        if (this.state.pack && this.chosen.length === 0) return;
        await this.start(m.action, m.tools);
        return;
      case 'apply':
        await this.apply(m.planHash);
        return;
      case 'overwrite':
        // Agreement to lose these files changes the plan: it is computed again, and that plan is shown.
        this.overwrite = this.state.plan?.conflicts ?? [];
        await this.start(this.kind === 'add' ? 'install' : this.kind);
        return;
      case 'act': {
        const item = this.state.check?.items.find((i) => i.ref === m.ref);
        if (item) this.act?.(item.ref, item.title ?? item.name, m.action);
        return;
      }
      case 'signIn':
        await this.signIn();
        return;
      case 'openFolder':
        // The window starts again in that folder.
        await vscode.commands.executeCommand('vscode.openFolder');
        return;
      case 'cancel':
        this.overwrite = [];
        this.set({ plan: undefined, chooseTools: undefined, error: undefined });
        return;
      case 'openWeb':
        if (/^https?:\/\//.test(m.url)) await vscode.env.openExternal(vscode.Uri.parse(m.url));
        return;
      default:
        return;
    }
  }
}

export class PanelManager {
  private readonly panels = new Map<string, PackagePanel>();
  private account: AccountPanel | undefined;
  /** What the list calls an installed package. */
  titleOf: ((ref: string) => string | undefined) | undefined;
  /** The package of a link, to show once the user is signed in to the site it comes from. */
  private wanted: string | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly service: AhubService,
    private readonly lock: LockReading,
    private readonly onChanged: () => void,
  ) {}

  private window(title: string): vscode.WebviewPanel {
    const panel = vscode.window.createWebviewPanel('agenteca.package', title, vscode.ViewColumn.Active, {
      ...webviewOptions(this.extensionUri),
      retainContextWhenHidden: true,
    });
    panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'media', 'icon.png');
    panel.webview.html = webviewHtml(panel.webview, this.extensionUri, 'panel');
    return panel;
  }

  private create(ref: string, title: string, webUrl: string | undefined): PackagePanel {
    const existing = this.panels.get(ref);
    if (existing) {
      existing.panel.reveal();
      return existing;
    }
    const panel = this.window(title);
    const view = new PackagePanel(
      panel,
      ref,
      title,
      webUrl,
      this.service,
      this.lock,
      () => {
        // Told from here to the lists and to the other pages: the lists do not tell it again.
        this.lock.changed();
        this.onChanged();
        this.projectChanged(view);
      },
      () => this.signIn(),
    );
    this.panels.set(ref, view);
    panel.onDidDispose(() => this.panels.delete(ref));
    return view;
  }

  /** The packages of the project changed: the pages that are open follow, but `by`, which made the change. */
  projectChanged(by?: PackagePanel): void {
    for (const view of this.panels.values()) if (view !== by) void view.projectChanged();
  }

  /**
   * Opens the panel of a package; with `action`, computes its plan at once. `identity` is what the
   * project calls it, when it is installed.
   */
  async open(
    ref: string,
    name: string,
    webUrl?: string,
    action?: 'install' | 'update' | 'remove',
    identity?: string,
  ): Promise<void> {
    const view = this.create(ref, name, webUrl);
    if (identity) view.identity = identity;
    await view.load();
    if (action) await view.start(action);
  }

  /** Opens a pack, `name@registry`: its packages, to install together. `only`: those a link ticks. */
  async openPack(ref: string, title: string, only?: string[]): Promise<void> {
    const view = this.create(`${PACK}${ref}`, title, undefined);
    if (only) view.only = only;
    await view.load();
  }

  private accountPanel(): AccountPanel {
    if (this.account) this.account.panel.reveal();
    else {
      const account = new AccountPanel(this.window(t('Account')), this.service, () => {
        this.onChanged();
        for (const view of this.panels.values()) void view.accountChanged();
        const { wanted } = this;
        this.wanted = undefined;
        if (wanted) void this.open(wanted, wanted);
      });
      account.panel.onDidDispose(() => {
        this.account = undefined;
        this.wanted = undefined;
      });
      this.account = account;
    }
    return this.account;
  }

  /** The account and its private spaces. */
  async openAccount(): Promise<void> {
    await this.accountPanel().load();
  }

  /**
   * A package that could not be read without signing in: goes back to the site where the sign-in has
   * ended, or shows the code to enter on GitHub.
   */
  async signIn(): Promise<void> {
    const known = await this.service.spaces().catch(() => undefined);
    await this.accountPanel().signIn(known?.accounts.find((a) => a.expired)?.url);
  }

  /** A link to a package on the site of a company, `server`: asks the user to sign in there, if needed. */
  async openFrom(server: string, ref: string): Promise<void> {
    const address = (url: string) => url.replace(/\/+$/, '').toLowerCase();
    const known = await this.service.spaces().catch(() => undefined);
    if (known?.accounts.some((a) => !a.expired && address(a.url) === address(server)))
      return this.open(ref, ref);
    const account = this.accountPanel();
    this.wanted = ref;
    await account.askFor(server);
  }

  /** Looks again at what is installed: known traps, files changed or gone, packages that the catalog withdrew. */
  async openCheck(): Promise<void> {
    const view = this.create(CHECK, t('Check my packages'), undefined);
    view.titleOf = (ref) => this.titleOf?.(ref);
    view.act = (ref, name, action) => void this.open(ref, name, undefined, action, ref);
    await view.load();
  }

  async openUpdateAll(): Promise<void> {
    const view = this.create(ALL, t('Update all packages'), undefined);
    await view.start('update');
  }
}
