import os from 'node:os';
import { AhubClient, AhubClientError, type ChangeData, type Envelope, type Tool } from '@agenteca/cli/client';
import { t } from './l10n';

export interface ServiceConfig {
  /** Program to run: an `ahub` command, or the Node.js runtime of the editor with `binArgs`. */
  ahubPath: string;
  tools: Tool[];
  cwd: string | undefined;
  env?: NodeJS.ProcessEnv;
  /** Prefix arguments (tests: `node` + path of the binary). */
  binArgs?: string[];
}

/**
 * How to run ahub. With no `agenteca.ahubPath`, the copy included in the extension runs on the
 * Node.js of the editor itself (`ELECTRON_RUN_AS_NODE`), so nothing has to be installed.
 */
export function ahubCommand(
  customPath: string,
  included: { script: string; runtime: string },
): { ahubPath: string; binArgs?: string[]; env: NodeJS.ProcessEnv } {
  const custom = customPath.trim();
  if (custom) return { ahubPath: custom, env: {} };
  return { ahubPath: included.runtime, binArgs: [included.script], env: { ELECTRON_RUN_AS_NODE: '1' } };
}

/** Error to show as is to the user. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly plan?: ChangeData,
  ) {
    super(message);
  }
}

export type ChangeKind = 'add' | 'update' | 'remove';

/** Remarks of ahub on the plan itself, to read before agreeing to it. */
const NOTES = new Set(['RENAMED_NOTICE']);

/** Gateway to the CLI: no installation logic here. */
export class AhubService {
  constructor(private readonly config: () => ServiceConfig) {}

  /** Browsing the catalog needs no project folder; installing and listing what is installed do. */
  private client(needsProject = true): AhubClient {
    const c = this.config();
    if (!c.cwd && needsProject)
      throw new UserError(t('Open a project folder to use Agenteca.'), 'NO_WORKSPACE');
    return new AhubClient({
      bin: c.ahubPath || 'ahub',
      cwd: c.cwd ?? os.homedir(),
      ...(c.env ? { env: c.env } : {}),
      ...(c.binArgs ? { binArgs: c.binArgs } : {}),
    });
  }

  private async unwrap<T>(
    run: (client: AhubClient) => Promise<Envelope<T>>,
    needsProject = true,
  ): Promise<Envelope<T>> {
    try {
      return await run(this.client(needsProject));
    } catch (e) {
      if (e instanceof AhubClientError)
        throw new UserError(t('{0}. Setting: "agenteca.ahubPath".', [e.message]), 'AHUB_UNAVAILABLE');
      throw e;
    }
  }

  private data<T>(env: Envelope<T>): T {
    if (!env.ok || env.data === null)
      throw new UserError(env.error?.message ?? t('Unknown error'), env.error?.code ?? 'INTERNAL');
    return env.data;
  }

  async version(): Promise<string> {
    return this.data(await this.unwrap((c) => c.version(), false)).version;
  }
  async installed() {
    return this.data(await this.unwrap((c) => c.list())).packages;
  }
  async outdated() {
    return this.data(await this.unwrap((c) => c.outdated())).packages;
  }
  async search(query: string) {
    return this.data(await this.unwrap((c) => c.search(query), false));
  }
  /** The packs of the catalogs: ready-made sets of packages for a job. */
  async packs() {
    return this.data(await this.unwrap((c) => c.packs(), false)).packs;
  }
  /** One pack, `name@registry`, with its packages. */
  async pack(ref: string) {
    const [name, registry] = ref.split('@');
    const { packs } = this.data(await this.unwrap((c) => c.packs(name, registry ? { registry } : {}), false));
    return packs[0];
  }
  async info(pkg: string) {
    return this.data(await this.unwrap((c) => c.info(pkg, { files: true }), false));
  }

  /**
   * The tools of the settings are those of an installation. `--tool` is the complete list of the tools
   * of a package: with an update, it would take the package out of the others.
   */
  private options(kind: ChangeKind, tools: Tool[] | undefined, overwrite: string[]) {
    const selected = tools ?? (kind === 'add' ? this.config().tools : []);
    return {
      ...(selected.length > 0 ? { tools: selected } : {}),
      ...(overwrite.length > 0 ? { overwrite } : {}),
    };
  }

  /** Packages chosen in a pack, `name@registry`, are asked to that pack: it says how to install them. */
  private asked(packages: string[], pack: string | undefined): [string[], { only?: string[] }] {
    return pack ? [[`pack:${pack}`], { only: packages.map((p) => p.split('@')[0]!) }] : [packages, {}];
  }

  /** Computes the plan. Nothing is written. */
  async plan(
    kind: ChangeKind,
    packages: string[],
    tools?: Tool[],
    overwrite: string[] = [],
    pack?: string,
  ): Promise<ChangeData & { notes: string[] }> {
    const [refs, only] = this.asked(packages, pack);
    const env = await this.unwrap((c) =>
      c.plan(kind, refs, { ...this.options(kind, tools, overwrite), ...only }),
    );
    const notes = env.warnings.filter((w) => NOTES.has(w.code)).map((w) => w.message);
    return { ...this.data(env), notes };
  }

  /**
   * Applies the exact plan that the user has just approved. `notices` are the messages of ahub
   * meant for the user (the one about install counts).
   */
  async apply(
    kind: ChangeKind,
    packages: string[],
    planHash: string,
    tools?: Tool[],
    overwrite: string[] = [],
    pack?: string,
  ): Promise<ChangeData & { notices: string[] }> {
    const [refs, only] = this.asked(packages, pack);
    const env = await this.unwrap((c) =>
      c.apply(kind, refs, planHash, { ...this.options(kind, tools, overwrite), ...only }),
    );
    if (!env.ok)
      throw new UserError(
        env.error?.message ?? t('Unknown error'),
        env.error?.code ?? 'INTERNAL',
        env.data ?? undefined,
      );
    const notices = env.warnings.filter((w) => w.code === 'INSTALL_COUNT_NOTICE').map((w) => w.message);
    return { ...env.data!, notices };
  }

  /** Turns the anonymous install counts of ahub on or off. */
  async setInstallCount(on: boolean): Promise<void> {
    this.data(await this.unwrap((c) => c.setConfig('install-count', on ? 'on' : 'off')));
  }
}
