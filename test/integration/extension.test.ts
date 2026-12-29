import * as assert from 'node:assert';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { promisify } from 'node:util';
import * as vscode from 'vscode';

/** Tests in a real VS Code. Modal dialogs cannot be automated: the full installation path is tested through the service. */
suite('extension Agenteca', () => {
  const workspace = vscode.workspace.workspaceFolders![0]!.uri.fsPath;
  let api: { service: any; panels: any };

  suiteSetup(async () => {
    const ext = vscode.extensions.getExtension('agenteca.agenteca');
    assert.ok(ext, 'extension not found');
    api = await ext.activate();
  });

  test('declares its commands and its views', async () => {
    const commands = await vscode.commands.getCommands(true);
    for (const c of [
      'refresh',
      'search',
      'install',
      'showPackage',
      'update',
      'updateAll',
      'remove',
      'account',
    ]) {
      assert.ok(commands.includes(`agenteca.${c}`), `command agenteca.${c} missing`);
    }
    const manifest = vscode.extensions.getExtension('agenteca.agenteca')!.packageJSON;
    assert.deepStrictEqual(
      manifest.contributes.views.agenteca.map((v: { id: string; type: string }) => [v.id, v.type]),
      [['agenteca.sidebar', 'webview']],
    );
  });

  test('reads its settings and talks to the ahub CLI', async () => {
    const expected = readFileSync(path.join(workspace, '.vscode', 'ahub-version'), 'utf8');
    assert.strictEqual(await api.service.version(), expected);
    assert.deepStrictEqual(await api.service.installed(), []);
  });

  test('runs the ahub included in the extension when no path is set', async () => {
    const config = vscode.workspace.getConfiguration('agenteca');
    const custom = config.get<string>('ahubPath');
    await config.update('ahubPath', '', vscode.ConfigurationTarget.Workspace);
    try {
      const expected = readFileSync(path.join(workspace, '.vscode', 'ahub-version'), 'utf8');
      assert.strictEqual(await api.service.version(), expected);
    } finally {
      await config.update('ahubPath', custom, vscode.ConfigurationTarget.Workspace);
    }
  });

  test('shows a package in its own panel', async () => {
    await vscode.commands.executeCommand('agenteca.showPackage', './local-pkg');
    const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
    assert.ok(tab, 'no tab open');
    assert.ok(tab.input instanceof vscode.TabInputWebview, 'the package is not shown in a webview');
    assert.ok((tab.input as vscode.TabInputWebview).viewType.endsWith('agenteca.package'));
    assert.strictEqual(tab.label, './local-pkg');
  });

  test("installs then removes a package through the extension's service", async () => {
    const plan = await api.service.plan('add', ['./local-pkg']);
    assert.deepStrictEqual(plan.targets, ['claude'], 'the agenteca.tools setting must be applied');
    const skill = path.join(workspace, '.claude', 'skills', 'hello', 'SKILL.md');
    assert.strictEqual(existsSync(skill), false, 'a plan must write nothing');
    await api.service.apply('add', ['./local-pkg'], plan.planHash);
    assert.strictEqual(existsSync(skill), true);
    await vscode.commands.executeCommand('agenteca.refresh');
    assert.deepStrictEqual(
      (await api.service.installed()).map((p: { name: string }) => p.name),
      ['local-pkg'],
    );
    const removal = await api.service.plan('remove', ['./local-pkg']);
    await api.service.apply('remove', ['./local-pkg'], removal.planHash);
    assert.strictEqual(existsSync(skill), false);
  });

  test('a page that is open follows what is done in a terminal', async () => {
    await vscode.commands.executeCommand('agenteca.showPackage', './local-pkg');
    const page = api.panels.panels.get('./local-pkg');
    const sees = async (installed: boolean) => {
      for (const end = Date.now() + 20_000; Date.now() < end; await new Promise((r) => setTimeout(r, 100)))
        if (page.state.pkg?.installed === installed && !page.state.busy) return;
      assert.fail(`the page does not say installed: ${installed}`);
    };
    await sees(false);
    const ahub = (...args: string[]) =>
      promisify(execFile)(path.join(workspace, '.vscode', 'ahub-test.sh'), args, { cwd: workspace });
    await ahub('add', './local-pkg', '--tool', 'claude', '--yes');
    await sees(true);
    // A message about an earlier change goes away with what it said.
    page.set({ done: 'local-pkg is installed.' });
    await ahub('remove', './local-pkg', '--yes');
    await sees(false);
    assert.strictEqual(page.state.done, undefined);
  });

  test('a page that is open follows, whoever sees the change first', async () => {
    await vscode.commands.executeCommand('agenteca.showPackage', './local-pkg');
    const page = api.panels.panels.get('./local-pkg');
    const ahub = (...args: string[]) =>
      promisify(execFile)(path.join(workspace, '.vscode', 'ahub-test.sh'), args, { cwd: workspace });
    const sees = async (installed: boolean, said: string) => {
      for (const end = Date.now() + 20_000; Date.now() < end; await new Promise((r) => setTimeout(r, 50)))
        if (page.state.pkg?.installed === installed && !page.state.busy) return;
      assert.fail(said);
    };
    // The lists are read again before the editor says that the file changed.
    await ahub('add', './local-pkg', '--tool', 'claude', '--yes');
    await vscode.commands.executeCommand('agenteca.refresh');
    await sees(true, 'the lists kept the change for themselves');
    // While the page is busy: it follows once it is free, and says nothing before.
    page.set({ busy: 'test' });
    await ahub('remove', './local-pkg', '--yes');
    await vscode.commands.executeCommand('agenteca.refresh');
    assert.strictEqual(page.state.pkg.installed, true);
    page.set({ busy: undefined });
    await sees(false, 'the page did not follow once it was free');
  });

  test('a page that is open follows what another page does', async () => {
    await vscode.commands.executeCommand('agenteca.showPackage', './local-pkg');
    const page = api.panels.panels.get('./local-pkg');
    await vscode.commands.executeCommand('agenteca.updateAll');
    const other = api.panels.panels.get('*');
    assert.notStrictEqual(page, other);
    let read = 0;
    const { installed } = api.service;
    api.service.installed = async () => [
      { identity: page.identity, name: 'local-pkg', direct: true, source: `test ${++read}` },
    ];
    try {
      other.onChanged();
      for (const end = Date.now() + 10_000; Date.now() < end && !page.state.pkg.installed;)
        await new Promise((r) => setTimeout(r, 50));
      assert.strictEqual(page.state.pkg.installed, true);
    } finally {
      api.service.installed = installed;
    }
  });
});
