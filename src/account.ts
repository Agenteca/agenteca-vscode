import * as vscode from 'vscode';
import { t } from './l10n';
import type { AccountView, FromWebview, PanelState } from './protocol';
import { type AhubService, UserError } from './service';
import { accountView, codePlace } from './view-model';

/** The account of the user and their private spaces: signing in, signing out, looking for new spaces. */
export class AccountPanel {
  private state: PanelState = { title: t('Account') };
  /** A sign-in under way: the code shown to the user, and the wait for their agreement. */
  private signing: { server?: string; code?: AccountView['code']; wait: AbortController } | undefined;
  /** The site of a company to sign in to: typed by the user, or given by a link (`asked`). */
  private site: { server: string; asked?: true } | undefined;
  private readId = 0;

  constructor(
    readonly panel: vscode.WebviewPanel,
    private readonly service: AhubService,
    /** Someone signed in or out, or joined a space: what is shown elsewhere depends on it. */
    private readonly onChanged: () => void,
  ) {
    panel.webview.onDidReceiveMessage((m: FromWebview) => void this.receive(m));
    panel.onDidDispose(() => this.stop());
  }

  private set(changes: Partial<PanelState>): void {
    this.state = { ...this.state, ...changes };
    for (const [k, v] of Object.entries(changes))
      if (v === undefined) delete (this.state as unknown as Record<string, unknown>)[k];
    void this.panel.webview.postMessage({ type: 'panel', state: this.state });
  }

  /** A link leads to a package on the site of a company: the user decides whether to sign in there. */
  async askFor(server: string): Promise<void> {
    this.stop();
    this.site = { server, asked: true };
    await this.load();
  }

  /** `ask`: every server signed in to is asked for spaces, not only those where there was one. */
  async load(ask = false): Promise<void> {
    const id = ++this.readId;
    this.set({ busy: ask ? t('Looking for your private spaces…') : t('Loading…'), error: undefined });
    try {
      const account = accountView(await this.service.spaces(ask));
      if (id !== this.readId) return;
      const code = this.signing?.code;
      this.set({ busy: undefined, account: { ...account, ...(code ? { code } : {}), ...this.site } });
    } catch (e) {
      if (id === this.readId)
        this.set({ busy: undefined, error: e instanceof Error ? e.message : String(e) });
    }
  }

  /**
   * Shows a code to enter on GitHub, or on the site of a company (`server`), then waits for the agreement
   * of the user. `work`: with a Google or Microsoft account of their company.
   */
  async signIn(server?: string, work = false): Promise<void> {
    const { site } = this;
    this.stop();
    if (server !== undefined) this.site = site?.server === server ? site : { server };
    const signing: NonNullable<AccountPanel['signing']> = { server, wait: new AbortController() };
    this.signing = signing;
    const { signal } = signing.wait;
    await this.load();
    if (signal.aborted) return;
    this.set({ busy: t('Loading…') });
    try {
      const code = await this.service.beginLogin(server, work);
      if (signal.aborted) return;
      const url = code.verificationUri;
      const { workToo } = code;
      signing.code = { text: code.userCode, url, place: codePlace(url), ...(workToo ? { workToo } : {}) };
      const { account } = this.state;
      this.set({ busy: undefined, ...(account ? { account: { ...account, code: signing.code } } : {}) });
      await this.service.finishLogin(signal, code.server);
      if (signal.aborted) return;
      this.signing = undefined;
      this.site = undefined;
      await this.load();
      this.onChanged();
    } catch (e) {
      if (signal.aborted) return;
      this.signing = undefined;
      const refused = e instanceof UserError && e.code === 'AUTH_REQUIRED';
      if (this.state.account) {
        const { code: _code, ...account } = this.state.account;
        this.set({ account });
      }
      this.set({
        busy: undefined,
        error: refused
          ? t('The sign-in was refused, or the code expired. Choose “Sign in” to try again.')
          : e instanceof Error
            ? e.message
            : String(e),
      });
    }
  }

  /** Stops waiting for the user; also when the panel is closed. */
  private stop(): void {
    this.signing?.wait.abort();
    this.signing = undefined;
    this.site = undefined;
  }

  private async receive(m: FromWebview): Promise<void> {
    switch (m.type) {
      case 'ready':
        this.set({});
        return;
      case 'signIn':
        await this.signIn(m.server?.trim());
        return;
      case 'workSignIn':
        if (this.signing) await this.signIn(this.signing.server, true);
        return;
      case 'cancelSignIn':
        this.stop();
        await this.load();
        return;
      case 'openGitHub': {
        const code = this.signing?.code;
        if (!code) return;
        await vscode.env.clipboard.writeText(code.text);
        if (/^https:\/\//.test(code.url)) await vscode.env.openExternal(vscode.Uri.parse(code.url));
        return;
      }
      case 'signOut':
        try {
          await this.service.logout(m.registry);
          await this.load();
          this.onChanged();
        } catch (e) {
          this.set({ error: e instanceof Error ? e.message : String(e) });
        }
        return;
      case 'readSpaces':
        await this.load(true);
        this.onChanged();
        return;
      case 'openWeb':
        if (/^https?:\/\//.test(m.url)) await vscode.env.openExternal(vscode.Uri.parse(m.url));
        return;
      default:
        return;
    }
  }
}
