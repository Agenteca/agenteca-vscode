/**
 * Messages and data exchanged between the extension and its webviews (sidebar and package
 * panel). Only plain data crosses: the webviews never run ahub and never receive a function.
 */

export type ToolId =
  | 'claude'
  | 'codex'
  | 'copilot'
  | 'cursor'
  | 'opencode'
  | 'antigravity'
  | 'codebuddy'
  | 'deepseek'
  | 'gemini'
  | 'junie'
  | 'kimi'
  | 'mistral'
  | 'qoder'
  | 'qwen'
  | 'trae'
  | 'zcode'
  | 'agent-skills';

export interface Card {
  /** Reference passed to ahub (identity, name@registry…). */
  ref: string;
  name: string;
  /** What it does in a few words, from its catalog: shown first, `name` stays in small print. */
  title?: string;
  description: string;
  /** Short line under the name: version, tools or "1.0.0 → 1.1.0". */
  meta: string;
  tools: ToolId[];
  /** Page of the package on the catalog site, when known. */
  webUrl?: string;
  /** Stars of its GitHub repository, given by an Agenteca catalog (only when there are some). */
  stars?: number;
  /** Ratings left on an Agenteca catalog (only when there are some). */
  rating?: { average: number; count: number };
  /** Installs reported to an Agenteca catalog (only when there are some). */
  installs?: number;
  /** Name of the private space it comes from. */
  space?: string;
  action: 'install' | 'installed' | 'update' | 'remove';
}

/** A use (tag of the catalog) and how many of the results have it. */
export interface Usage {
  tag: string;
  label: string;
  count: number;
}

/** A ready-made set of packages for a job, from a catalog. */
export interface PackCard {
  /** `name@registry`. */
  ref: string;
  name: string;
  title: string;
  description: string;
  count: number;
}

export interface SidebarState {
  tab: 'catalog' | 'packs' | 'installed' | 'updates';
  query: string;
  tools: ToolId[];
  /** Uses found in the results, most frequent first, to explore the catalog. */
  usages: Usage[];
  /** Use that filters the results, if one is chosen. */
  usage?: string;
  loading: boolean;
  error?: string;
  /** What puts the error right, in the JetBrains plugin: a page to open, then another try. */
  fix?: {
    text: string;
    url: string;
    again: string;
    /** Offers to do it for the person, after [note] said what that means. */
    get?: string;
    note?: string;
    /** It is being done: nothing to click. */
    busy?: string;
  };
  catalog: Card[];
  packs: PackCard[];
  installed: Card[];
  updates: Card[];
  /** No catalog answered: why the list is empty, and a way to try again. `detail` is the technical reason. */
  unreachable?: { text: string; note: string; detail: string; again: string };
  /** Registries that could not be read, as short messages. */
  warnings: string[];
  /** What the private spaces of the user let them install from the public catalog. */
  limits: string[];
  /** Who is signed in to the official catalog; nothing when nobody is. */
  login?: string;
  /** Something installed is dangerous, or was withdrawn for that: said without being asked. */
  alert?: string;
}

export interface PackageView {
  ref: string;
  name: string;
  /** What it does in a few words, from its catalog: shown first, `name` stays in small print. */
  title?: string;
  version?: string;
  description?: string;
  license?: string;
  source: string;
  commit?: string;
  webUrl?: string;
  /** Name of the private space it comes from. */
  space?: string;
  /** Why a private space of the user does not let them install it. */
  refused?: string;
  installed: boolean;
  contents: Array<{ label: string; items: string[] }>;
  runs: Array<{ kind: 'hook' | 'mcp'; name: string; detail: string }>;
  scan: {
    blocked: boolean;
    critical: number;
    warning: number;
    findings: Array<{ severity: string; where: string; message: string }>;
  };
  files: Array<{ path: string; size: number; text?: string }>;
}

/** The packages of a pack; the ones to install are ticked in the page. */
export interface PackView {
  description?: string;
  /** Page of the pack on the catalog site. */
  webUrl?: string;
  items: Array<{
    ref: string;
    name: string;
    title?: string;
    description: string;
    installed: boolean;
    /** Ticked when the pack opens; the user changes it in the page. */
    selected: boolean;
    /** Something to have done, or a software to connect to, when the catalog says it. */
    group?: 'task' | 'app';
  }>;
}

export interface PlanView {
  kind: 'add' | 'update' | 'remove';
  planHash: string;
  targets: string[];
  write: Array<{ path: string; action: 'create' | 'update' | 'conflict' }>;
  remove: Array<{ path: string; conflict: boolean }>;
  config: Array<{ path: string; changes: string }>;
  /** `service`: an online one, nothing starts on the computer. Its address may be in a variable. */
  runs: Array<{ kind: 'hook' | 'mcp'; name: string; detail: string; service?: boolean }>;
  scan: {
    blocked: boolean;
    critical: number;
    warning: number;
    findings: Array<{ severity: string; where: string; message: string }>;
  };
  conflicts: string[];
  /** What a private space of the user holds back: not updated, or not for one more tool. */
  held: string[];
  /** What else to know before agreeing, such as the names that change. */
  notes: string[];
  empty: boolean;
}

/** What looking again at the installed packages found. */
export interface CheckView {
  /** The answer for all of them. */
  tone: 'ok' | 'info' | 'danger';
  text: string;
  /** What the answer does not say, or what could not be looked at. */
  notes: string[];
  /** The packages there is something to say about, the dangerous ones first. */
  items: Array<{
    ref: string;
    name: string;
    /** What it does in a few words, from its catalog, as in the list. */
    title?: string;
    lines: Array<{ tone: 'info' | 'warning' | 'danger'; text: string; detail?: string }>;
    /** It is dangerous, and was installed for itself, not along with another one. */
    removable: boolean;
    /** Some of its files are gone: an update puts them back. */
    repairable: boolean;
  }>;
}

/** Who is signed in, and what their private spaces let them do. */
export interface AccountView {
  /**
   * `registry`: what to sign out of. `where`: the server, when it is not the official one. `expired`: the
   * user has to sign in again there.
   */
  accounts: Array<{ login: string; url: string; registry?: string; where?: string; expired?: boolean }>;
  /** Signed in to the official catalog, or to what replaces it. */
  signedIn: boolean;
  /** Why the spaces could not be read. */
  problem?: string;
  spaces: Array<{ name: string; role: string; rule: string; webUrl?: string }>;
  /** What the user enters to sign in, on GitHub or on the site of their company, while the panel waits for it. */
  /** `workToo`: the server also signs in with a work account, Google or Microsoft. */
  code?: { text: string; url: string; place: string; workToo?: true };
  /** The site of a company to sign in to: what the user typed, or, with `asked`, what a link gave. */
  server?: string;
  asked?: boolean;
}

export interface PanelState {
  title: string;
  account?: AccountView;
  /** What is asked for is in a private space, and nobody is signed in. */
  signIn?: boolean;
  /** Installing needs a project, and no folder is open. */
  openFolder?: boolean;
  pkg?: PackageView;
  pack?: PackView;
  check?: CheckView;
  plan?: PlanView;
  /** Tools must be chosen: none was detected in the project. */
  chooseTools?: boolean;
  busy?: string;
  error?: string;
  done?: string;
}

export type FromWebview =
  | { type: 'usage'; tag?: string }
  | { type: 'ready' }
  | { type: 'search'; query: string; tools: ToolId[] }
  | { type: 'tab'; tab: SidebarState['tab'] }
  | { type: 'open'; ref: string }
  | { type: 'openPack'; ref: string }
  | { type: 'act'; ref: string; action: 'install' | 'update' | 'remove' }
  | { type: 'updateAll' }
  /** Looks again at the installed packages, in a panel. */
  | { type: 'check' }
  | { type: 'refresh' }
  | { type: 'openWeb'; url: string }
  /** In the JetBrains plugin: download Node.js. */
  | { type: 'getNode' }
  /** `refs`: the packages left ticked in a pack. */
  | { type: 'plan'; action: 'install' | 'update' | 'remove'; tools?: ToolId[]; refs?: string[] }
  | { type: 'apply'; planHash: string }
  /** The account and its private spaces, in a panel. */
  | { type: 'account' }
  | { type: 'signIn'; server?: string }
  /** Instead of the code shown: with the work account of the user. */
  | { type: 'workSignIn' }
  | { type: 'cancelSignIn' }
  | { type: 'openGitHub' }
  | { type: 'signOut'; registry?: string }
  | { type: 'readSpaces' }
  | { type: 'openFolder' }
  | { type: 'overwrite' }
  | { type: 'cancel' };

export type ToWebview = { type: 'sidebar'; state: SidebarState } | { type: 'panel'; state: PanelState };

/** What the webview script needs at start: which screen, and its texts in the editor's language. */
export interface Boot {
  mode: 'sidebar' | 'panel';
  strings: Record<string, string>;
  /** Tools ticked in advance when none is detected in the project (the one of Cursor in Cursor, Junie in a JetBrains IDE). */
  suggestedTools?: ToolId[];
}
