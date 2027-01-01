import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Tool } from '@agenteca/cli/client';
import { AhubService, ahubCommand, UserError } from '../../src/service';

const require = createRequire(import.meta.url);
const BIN = path.join(path.dirname(require.resolve('@agenteca/cli')), 'bin.js');
const AHUB_VERSION = (
  JSON.parse(readFileSync(path.join(path.dirname(BIN), '..', 'package.json'), 'utf8')) as { version: string }
).version;
const created: string[] = [];
afterAll(async () => {
  await Promise.all(created.map((d) => rm(d, { recursive: true, force: true })));
});

async function project(tools: Tool[] = []): Promise<{ cwd: string; service: AhubService }> {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'agenteca-vscode-'));
  created.push(cwd);
  await mkdir(path.join(cwd, 'local-pkg', '.apm', 'skills', 'hello'), { recursive: true });
  await writeFile(
    path.join(cwd, 'local-pkg', 'apm.yml'),
    'name: local-pkg\nversion: 1.0.0\ndescription: Paquet local\n',
  );
  await writeFile(
    path.join(cwd, 'local-pkg', '.apm', 'skills', 'hello', 'SKILL.md'),
    '---\nname: hello\ndescription: Dit bonjour.\n---\nBonjour.\n',
  );
  const env = {
    PATH: process.env.PATH,
    AHUB_HOME: path.join(cwd, '.home'),
    AHUB_CACHE_DIR: path.join(cwd, '.cache'),
  };
  return {
    cwd,
    service: new AhubService(() => ({ ahubPath: process.execPath, binArgs: [BIN], tools, cwd, env })),
  };
}

describe('service (vraie CLI ahub)', () => {
  it('an error carries what ahub had to say to the user', async () => {
    const { cwd } = await project();
    const envelope = {
      ...{ schemaVersion: '1.10', command: 'add', ok: false, data: null },
      error: { code: 'RESOLUTION_FAILED', message: 'no answer' },
      warnings: [
        { code: 'INSTALL_COUNT_NOTICE', message: 'Counts…' },
        { code: 'OTHER', message: 'something else' },
      ],
    };
    const script = path.join(cwd, 'ahub.cjs');
    await writeFile(
      script,
      `process.stdout.write(${JSON.stringify(JSON.stringify(envelope))}); process.exitCode = 1;`,
    );
    const service = new AhubService(() => ({
      ahubPath: process.execPath,
      binArgs: [script],
      tools: [],
      cwd,
    }));
    const said = { code: 'RESOLUTION_FAILED', notices: ['Counts…'] };
    await expect(service.plan('add', ['x@y'])).rejects.toMatchObject(said);
    await expect(service.apply('add', ['x@y'], 'f'.repeat(64))).rejects.toMatchObject(said);
  });

  it('plans then applies, and reads the state again', async () => {
    const { cwd, service } = await project();
    expect(await service.version()).toBe(AHUB_VERSION);
    expect(await service.installed()).toEqual([]);

    const plan = await service.plan('add', ['./local-pkg'], ['claude']);
    expect(plan.files.map((f) => f.path)).toEqual(['.claude/skills/hello/SKILL.md']);
    expect(existsSync(path.join(cwd, '.claude'))).toBe(false);

    await expect(service.apply('add', ['./local-pkg'], 'f'.repeat(64), ['claude'])).rejects.toMatchObject({
      code: 'PLAN_CHANGED',
    });
    const done = await service.apply('add', ['./local-pkg'], plan.planHash, ['claude']);
    expect(done.applied).toBe(true);
    // No Agenteca catalog in this project: no notice about install counts.
    expect(done.notices).toEqual([]);
    expect(existsSync(path.join(cwd, '.claude/skills/hello/SKILL.md'))).toBe(true);
    expect((await service.installed()).map((p) => p.name)).toEqual(['local-pkg']);
    expect(
      (await service.info('./local-pkg')).files.find((f) => f.path.endsWith('SKILL.md'))!.text,
    ).toContain('Bonjour.');
  });

  it('says once that a sign-in has ended: on its account, when ahub gives it', async () => {
    const { cwd } = await project();
    const fake = path.join(cwd, 'ahub.cjs');
    const service = new AhubService(() => ({ ahubPath: process.execPath, binArgs: [fake], tools: [], cwd }));
    const answer = async (account: object) => {
      const envelope = {
        schemaVersion: '1.9',
        command: 'spaces',
        ok: true,
        data: {
          accounts: [{ registry: 'acme', url: 'https://a.example', login: 'lea', ...account }],
          spaces: [],
        },
        warnings: [{ code: 'SIGN_IN_EXPIRED', message: 'x' }],
        error: null,
      };
      await writeFile(fake, `console.log(${JSON.stringify(JSON.stringify(envelope))})`);
      return (await service.spaces()).unread;
    };
    expect(await answer({ expired: true })).toEqual([]);
    expect(await answer({})).toEqual([expect.stringContaining('no longer valid')]);
  });

  it('says in the plan what will not be installed', async () => {
    const { cwd } = await project();
    const fake = path.join(cwd, 'ahub.cjs');
    const envelope = {
      ...{ schemaVersion: '1.12', command: 'add', ok: true, data: { packages: [] }, error: null },
      warnings: [
        { code: 'HOOK_SCRIPT_BUNDLE_UNSUPPORTED', message: 'for the author' },
        { code: 'PARTS_NOT_INSTALLED_NOTICE', message: 'not its automations' },
        { code: 'MCP_VALUE_NEEDED_NOTICE', message: 'needs X_URL' },
      ],
    };
    await writeFile(fake, `console.log(${JSON.stringify(JSON.stringify(envelope))})`);
    const service = new AhubService(() => ({
      ahubPath: process.execPath,
      binArgs: [fake],
      tools: [],
      cwd,
    }));
    expect((await service.plan('add', ['x@y'])).notes).toEqual(['not its automations', 'needs X_URL']);
  });

  it('says in the plan which names change, and not afterwards', async () => {
    const { cwd, service } = await project(['claude']);
    const twin = path.join(cwd, 'twin/skills/hello');
    await mkdir(twin, { recursive: true });
    await writeFile(path.join(twin, 'SKILL.md'), '---\nname: hello\ndescription: Other.\n---\nOther.\n');
    const plan = await service.plan('add', ['./local-pkg', './twin']);
    expect(plan.notes).toEqual([expect.stringContaining('hello → twin-hello')]);
    const done = await service.apply('add', ['./local-pkg', './twin'], plan.planHash);
    expect(done.notices).toEqual([]);
    expect(existsSync(path.join(cwd, '.claude/skills/twin-hello/SKILL.md'))).toBe(true);
  });

  it('uses the tools of the settings to install, and never takes a package out of the others', async () => {
    const { cwd, service } = await project(['claude']);
    const files = async (tools?: Tool[]) =>
      (await service.plan('add', ['./local-pkg'], tools)).files.map((f) => f.path).sort();
    expect(await files()).toEqual(['.claude/skills/hello/SKILL.md']);

    const both: Tool[] = ['claude', 'cursor'];
    const plan = await service.plan('add', ['./local-pkg'], both);
    await service.apply('add', ['./local-pkg'], plan.planHash, both);
    const installed = async () => (await service.installed()).map((p) => [...(p.targets ?? [])].sort());
    expect(await installed()).toEqual([both]);

    await writeFile(
      path.join(cwd, 'local-pkg', '.apm', 'skills', 'hello', 'SKILL.md'),
      '---\nname: hello\ndescription: Dit bonjour.\n---\nBonjour à tous.\n',
    );
    for (const packages of [['./local-pkg'], []]) {
      const update = await service.plan('update', packages);
      expect(update.removals).toEqual([]);
      await service.apply('update', packages, update.planHash);
      expect(await installed()).toEqual([both]);
    }
  });

  it('turns errors into messages for the user', async () => {
    const { service } = await project();
    // With no target tool detected or chosen: the extension then offers to choose.
    await expect(service.plan('add', ['./local-pkg'])).rejects.toMatchObject({ code: 'NO_TARGET' });
    await expect(service.plan('remove', ['absent'], ['claude'])).rejects.toBeInstanceOf(UserError);
    const noFolder = new AhubService(() => ({ ahubPath: 'ahub', tools: [], cwd: undefined }));
    await expect(noFolder.installed()).rejects.toMatchObject({ code: 'NO_WORKSPACE' });
    const missing = new AhubService(() => ({ ahubPath: 'ahub-introuvable', tools: [], cwd: os.tmpdir() }));
    await expect(missing.version()).rejects.toMatchObject({
      code: 'AHUB_UNAVAILABLE',
      message: expect.stringContaining('agenteca.ahubPath'),
    });
  });
});

describe('ahub included in the extension', () => {
  const INCLUDED = path.join(path.dirname(require.resolve('@agenteca/cli')), '..', 'bundle', 'ahub.cjs');

  it('runs the included copy with the Node.js of the editor unless a path is set', () => {
    expect(ahubCommand('', { script: '/ext/dist/ahub/ahub.cjs', runtime: '/code' })).toEqual({
      ahubPath: '/code',
      binArgs: ['/ext/dist/ahub/ahub.cjs'],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    });
    expect(ahubCommand('  /usr/local/bin/ahub ', { script: '/x', runtime: '/code' })).toEqual({
      ahubPath: '/usr/local/bin/ahub',
      env: {},
    });
  });

  it('answers through the included copy, and browses without a project folder', async () => {
    expect(existsSync(INCLUDED)).toBe(true);
    const home = await mkdtemp(path.join(os.tmpdir(), 'agenteca-vscode-home-'));
    created.push(home);
    const command = ahubCommand('', { script: INCLUDED, runtime: process.execPath });
    const service = new AhubService(() => ({
      ahubPath: command.ahubPath,
      binArgs: command.binArgs,
      tools: [],
      cwd: undefined,
      env: {
        PATH: process.env.PATH,
        AHUB_HOME: path.join(home, '.home'),
        AHUB_CACHE_DIR: path.join(home, '.cache'),
        AHUB_DEFAULT_REGISTRY: '',
        ...command.env,
      },
    }));
    expect(await service.version()).toBe(AHUB_VERSION);
    expect((await service.search('pdf')).results).toEqual([]);
    await expect(service.installed()).rejects.toMatchObject({ code: 'NO_WORKSPACE' });
  });
});
