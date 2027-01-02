# Changelog

This project follows [Semantic Versioning](https://semver.org/) and the
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

## [0.17.0] - 2027-01-02

### Changed

- What serves those who write code comes first: the packs for development, security, cloud, mobile and data, and the extensions of the development pack. Nothing is hidden: the others follow, and a search is sorted as before.
- With `ahub` 0.20.2.

## [0.16.9] - 2027-01-01

### Fixed

- Security check: advice such as “do not tell the user to …” is no longer reported as hiding something from you. With `ahub` 0.20.1.

## [0.16.8] - 2027-01-01

### Fixed

- In a pack, an extension that the pack names as the catalog does now shows what it does. Before, its title was written twice.

## [0.16.7] - 2027-01-01

### Fixed

- A server that is overloaded and no longer answers is given up after 15 seconds, and the view says so. Before, “Loading…” could stay for two minutes. With `ahub` 0.19.3.

## [0.16.6] - 2027-01-01

### Fixed

- When the list cannot be read, the page shows the reason only, no longer “No package found” under it.
- When the catalog cannot be read, the view now says so in plain words, with a button to try again. The technical reason is in small print.

## [0.16.5] - 2027-01-01

### Fixed

- Installing without an open folder: the message “Open a project folder to use Agenteca” now comes with a button to open one.

## [0.16.4] - 2027-01-01

### Added

- A short guided tour opens after the installation: open the catalog, install a first skill, take a pack for a job, check what is installed. It is also in the welcome page of the editor.

### Fixed

- “Check My Packages” says that no package is installed yet, instead of “0 packages checked: no known problem”.

## [0.16.3] - 2027-01-01

### Changed

- The page of the extension in the stores says what it is for: agent skills, subagents, commands, hooks and MCP servers. Its name there is now “Agenteca – Agent Skills & MCP Manager for Claude Code, Copilot, Codex”; in the editor, the view and the commands are still called Agenteca.
- Three pictures on that page: the catalog, the plan shown before an installation, a pack.

## [0.16.2] - 2027-01-01

### Fixed

- Security: an extension could name its MCP server so that removing the extension left it in the JSON settings of your assistants. The plan did show that server before the installation, and no extension of the public catalog does it. With `ahub` 0.19.2.
- An extension made to hold up its reader no longer freezes the window.

## [0.16.1] - 2027-01-01

### Added

- When an online service needs what only you have, such as the address of your own server, the plan now names it before you install.

### Fixed

- Some online services (PostHog, for example) gave an address that only Claude Code could read: the other assistants now get the one that the author gives by default, and the service works. To repair one that you already have, update or reinstall it.
- An online service whose address is the one of your own server was announced as a program that starts on your computer.

## [0.16.0] - 2027-01-01

### Added

- The list now says by itself when a package of the project has a serious problem: a trap that the security rules of today recognise, or a package withdrawn from the catalog. It looks when the list opens, when what is installed changes, and again every six hours of use. As with “Check my packages”, the catalog does not learn what you have.

### Fixed

- The tabs of the list no longer go past its edge when it is narrow.

## [0.15.0] - 2027-01-01

### Added

- “Check my packages”, in the list of what is installed and in the command palette: looks again at every package of the project with the security rules of today, says which ones have a serious problem or were withdrawn from the catalog, with a button to remove them, and which ones lost files, with a button to put them back. Nothing is changed by the check, and the catalog does not learn what you have.

### Fixed

- A package with a file that you edited by hand could not be updated nor removed: the button “Overwrite these files” did nothing (`ahub` 0.19.0).
- A file that you edited in one package no longer stops the installation, the update or the removal of another one.

## [0.14.0] - 2027-01-01

### Added

- Windsurf, Kiro, Zed, Cline, Goose, Roo Code, Kilo Code, Warp and the other assistants that read the shared folder `.agents/skills`: one more choice, “Windsurf, Kiro, Zed…” (`ahub` 0.18.0). They get the skills, and the agents and commands turned into skills. What each of them keeps in a place of its own, such as MCP servers, is not set up, and the page that asks before installing says so.
- In an editor made from VS Code (Cursor, Windsurf, Kiro, TRAE, Qoder, Antigravity), its own assistant is ticked in advance when none is recognized in the project.

## [0.13.3] - 2027-01-01

### Security

- An extension that sends your passwords or access keys to the internet, or that asks the assistant to hide something from you right next to a dangerous order, is now refused (`ahub` 0.17.0). Until now it only gave a warning. None of the 391 extensions of the catalog is concerned.

### Fixed

- What was said about an extension when it was installed is no longer said again each time another one is: it read as if it were about the new one.
- The window says first why an extension is refused, before the lesser remarks.

## [0.13.2] - 2027-01-01

### Fixed

- GitHub Copilot sees the MCP servers installed for it in a project that also uses Claude Code (`ahub` 0.16.1). It ignores the file they were written to as soon as the project has the one of Claude Code. The next installation or update in the project moves them.
- What an installation connects to or starts is counted once, whatever the number of tools: one online service installed for Claude Code and Copilot was announced as two.

## [0.13.1] - 2026-12-31

### Security

- An automation (hook) of an extension that is written in two parts, a program and its arguments, is no longer installed without its arguments (`ahub` 0.15.1): `bash` alone runs what the assistant sends it, your words included. In the catalog, `mercadopago` and `stripe` were concerned. The next update of a project takes these automations out.

## [0.13.0] - 2026-12-31

### Added

- The page that asks before an installation says what will not be installed: the automations that start a program of the extension by themselves, and the workflows, for the tools other than Claude Code.

## [0.12.1] - 2026-12-30

### Fixed

- When Git is not installed on the computer, the message says so and what to do, instead of `spawn git ENOENT` (`ahub` 0.14.1).

## [0.12.0] - 2026-12-29

### Changed

- The explanation of `ahub` about what it counts, said once, also shows when the first thing that it would tell is an installation that failed.

## [0.11.1] - 2026-12-29

### Fixed

- The pages that are open follow what is done elsewhere: a package installed or removed with `ahub` in a terminal, by an AI assistant, by switching to another git branch, or from another page.

## [0.11.0] - 2026-12-29

### Added

- Sign in with the Google or Microsoft account that your company gives you: choose “Sign in with my work account” under the code, when agenteca.org offers it. The code is then entered on agenteca.org, and “Sign in again” goes back to the same account.

## [0.10.0] - 2026-12-28

### Added

- The site that a company has for itself: “Sign in”, at the top of the Agenteca view, then its address and the code on its page. No terminal is needed. A link of this site opens the package in VS Code, which first shows the address and sends nothing until you choose “Sign in”.
- The account page says when a sign-in has ended, and “Sign in again” goes back to the same site.
- The certificates that your computer trusts are accepted, such as those that a company signs itself. When a server cannot be reached, the message gives the reason.

## [0.9.0] - 2026-12-28

### Added

- The private space of your company: “Sign in”, at the top of the Agenteca view, shows a code to enter on GitHub. The packages that the space shows you then appear first in the list, and install like the others. A link of the space opens them in VS Code, and asks you to sign in when needed.
- When a private space limits what you can install from the public catalog, the view shows only what the space has accepted, and says why another package cannot be installed.

### Fixed

- In the full text of a plan, a title stayed in French whatever the language, and a removed package had only its address, not its name.
- A click made just as a page was being refreshed is no longer lost.

## [0.8.1] - 2026-12-27

### Fixed

- Two packages with a skill, a command or an agent of the same name install together: the second one gets another name (`setup` becomes `kit-setup`), said before you install. Until now, `ahub` refused them, so that some packs could not be installed with everything they offer.

## [0.8.0] - 2026-12-26

### Added

- The private catalogs of a server you added to `ahub`: once signed in to it (`ahub login --registry <name>`, in a terminal), its extensions appear with those of the public catalog (`ahub` 0.10.1).

### Fixed

- Extensions kept in a private repository install with the sign-ins that git has already saved on the computer. When there is none, the message says what to do.
- Repositories in a GitLab subgroup, in Azure DevOps or on a Bitbucket server of a company were not found.
- The page of an installed extension that came from a private repository opens, and the catalog shows it as installed.

## [0.7.0] - 2026-12-26

### Added

- A pack shows what it can do for you, then the software it can connect to ("Which software do you use?"): what matters most is ticked, the rest is offered.
- “Open in VS Code”, on the page of a pack of agenteca.org, opens that pack with what you ticked there.

### Changed

- What you take from a pack comes without the online services it would connect by itself: only the software you tick is connected (`ahub` 0.9.0).

## [0.6.8] - 2026-12-26

### Fixed

- Before installing or removing an extension, "It connects your assistant to 5 online services" no longer counts those of the other extensions of the project.
- In a project received from someone else, the programs and online services that are not on this computer yet are listed before installing (`ahub` 0.8.6).

## [0.6.7] - 2026-12-26

### Fixed

- The files that a skill or a command points to outside its own folder are installed with it: the assistant was sent to files that were not there. Fifteen extensions of the catalog had this problem (`ahub` 0.8.5).

## [0.6.6] - 2026-12-26

### Added

- The license of a skill is installed next to it.

### Changed

- Works with `apm` 1.0, the tool of Microsoft that shares the same files: a project where `apm install` had run could no longer be opened (`ahub` 0.8.4).

### Fixed

- An MCP server whose author left the address empty is no longer written in the configuration of the tools, where it could not work.
- A search typed before the list of the catalog has arrived no longer leaves the installed packages under their technical names ("operations" for "Check client identity files (KYC)").

## [0.6.5] - 2026-12-25

### Fixed

- A package opened from **Installed** or **Updates** has the same page as from the catalog, in the same tab: its clear name, its description and its link. It was opened in a second tab, under its technical name ("operations" for "Check client identity files (KYC)").
- The tab of a package opened by a link of the catalog site carries its clear name.

## [0.6.4] - 2026-12-25

### Changed

- The first installation from a large repository downloads what the package needs only: seconds instead of a minute for the largest ones.

### Fixed

- Removing a package takes away the `opencode.json` created for it.

## [0.6.3] - 2026-12-24

### Fixed

- Before an installation, an update or a removal, the plan names the tools it is for, not every tool of the project.

## [0.6.2] - 2026-12-24

### Fixed

- With target tools in the settings, updating or removing a package no longer takes it out of the other tools: the setting is used only to install.

## [0.6.1] - 2026-12-24

### Fixed

- **Remove** and **Update** work on the page of a package opened from the catalog: they always ended with "is not a direct dependency".
- Installed packages are recognised by their source, not by their name: a dozen packages of the catalog were never marked as installed, or were in place of another one.

### Changed

- Once an installation is done, the message says what is ready and what to do now, instead of a number of files.
- In a pack, each description takes two lines at most: the whole list can be read at a glance.
- The included `ahub` is 0.8.1.

## [0.6.0] - 2026-12-24

### Added

- **Packs**: a new tab lists the ready-made sets of packages of the catalog (marketing, human resources, legal…). Opening one shows its packages, ticked; untick what you do not want, then install them all with one plan.
- Links `vscode://agenteca.agenteca/open?pack=<name>` open a pack.

### Changed

- Everything about security is said in plain words: what the check noticed, what a package can start, what is added to your project. The exact commands and the list of files are one click away in the plan.
- The included `ahub` is 0.8.0.

## [0.5.0] - 2026-12-23

### Changed

- Packages are shown by what they do (« Create and edit Word documents »), in your language, as on the catalog site; their technical name (`docx`) stays in small print.
- The name of a branch (`main`) is no longer shown as a version in the catalog list.
- The included `ahub` is 0.7.0.

## [0.4.2] - 2026-12-22

### Fixed

- A package with no hook and no MCP server is no longer said to "start no program": its scripts, if it has some, are run by the assistant for a task you give it, and the text now says so.

### Changed

- The included `ahub` is 0.6.0: the search understands a need in plain words, in any language of the catalog, and agents and commands reach the tools that have none (DeepSeek Harness, TRAE, Kimi Code) as skills.

## [0.4.1] - 2026-12-21

### Fixed

- The included `ahub` is 0.5.1: choosing the tools of an installation no longer removes the files of the other tools for the packages already installed; those keep their tools, and the choice is written in `apm.yml`.

### Changed

- The homepage of the package is https://agenteca.org.

## [0.4.0] - 2026-12-20

### Added

- Junie, the coding agent of JetBrains, among the tools to install into (with `@agenteca/cli` 0.5.0).

## [0.3.1] - 2026-12-20

### Changed

- The descriptions of the catalog show in the language of the editor when the catalog has translated them (with `@agenteca/cli` 0.4.2).
- The seven new uses of the catalog are named in every language: business, cloud, finance, legal, marketing, mobile apps, web browsing and search.
- `curl … | sh` in the documentation of a package is only a warning: official skills that show the installer of their tool can be installed.

## [0.3.0] - 2026-12-19

### Added

- Ten more tools to install into: Antigravity, CodeBuddy, DeepSeek Harness (skills only), Gemini CLI, Kimi Code, Mistral Vibe, Qoder, Qwen Code, TRAE and ZCode (with `@agenteca/cli` 0.4.0).

### Changed

- With fifteen tools, the tool filter shows five main tools and a More tools pill that opens the whole list; a tool you chose stays shown. A package that works with every tool says "All 15 tools" instead of fifteen dots. The list of tools to install for is in two columns.

## [0.2.4] - 2026-12-19

### Changed

- New Agenteca icon, the "network of agents" (an A made of linked nodes), in the Marketplace and in the activity bar.
- The included `ahub` becomes 0.2.5: the panel of a package of the Agenteca catalog opens in well under a second, read from the files the catalog indexed, with no clone.

### Fixed

- The icons of the package cards have their colours again: the content policy of the webviews refused them.

## [0.2.3] - 2026-12-13

### Changed

- The included `ahub` becomes 0.2.4: the panel of an agent taken from a folder of a larger repository shows its description.

## [0.2.2] - 2026-12-13

### Added

- "Explore by use": the uses (tags) of the catalog, with how many packages have each, as on the home page of the site; a click filters the list. Their names are translated.

### Changed

- The included `ahub` (0.2.3) opens a package from a large repository much faster the first time (about 4 seconds instead of more than a minute).

## [0.2.1] - 2026-12-13

### Changed

- `ahub` is included in the extension and runs on the Node.js of the editor: nothing else to install. `agenteca.ahubPath` is now empty by default; set it to use another `ahub`.
- The catalog can be browsed and searched with no folder open; installing a package still asks for one. With no folder, the catalog used to look empty.
- The included `ahub` (0.2.2) ranks search results by relevance and finds packages by their publisher (`anthropic`, `openai`).

## [0.2.0] - 2026-12-13

### Changed

- New interface in the "Vitrine" style of the catalog site: one sidebar view with Explore, Installed and Updates tabs, cards and tool filters; one panel per package with its content, what it runs, its files and its security check; the plan is shown and applied in that panel.
- The official Agenteca catalog is searched with no setup (with `ahub` 0.2). Its cards show the rating, the GitHub stars and the install count of each package.
- After an install, the one-time notice of `ahub` about anonymous install counts appears as a notification, with a button that turns them off.

### Added

- OpenCode among the target tools (setting `agenteca.tools`, tool filters and pills).
- `vscode://agenteca.agenteca/open?package=<name>` opens the panel of a package, for the "Open in VS Code" links of the catalog site.

## [0.1.0] - 2026-11-14

### Added

- Installed, Updates and Catalog views.
- Installation, update and removal, with the plan shown before agreement.
- Reading the content of a package before installing it.
- Interface in English, French, Spanish, Chinese and Hindi, following the language of VS Code.
