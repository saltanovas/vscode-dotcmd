# dotcmd

IntelliJ-style *command completion* for VS Code.

Type `.` right after a piece of code (a name, a call, a statement, or the closing `}` of a block)
and the completion list also offers commands for that code, below the normal suggestions.
Type `..` to put the commands **first**, above the other suggestions (VS Code can't hide those). Choosing a
command removes the dot(s) and runs it.

## Commands

- **Fixes and refactorings** from the language server: quick fixes, *Extract to method*, *Generate…*.
  Fixes for errors and warnings come first.
- **Invert 'if' condition** (Java, JavaScript, TypeScript): negates the condition and swaps the
  branches, so the code still does the same: `if (a != b) {X}` → `if (a == b) {} else {X}`.
- **Editor commands**: Reformat code (just the element), Optimize imports, Comment with line/block
  comment, Select element, Delete element, Add logpoint, Toggle breakpoint.
- **Surround with** `if`, `if / else`, `while`, `for`, `try / catch`… (templates per language).
- **After a name**: Rename, Find usages, Go to declaration, Go to implementation, Quick documentation,
  Type hierarchy, Call hierarchy, Copy reference (`io.github.app.Config#read` in Java).

Keep typing to filter (`.ref` → *Reformat code*). Some commands have aliases: `.fmt`, `.wrap`, `.log`.

While a command is selected, the code it will act on is highlighted. Selecting a fix, refactoring,
*Surround with*, *Invert 'if'*, *Delete element* or *Add logpoint* shows its result in the details
pane (open it once with ⌃Space, *Show More*; VS Code keeps it open).

**⌃.** accepts the selected suggestion and types a dot after it.

## Settings

| Setting | Default | |
|---|---|---|
| `dotcmd.languages` | java, javascript, typescript, javascriptreact, typescriptreact, go, python | Where typing `.` offers commands |
| `dotcmd.highlightTarget` | true | Highlight the code the selected command acts on (color: `dotcmd.targetBackground`) |
| `dotcmd.showHeading` | true | A "Commands" heading above the commands |

Commands are listed as snippet suggestions. To keep them together below the other suggestions
while you type, set:

```json
"editor.snippetSuggestions": "bottom"
```

## Optional: IntelliJ look

VS Code doesn't let extensions style the suggest list. [`extras/suggest-widget.css`](extras/suggest-widget.css)
adds IntelliJ's grey and red bulbs, the separator and the "Commands" heading; load it with a
custom-CSS extension such as [Custom CSS and JS Loader](https://marketplace.visualstudio.com/items?itemName=be5invis.vscode-custom-css).

## Troubleshooting

If the target isn't highlighted, open *Output → dotcmd*, set the log level to *Trace*, and try
again: it shows which command the extension thinks is selected.

## Install

Download the `.vsix` from [Releases](https://github.com/saltanovas/vscode-dotcmd/releases), then in VS Code run
*Extensions: Install from VSIX…*, or: `code --install-extension dotcmd-<version>.vsix`.

## Development

```sh
npm test     # tests against a small mock of the vscode API (test/vscode-mock.js)
./build.sh   # builds dist/dotcmd-<version>.vsix (needs node and zip; no npm install)
./install.sh # builds and installs it into VS Code (Stable and Insiders)
```

Press F5 in VS Code to run the extension in a development window (`.vscode/launch.json`).
`npm install` only adds the VS Code type definitions, for editor IntelliSense.

GitHub Actions (`.github/workflows/build.yml`) runs the tests and builds the `.vsix` on every push;
it is attached to the workflow run. To release, bump `version` in `package.json`, add it to
`CHANGELOG.md`, and push a tag: `git tag v0.0.1 && git push origin v0.0.1`. The workflow then
publishes a GitHub Release with the `.vsix`.

How the code is organized:

| File | Responsibility |
|---|---|
| `src/extension.js` | Activation: registers the provider, commands and listeners |
| `src/completion.js` | The completion provider: collects commands and turns them into suggestions |
| `src/target.js` | Finds the typed dot and the code it was typed after |
| `src/dotContext.js` | Everything about one dot, shared by its commands |
| `src/commands/` | One file per source of commands; each returns `DotCommand`s (see `dotCommand.js`) |
| `src/focus.js` | Follows which suggestion is focused and highlights its target |
| `src/navigation.js` | Arrow-key commands that keep the focus tracking in step |
| `src/preview.js` | Previews shown in the details pane |
| `src/languages.js` | Per-language data: surround templates, invert-if support |
| `src/constants.js`, `src/settings.js` | IDs shared with `package.json`, tunables, settings |
| `images/` | Extension icon |

To add a command, create a `DotCommand` (title, group, highlight, optional preview, run) in one of
the files in `src/commands/`, or a new file there, and add it in `collectCommands` in `completion.js`.

## License

MIT. The bulb icons in `extras/suggest-widget.css` are from JetBrains' intellij-community (Apache 2.0).
