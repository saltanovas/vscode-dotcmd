# Changelog

## Unreleased

- The optional stylesheet has a slightly smaller, lighter **Commands** heading, and is shorter: it now uses nested CSS.

## 0.0.5

- After `;`, or after a `}` that can't be followed by a member, the commands come first, as after `..`: the language server's suggestions there are everything in scope. In Java this follows the grammar: only an anonymous class or an array creation can be followed by a member, so after any other block (a statement, method, lambda or initializer) the commands come first. In other languages, after the `}` of `if`, `for`, `try` and similar.
- ⌘. on a keyword such as `if` no longer offers Rename or Find usages for it.

## 0.0.4

- `}.` after a condition that spans several lines (`if (` … `) {`) acts on the whole statement, not just its last line.
- dotcmd's commands are also in VS Code's ⌘. menu (Ctrl+. on Windows and Linux), next to the language server's quick fixes, without repeating what the menu already has. They act on the selection, or on the name and the statement at the cursor; on a `}` line, on the statement that block belongs to.
- The fixes ⌘. offers where you type the dot, such as "Import 'List'", are in the list too. Typing the dot changes the code, so dotcmd asks for them before: whenever the cursor rests, and again when the file's errors change.
- ⌘. while dotcmd's list is open removes the dot and the search typed after it, then opens the ⌘. menu on the code without them, so a fix such as an import doesn't leave the dot behind. ⌘Z brings the text back.
- Code actions are asked for again when anything in the file has changed, instead of reusing an earlier answer for the same spot.

## 0.0.3

- Add the new dotcmd extension icon.
- Correct the extension version used in the VSIX package.

## 0.0.2

- Add the `try / catch / finally` surround template for Java, JavaScript and TypeScript.

## 0.0.1

First release.

- Typing `.` after code adds its commands to the completion list; `..` puts them first.
- Code actions from the language server (fixes for errors and warnings first), *Invert 'if' condition*,
  editor commands, *Surround with* templates, and name commands (rename, usages, declaration,
  implementation, documentation, hierarchies, copy reference).
- Preview of the result in the details pane; the code a command acts on is highlighted.
- A "Commands" heading over the group; ⌃. accepts a suggestion and types a dot.
- Optional IntelliJ look: `extras/suggest-widget.css`.
