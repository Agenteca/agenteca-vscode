import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromWebview, PanelState } from '../../src/protocol';
import { UserError } from '../../src/service';

const editor = vi.hoisted(() => ({ copied: [] as string[], opened: [] as string[] }));
vi.mock('vscode', () => ({
  Uri: { parse: (url: string) => url },
  env: {
    clipboard: { writeText: async (text: string) => void editor.copied.push(text) },
    openExternal: async (url: string) => void editor.opened.push(url),
  },
}));

const { AccountPanel } = await import('../../src/account');

const code = { userCode: 'ABCD-1234', verificationUri: 'https://github.com/login/device', expiresAt: '' };
const bob = {
  accounts: [{ registry: 'agenteca', url: 'https://agenteca.org', login: 'bob' }],
  spaces: [],
  unread: [],
};

function setup(service: Record<string, unknown>) {
  const states: PanelState[] = [];
  let send!: (m: FromWebview) => void;
  let close!: () => void;
  const panel = {
    webview: {
      onDidReceiveMessage: (f: typeof send) => (send = f),
      postMessage: async (m: { state: PanelState }) => states.push(structuredClone(m.state)),
    },
    onDidDispose: (f: typeof close) => (close = f),
  };
  const changed = vi.fn();
  const full = { spaces: vi.fn(async () => bob), beginLogin: vi.fn(async () => code), ...service };
  const account = new AccountPanel(panel as never, full as never, changed);
  return {
    account,
    changed,
    service: full,
    send: (m: FromWebview) => send(m),
    close: () => close(),
    last: () => states.at(-1)!,
  };
}

/** The answer of GitHub, given when the test says so. */
function agreement() {
  let agree!: () => void;
  let signal: AbortSignal | undefined;
  const promise = new Promise<void>((resolve) => (agree = resolve));
  return { finishLogin: vi.fn((s: AbortSignal) => ((signal = s), promise)), agree, signal: () => signal! };
}

describe('account panel', () => {
  beforeEach(() => {
    editor.copied.length = 0;
    editor.opened.length = 0;
  });

  it('shows a code to enter on GitHub, then the account once the user agreed', async () => {
    const github = agreement();
    const { account, changed, last, send } = setup({ finishLogin: github.finishLogin });
    const signing = account.signIn();
    await vi.waitFor(() => expect(last().account?.code?.text).toBe('ABCD-1234'));
    send({ type: 'openGitHub' });
    await vi.waitFor(() => expect(editor.opened).toEqual(['https://github.com/login/device']));
    expect(editor.copied).toEqual(['ABCD-1234']);
    expect(changed).not.toHaveBeenCalled();
    github.agree();
    await signing;
    expect(last().account).toMatchObject({ signedIn: true, accounts: [{ login: 'bob' }] });
    expect(last().account).not.toHaveProperty('code');
    expect(changed).toHaveBeenCalledOnce();
  });

  it('stops waiting for GitHub when the user cancels or closes the panel', async () => {
    for (const stop of ['cancel', 'close'] as const) {
      const github = agreement();
      const { account, changed, last, send, close } = setup({ finishLogin: github.finishLogin });
      const signing = account.signIn();
      await vi.waitFor(() => expect(github.finishLogin).toHaveBeenCalled());
      if (stop === 'cancel') send({ type: 'cancelSignIn' });
      else close();
      expect(github.signal().aborted).toBe(true);
      github.agree();
      await signing;
      expect(changed).not.toHaveBeenCalled();
      if (stop === 'cancel')
        await vi.waitFor(() => expect(last().account && !last().account!.code && !last().busy).toBe(true));
    }
  });

  const site = 'https://agenteca.acme.example';
  const siteCode = { ...code, verificationUri: `${site}/activate`, server: site };

  it('signs in to the site of a company, that a link gave or that the user typed', async () => {
    const agreed = agreement();
    const beginLogin = vi.fn(async () => siteCode);
    const spaces = vi.fn(async () => ({ accounts: [], spaces: [], unread: [] }));
    const { account, last, send } = setup({ beginLogin, spaces, finishLogin: agreed.finishLogin });
    await account.askFor(site);
    // Nothing is sent to an address that only a link gave.
    expect(last().account).toMatchObject({ server: site, asked: true });
    expect(beginLogin).not.toHaveBeenCalled();
    send({ type: 'signIn', server: ` ${site} ` });
    await vi.waitFor(() => expect(last().account?.code?.place).toBe('agenteca.acme.example'));
    expect(beginLogin).toHaveBeenCalledWith(site, false);
    expect(agreed.finishLogin).toHaveBeenCalledWith(expect.anything(), site);
    send({ type: 'openGitHub' });
    await vi.waitFor(() => expect(editor.opened).toEqual([`${site}/activate`]));
    agreed.agree();
    await vi.waitFor(() => expect(last().account).not.toHaveProperty('server'));
  });

  it('changes the code for the one of a work account', async () => {
    const agreed = agreement();
    const beginLogin = vi.fn(async (_server?: string, work?: boolean) =>
      work ? { ...siteCode, server: undefined } : { ...code, workToo: true as const },
    );
    const { account, last, send, changed } = setup({ beginLogin, finishLogin: agreed.finishLogin });
    void account.signIn();
    await vi.waitFor(() => expect(last().account?.code).toMatchObject({ workToo: true }));
    await vi.waitFor(() => expect(agreed.finishLogin).toHaveBeenCalled());
    const first = agreed.signal();
    send({ type: 'workSignIn' });
    await vi.waitFor(() => expect(last().account?.code?.place).toBe('agenteca.acme.example'));
    expect(last().account!.code).not.toHaveProperty('workToo');
    expect(beginLogin).toHaveBeenLastCalledWith(undefined, true);
    expect(first.aborted).toBe(true);
    agreed.agree();
    await vi.waitFor(() => expect(changed).toHaveBeenCalledOnce());
  });

  it('keeps the address typed when there is no site there', async () => {
    const beginLogin = vi.fn(async () => Promise.reject(new UserError('no server there', 'NOT_FOUND')));
    const { account, last } = setup({ beginLogin });
    await account.signIn('agenteca.acme.exemple');
    expect(last()).toMatchObject({
      error: 'no server there',
      account: { server: 'agenteca.acme.exemple' },
    });
    expect(last()).not.toHaveProperty('busy');
  });

  it('says when the sign-in is refused, and lets the user try again', async () => {
    const finishLogin = vi.fn(async () => Promise.reject(new UserError('refused', 'AUTH_REQUIRED')));
    const { account, changed, last } = setup({ finishLogin });
    await account.signIn();
    expect(last().error).toContain('was refused');
    expect(last().account).not.toHaveProperty('code');
    expect(changed).not.toHaveBeenCalled();
  });

  it('signs out, and asks every server for new spaces only when told to', async () => {
    const logout = vi.fn(async () => ({}));
    const { account, changed, send, service } = setup({ logout });
    await account.load();
    send({ type: 'signOut', registry: 'agenteca' });
    await vi.waitFor(() => expect(changed).toHaveBeenCalledOnce());
    expect(logout).toHaveBeenCalledWith('agenteca');
    expect(service.spaces.mock.calls.every(([ask]: unknown[]) => !ask)).toBe(true);
    send({ type: 'readSpaces' });
    await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(2));
    expect(service.spaces).toHaveBeenLastCalledWith(true);
  });
});
