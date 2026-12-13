# Changelog

This project follows [Semantic Versioning](https://semver.org/) and the
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.

## [Unreleased]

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
