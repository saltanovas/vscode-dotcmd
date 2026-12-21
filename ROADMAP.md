# Roadmap

Ideas for where dotcmd could go next, roughly in the order I'd tackle them. Nothing here is a promise.

## Coming up

### 1. JavaScript inside XML

If you write JavaScript inside XML files with [vscode-xmljs](https://github.com/saltanovas/vscode-xmljs), dotcmd's commands show up in the list there, but picking one does nothing.

That's because xmljs asks for suggestions on a hidden `.js` copy of your scripts, then shows them in the XML. dotcmd still thinks it's working on that copy, so its commands go nowhere.

The plan is to fix it without either extension knowing about the other:

- **dotcmd** works on whatever file you have open, even if a suggestion was made for a different one. The green highlight and the commands then work in the XML too.
- **vscode-xmljs** passes along a bit more from the hidden copy: commands that don't point at the copy itself, and edits that land inside your scripts (like removing the dot).

Even then, your language server's own fixes (like adding an import) won't show up in XML, and *Comment* will use XML comments.

### 2. Let the language server find the code

Right now dotcmd reads the text around the dot to figure out which code you mean. Most language servers can already answer that question exactly, through the same feature VS Code uses for *Expand Selection*. Asking them instead would make dotcmd more accurate in every language, and get rid of a lot of guesswork.

### 3. Your own commands

Add your own surround templates, shortcuts like `.fmt`, and commands that run anything VS Code can do on the code before the dot.

### 4. Remember what you use

Show the commands you pick most often first, the way IntelliJ does.

## After that

### 5. Postfix templates

Turn the code you just wrote into something new: `.not`, `.var`, `.if`, `.null`, `.return`, `.for`, `.log` and so on. This is the part of IntelliJ's dot completion people use most. Some languages have a few of these already; dotcmd would give you the same set everywhere, with a preview.

### 6. Pick which part you mean

After something like `a.b(c).d.var`, ask whether you mean `a`, `a.b(c)` or the whole thing, like IntelliJ does.

### 7. See the result in place

Show what a command will do right in the editor, as faded text, instead of only in the side panel.

### 8. Multiple cursors

Run a command at every cursor at once.

## Someday

- **AI commands.** If you have an AI extension like Copilot, offer `.explain`, `.fix` and `.doc` right in the list.
- **More languages.** Kotlin, C#, Rust, and better Python support.
- **Choose your commands.** Hide the ones you never use, or change their order.

## Behind the scenes

- **Testing in real VS Code**, not just with the mock, to catch problems that only show up with real language servers.
- **Publishing to the Marketplace and Open VSX**, so dotcmd is easier to find and updates itself.
