# Agenteca for VS Code

Find **agent skills, subagents, commands, hooks and MCP servers**, read what they contain, install them and keep them up to date — for Claude Code, Codex, GitHub Copilot, Cursor, OpenCode, Gemini CLI, Antigravity, Qwen Code, Kimi Code, Mistral Vibe and more — without leaving the editor. The catalog is free and open: more than 390 packages, from Anthropic, OpenAI, GitHub and many others, and 20 ready-made packs by job.

![The catalog in VS Code: search, filters by assistant and by use, and the page of a skill with what it installs](media/store/page.png)

The extension also works in Cursor, VSCodium and other VS Code derivatives, through Open VSX.

> Install it from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=agenteca.agenteca) (`agenteca.agenteca`). For Cursor, VSCodium and other VS Code derivatives, install it from [Open VSX](https://open-vsx.org/extension/agenteca/agenteca). The `.vsix` file is also attached to each [GitHub release](https://github.com/agenteca/agenteca-vscode/releases).

**You see everything before it is written**: the assistants concerned, the files, what starts or connects to the internet, and the result of the security check.

![The plan shown before an installation: two files, nothing starts, nothing suspicious found](media/store/plan.png)

**A whole job at once**: tick what you want to do, and the pack installs the skills that go with it.

![A pack for software development: a list of tasks to tick](media/store/pack.png)

## Requirements

Nothing else to install. The extension is a thin shell over the `ahub` command, which it includes: that copy runs on the Node.js built into the editor. Git must be available to install packages from their repositories (it usually is wherever VS Code is used).

To use another version of `ahub` (for example one installed with `npm install -g @agenteca/cli`), set its path in the `agenteca.ahubPath` setting.

The catalog can be browsed with no folder open; installing a package needs a project folder.

## What it does

An **Agenteca** icon in the activity bar opens the catalog, in the look of the catalog site:

- **Explore**: the official Agenteca catalog and the registries you added, with a search field and filters by tool. Each package is a card (icon, description, tools) with an **Install** button.
- **Packs**: the ready-made sets of packages of the catalog for a job (marketing, human resources, legal…). Opening one shows its packages, to install them all, or those you leave ticked, with one plan.
- **Installed**: the packages of the project, to remove them.
- **Updates**: packages with a newer version that respects the manifest, one by one or all at once.
- **Sign in**, at the top of the view, for the **private space** of your company: it shows a code to enter on GitHub, on agenteca.org with the Google or Microsoft account of your company, or on the site of your company if it has its own (enter its address). What the space shows you then comes first in the list. If the space limits what can be installed from the public catalog, the rest is not shown, and its page says why. **Sign out** removes the sign-in from the computer. The public catalog needs no account.

Clicking a package opens its **panel**: what it installs, what it can run on your machine (hooks, MCP servers with their exact command), every file, and the result of the security check, with a link to its page on the catalog site.

Links "Open in VS Code" of the catalog site (`vscode://agenteca.agenteca/open?package=<name>`) open the same panel; `?pack=<name>` opens a pack. The commands are also in the Command Palette, under "Agenteca".

## Nothing is written without your agreement

Installing, updating or removing always goes like this:

1. The extension asks `ahub` for the **plan** and shows it in the panel, in plain sentences: how many files change, what can start on your computer, the online services it uses, what the security check noticed. Every file and every exact command are one click away.
2. You accept that plan with its button (**Install now**, **Update now**, **Remove now**), or cancel.
3. `ahub` applies that exact plan; if the repository changed in between, it refuses and the new plan has to be read.

- A package whose scan finds a **critical problem** cannot be installed from the extension.
- A **file edited by hand** is only overwritten or deleted after a separate agreement, which lists those files.
- The content of a package is shown as **plain text**, never interpreted: the views have a strict content policy (no remote resource, only the extension's own script), and every text from a package is written as text, not as HTML.
- The extension is disabled in untrusted workspaces.

## Privacy

The extension needs no account. `ahub` sends your searches to the catalog and, for the packages of an Agenteca catalog, anonymous counts of what is installed, removed or fails to install. It explains this the first time, sending nothing then, and you can turn it off: `ahub config set install-count off`, or the `DO_NOT_TRACK` variable. Details: [agenteca.org/privacy](https://agenteca.org/privacy).

## Languages

The extension follows the display language of VS Code: English, French, Spanish, Chinese (Simplified) and Hindi. It passes the same language to `ahub` (`AHUB_LANG`), so that the plans and messages of the CLI match.

Texts of the code are translated in `l10n/bundle.l10n.<language>.json`, those of the manifest (views, commands, settings) in `package.nls.<language>.json`. `test/unit/l10n.test.ts` fails when a text has no translation.

## Settings

| Setting             | Default   | Purpose                                                                                                                                                                                                          |
| ------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agenteca.ahubPath` | _(empty)_ | Path of an `ahub` command to use instead of the included one                                                                                                                                                     |
| `agenteca.tools`    | `[]`      | Target tools at installation (`claude`, `codex`, `copilot`, `cursor`…); an update keeps the tools of each package. Empty: those of the manifest, otherwise those detected; failing that, the extension asks you. |

Registries are configured in a terminal: `ahub registry add <url>`.

## Checked, not checked

- Checked by the tests: the display logic, the dialogue with the real CLI, the completeness of the translations and, in a real VS Code, activation, the commands, reading a package and an install-then-remove cycle.
- Not checked: the path through the dialogs (cannot be automated), the translated interface in a VS Code set to another language, and use in Cursor or VSCodium.

## Development

```bash
npm install
```

```bash
npm test
```

Tests in a real VS Code (downloaded on first run; on Linux without a screen, or in a Wayland session, prefix with `xvfb-run -a` and unset `WAYLAND_DISPLAY`):

```bash
npm run test:integration
```

`.vsix` package:

```bash
npm run package
```

Releases: pushing a tag `vX.Y.Z` runs `.github/workflows/release.yml`, which publishes to the Visual Studio Marketplace and Open VSX through trusted publishing (no stored token) and attaches the `.vsix` to the GitHub release.

## License

Apache-2.0.
