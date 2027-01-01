import type { Tool } from '@agenteca/cli/client';
import * as vscode from 'vscode';
import { ahubLanguage, setTranslator, t } from './l10n';
import { LockReading } from './lock';
import { siteOf } from './model';
import { PanelManager } from './panel';
import { AhubService, ahubCommand } from './service';
import { SidebarProvider } from './sidebar';

export interface ExtensionApi {
  /** For the integration tests. */
  service: AhubService;
  panels: PanelManager;
}

/** A command receives either a reference or an item with one. */
type Target = string | { ref: string; label?: string; name?: string } | undefined;
const refOf = (target: Target): string | undefined => (typeof target === 'string' ? target : target?.ref);
const nameOf = (target: Target): string =>
  typeof target === 'string' ? target : (target?.name ?? target?.label ?? target?.ref ?? '');

export function activate(context: vscode.ExtensionContext): ExtensionApi {
  setTranslator((message, args) => vscode.l10n.t(message, ...args));
  const folder = () => vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const service = new AhubService(() => {
    const config = vscode.workspace.getConfiguration('agenteca');
    const command = ahubCommand(config.get<string>('ahubPath', ''), {
      script: vscode.Uri.joinPath(context.extensionUri, 'dist', 'ahub', 'ahub.cjs').fsPath,
      runtime: process.execPath,
    });
    return {
      ahubPath: command.ahubPath,
      ...(command.binArgs ? { binArgs: command.binArgs } : {}),
      tools: config.get<Tool[]>('tools', []),
      cwd: folder(),
      // ahub answers in the language of the editor.
      env: { ...process.env, ...command.env, AHUB_LANG: ahubLanguage(vscode.env.language) },
    };
  });
  // The panels tell the sidebar to read the state again after a change; the sidebar opens panels.
  const views: { sidebar?: SidebarProvider } = {};
  const lock = new LockReading(folder);
  const panels = new PanelManager(context.extensionUri, service, lock, () => void views.sidebar?.refresh());
  const sidebar = new SidebarProvider(context.extensionUri, service, panels, lock);
  views.sidebar = sidebar;
  const refresh = () => void sidebar.refresh();

  const guard = async (action: () => Promise<void>): Promise<void> => {
    try {
      await action();
    } catch (e) {
      void vscode.window.showErrorMessage(`Agenteca: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const askRef = () =>
    vscode.window.showInputBox({
      title: t('Install a package'),
      prompt: t('owner/repo, owner/repo@tag, git URL, local path, or name@registry'),
      placeHolder: 'acme/code-review@v1.2.0',
      ignoreFocusOut: true,
    });

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(SidebarProvider.viewId, sidebar, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('agenteca.refresh', refresh),
    vscode.commands.registerCommand('agenteca.search', () =>
      guard(async () => {
        const query = await vscode.window.showInputBox({
          title: t('Search the catalog'),
          prompt: t('Words to search for (empty: the whole catalog)'),
        });
        if (query !== undefined) await sidebar.search(query);
      }),
    ),
    vscode.commands.registerCommand('agenteca.showPackage', (target?: Target) =>
      guard(async () => {
        const ref = refOf(target);
        if (ref) await panels.open(ref, nameOf(target));
      }),
    ),
    vscode.commands.registerCommand('agenteca.install', (target?: Target) =>
      guard(async () => {
        const ref = refOf(target) ?? (await askRef())?.trim();
        if (ref) await panels.open(ref, nameOf(target) || ref, undefined, 'install');
      }),
    ),
    vscode.commands.registerCommand('agenteca.update', (target?: Target) =>
      guard(async () => {
        const ref = refOf(target);
        if (ref) await panels.open(ref, nameOf(target), undefined, 'update');
      }),
    ),
    vscode.commands.registerCommand('agenteca.account', () => guard(() => panels.openAccount())),
    vscode.commands.registerCommand('agenteca.check', () => guard(() => panels.openCheck())),
    vscode.commands.registerCommand('agenteca.updateAll', () => guard(() => panels.openUpdateAll())),
    vscode.commands.registerCommand('agenteca.remove', (target?: Target) =>
      guard(async () => {
        const ref = refOf(target);
        if (ref) await panels.open(ref, nameOf(target), undefined, 'remove');
      }),
    ),
    // Links of the catalog site: vscode://agenteca.agenteca/open?package=<name>, or ?pack=<name>
    // with, in &only=<names>, what the user ticked there. &server=<address>: the package is on the site of a
    // company, where the user is first asked to sign in. The package or the pack is only shown; installing still goes through a plan and the user's agreement.
    vscode.window.registerUriHandler({
      handleUri: (uri) =>
        guard(async () => {
          const query = new URLSearchParams(uri.query);
          const name = query.get('package');
          const pack = query.get('pack');
          const server = siteOf(query.get('server'));
          if (uri.path === '/open' && pack && /^[a-z0-9][a-z0-9-]{0,62}$/.test(pack))
            await panels.openPack(`${pack}@agenteca`, pack, namesOf(query.get('only')));
          else if (
            uri.path === '/open' &&
            name &&
            // A package, or one of a private space: `space:acme-1a2b3c4d/12`.
            /^(?:[A-Za-z0-9@/._-]{1,200}|space:[a-z0-9][a-z0-9-]{0,62}\/\d{1,10})$/.test(name)
          )
            await (server ? panels.openFrom(server, name) : panels.open(name, name));
        }),
    }),
    vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration('agenteca') && refresh()),
  );

  // Packages are also changed elsewhere: by `ahub` in a terminal, an AI assistant, or another git branch.
  let pause: NodeJS.Timeout | undefined;
  const follow = () => {
    clearTimeout(pause);
    // The file may be written in several times.
    pause = setTimeout(() => {
      if (!lock.changed()) return;
      refresh();
      panels.projectChanged();
    }, 300);
  };
  const watcher = vscode.workspace.createFileSystemWatcher('**/apm.lock.yaml');
  context.subscriptions.push(
    watcher,
    watcher.onDidChange(follow),
    watcher.onDidCreate(follow),
    watcher.onDidDelete(follow),
    { dispose: () => clearTimeout(pause) },
  );
  return { service, panels };
}

/** The names of a link, separated by commas; those of an unexpected shape are left out. */
function namesOf(list: string | null): string[] | undefined {
  const names = (list ?? '').split(',').filter((n) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(n));
  return names.length > 0 ? names : undefined;
}

export function deactivate(): void {
  // Nothing to release: everything is in context.subscriptions.
}
