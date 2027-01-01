# dotcmd

Code actions alongside completions, inspired by JetBrains.

Like IntelliJ's command completion: type `.` after some code, and the completion list also offers what you can do with that code. That's the quick fixes and refactorings ⌘. would offer right there, plus commands of dotcmd's own. They're grouped under a **Commands** heading below the regular suggestions, with fixes for errors and warnings first. Type `..` instead to put them on top. After `;`, or after a `}` that closes a statement, method or lambda rather than an expression, they're on top anyway, since a dot there can't be member access. Pick one and the dots disappear as it runs.

dotcmd's own commands are also added to VS Code's ⌘. menu (Ctrl+. on Windows and Linux).

## What you can do

Imagine you just wrote this:

```java
if (order.isEmpty()) {
    throw new IllegalArgumentException("Empty order");
}..
```

The list might offer to invert the condition, extract a method, reformat the block, comment it out or surround it with a `try / catch / finally`. Quick fixes and refactorings come from your language server: the same ones ⌘. offers at that spot, such as "Import 'Path'", even though the dot you typed changes the code.

After a name like `order..`, you can rename it, find its usages, go to its declaration or view its documentation. Keep typing to filter: `.fmt` for reformatting, `.wrap` for surrounding code, or `.log` for a logpoint.

In the ⌘. menu, dotcmd's commands act on the selection or, without one, on the name under the cursor and the statement on the cursor's line (on a `}` line, the statement that block belongs to). dotcmd leaves out anything the menu already has, such as a *Surround with try/catch* from your language server or *Organize imports*. They only appear when you open the menu, so they don't add lightbulbs.

As you move through the commands, dotcmd highlights the code each one will act on. Many commands also show a preview of the result in the suggestion details (Ctrl+Space). Use Ctrl+. to accept a suggestion and immediately type another dot (on macOS). Press ⌘. (Ctrl+. on Windows and Linux) while the list is open to remove the dot and what you typed after it, and open VS Code's ⌘. menu right there, so its fixes apply to the code without the dot. ⌘Z brings the text back.

It works with Java, JavaScript, TypeScript (including JSX and TSX), Go and Python. The available commands depend on the language and context.

What may come next is in the [roadmap](ROADMAP.md).

## Install

Download the latest `.vsix` from [Releases](https://github.com/saltanovas/vscode-dotcmd/releases/latest) and run **Extensions: Install from VSIX…** in VS Code. Requires VS Code 1.105 or later.

## Setup

To keep commands together below the regular suggestions, add this to your `settings.json`:

```json
{
    "editor.snippetSuggestions": "bottom"
}
```

With `..`, commands come first instead. VS Code still shows its regular suggestions underneath.

<details>
<summary><strong>Want the JetBrains-style lightbulbs too?</strong></summary>

The optional [suggest-widget.css](extras/suggest-widget.css) adds grey and red lightbulbs and a separator above the **Commands** heading. Since VS Code doesn't let extensions style the suggestion list directly, you'll need an extension like [Custom CSS and JS Loader](https://marketplace.visualstudio.com/items?itemName=be5invis.vscode-custom-css). Follow the instructions in the CSS file.

</details>

## Settings

| Setting | Default | What it does |
|---------|---------|--------------|
| `dotcmd.languages` | `java`, `javascript`, `typescript`, `javascriptreact`, `typescriptreact`, `go`, `python` | Languages where dotcmd adds commands |
| `dotcmd.highlightTarget` | `true` | Highlights the code a command acts on (color: `dotcmd.targetBackground`) |
| `dotcmd.showHeading` | `true` | Shows a Commands heading above the commands |

## Troubleshooting

If the code isn't highlighted, open **Output → dotcmd** and set the log level to **Trace** to see which command dotcmd thinks is selected.

## Contributing

```sh
make install  # build and install into VS Code
make build    # build dist/dotcmd-<version>.vsix
make test     # run the tests
make format   # format all files with Prettier
```

These need Node.js and VS Code's `code` command on your PATH. Without Make, run `npm install`, then `npm run install:vscode`, `npm run package` or `npm test`. Press F5 to run dotcmd in a development window. `npm install` adds VS Code type definitions for IntelliSense while developing.

<details>
<summary><strong>How the code is organized</strong></summary>

| Path | What it holds |
|------|---------------|
| `src/extension.js` | Activation and wiring: providers, commands and listeners |
| `src/completion.js` | Collects commands and turns them into suggestions |
| `src/codeActionMenu.js` | Adds the commands to VS Code's ⌘. menu |
| `src/actionsBeforeDot.js` | Asks what ⌘. offers at the cursor before a dot is typed there |
| `src/ownRequests.js` | Keeps dotcmd's own code action requests out of its ⌘. menu entries |
| `src/target.js`, `src/dotContext.js` | Finds the code before the dot and shares its context |
| `src/commands/` | Commands from the language server, editor and language-specific templates |
| `src/focus.js`, `src/navigation.js` | Tracks the selected suggestion and highlights its target |
| `src/preview.js` | Previews in the suggestion details |
| `src/languages.js` | Language-specific templates and support |
| `src/memberAccess.js` | Whether a dot after some code can be member access (per language, for `}`) |
| `src/constants.js`, `src/settings.js` | Names, settings and tunables |
| `images/` | Extension icon |

To add a command, create a `DotCommand` in `src/commands/` and register its source in `collectCommands` in `src/completion.js`. To support another language, add it to `dotcmd.languages` in `package.json` and give it an entry in `src/languages.js`: its surround templates, whether *Invert 'if' condition* applies, and which rule in `src/memberAccess.js` tells what its `}` ends.

GitHub Actions runs the tests and the build on pull requests and on `main`. To release a version, update `package.json` and `CHANGELOG.md`, then push its `v<version>` tag. The workflow publishes a GitHub Release with the `.vsix`.

</details>

## License

MIT. The lightbulb icons in `extras/suggest-widget.css` come from JetBrains' intellij-community (Apache 2.0).
