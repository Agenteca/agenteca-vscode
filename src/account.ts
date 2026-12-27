import * as vscode from 'vscode';
import { t } from './l10n';
import type { AccountView, FromWebview, PanelState } from './protocol';
import { type AhubService, UserError } from './service';
import { accountView } from './view-model';

/** The account of the user and their private spaces: signing in, signing out, looking for new spaces. */
export class AccountPanel {
  private state: PanelState = { title: t('Account') };
  /** A sign-in under way: the code shown to the user, and the wait for their agreement on GitHub. */
  private signing: { code?: AccountView['code']; wait: AbortController } | undefined;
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

  /** `ask`: every server signed in to is asked for spaces, not only those where there was one. */
  async load(ask = false): Promise<void> {
    const id = ++this.readId;
    this.set({ busy: ask ? t('Looking for your private spaces…') : t('Loading…'), error: undefined });
    try {
      const account = accountView(await this.service.spaces(ask));
      if (id !== this.readId) return;
      const code = this.signing?.code;
      this.set({ busy: undefined, account: { ...account, ...(code ? { code } : {}) } });
    } catch (e) {
      if (id === this.readId)
        this.set({ busy: undefined, error: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Shows a code to enter on GitHub, then waits for the agreement of the user. */
  async signIn(): Promise<void> {
    this.stop();
    const signing: NonNullable<AccountPanel['signing']> = { wait: new AbortController() };
    this.signing = signing;
    const { signal } = signing.wait;
    await this.load();
    try {
      const code = await this.service.beginLogin();
      if (signal.aborted) return;
      signing.code = { text: code.userCode, url: code.verificationUri };
      if (this.state.account) this.set({ account: { ...this.state.account, code: signing.code } });
      await this.service.finishLogin(signal);
      if (signal.aborted) return;
      this.signing = undefined;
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
        error: refused
          ? t('The sign-in was refused on GitHub, or the code expired. Choose “Sign in” to try again.')
          : e instanceof Error
            ? e.message
            : String(e),
      });
    }
  }

  /** Stops waiting for GitHub; also when the panel is closed. */
  private stop(): void {
    this.signing?.wait.abort();
    this.signing = undefined;
  }

  private async receive(m: FromWebview): Promise<void> {
    switch (m.type) {
      case 'ready':
        this.set({});
        return;
      case 'signIn':
        await this.signIn();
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
