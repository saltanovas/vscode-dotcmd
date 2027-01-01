'use strict';
const vscode = require('vscode');
const { canBeMemberAccess } = require('./memberAccess');

/**
 * Everything about one dot: the document, what was typed and the code it was typed after.
 * Every command offered for that dot keeps a reference to it. Commands offered in VS Code's ⌘.
 * menu get one too, with nothing typed (`typedLength` 0).
 */
class DotContext {
    /**
     * @param {vscode.TextDocument} doc
     * @param {import('./target').TypedDot} typedDot
     * @param {import('./target').Target} target
     */
    constructor(doc, typedDot, target) {
        this.doc = doc;
        this.uri = doc.uri;
        this.languageId = doc.languageId;
        this.dot = typedDot.dot;
        this.dotCount = typedDot.dotCount ?? 0;
        this.filter = typedDot.filter;
        this.typedLength = typedDot.typedLength;
        this.target = target;
    }

    /**
     * The commands go on top of the list instead of below the other suggestions: after '..', and
     * after a dot that can't be member access (see memberAccess.js), where the language server's
     * suggestions are everything in scope.
     */
    get commandsFirst() {
        if (this.dotCount === 2) return true;
        return this.dotCount === 1 && !canBeMemberAccess(this.doc.getText(this.target.range), this.languageId);
    }

    /**
     * What a suggestion replaces, which is also the text VS Code filters and ranks it by.
     * Normally only the letters after the dot, so the commands rank like any other suggestion.
     * With the commands first, the dot(s) too: other extensions' suggestions can't be hidden, but
     * matching the dots ranks the commands above all of them.
     */
    get replaceRange() {
        const start = this.commandsFirst ? this.dot : this.dot.translate(0, this.dotCount);
        return new vscode.Range(start, this.dot.translate(0, this.typedLength));
    }

    /** Prefix of a suggestion's filter text, matching the typed text its range starts with. */
    get filterPrefix() {
        return this.commandsFirst ? '.'.repeat(this.dotCount) : '';
    }

    /** Edits that remove the dot when a command is accepted, if the replaced range doesn't cover it. */
    get removeDotEdits() {
        if (this.commandsFirst) return [];
        return [vscode.TextEdit.delete(new vscode.Range(this.dot, this.dot.translate(0, this.dotCount)))];
    }

    /**
     * After '.', commands are snippet suggestions: with "editor.snippetSuggestions": "bottom",
     * VS Code keeps them below the ordinary suggestions even while filtering. With the commands
     * first they must not be snippets, or that same setting would push them down.
     */
    get itemKind() {
        return this.commandsFirst ? vscode.CompletionItemKind.Event : vscode.CompletionItemKind.Snippet;
    }

    /** The document's text as it will be once the typed dot(s) and filter are gone. */
    textWithoutTyped() {
        const text = this.doc.getText();
        const at = this.doc.offsetAt(this.dot);
        return text.slice(0, at) + text.slice(at + this.typedLength);
    }

    /** The document's lines as they will be once the typed dot(s) and filter are gone. */
    linesWithoutTyped() {
        return this.textWithoutTyped().split(/\r?\n/);
    }

    /** One level of indentation in the editor showing the document. */
    indentUnit() {
        const editor = vscode.window.visibleTextEditors.find((e) => e.document === this.doc);
        const { insertSpaces, tabSize } = editor?.options ?? {};
        if (insertSpaces === false) return '\t';
        return ' '.repeat(typeof tabSize === 'number' ? tabSize : 4);
    }
}

module.exports = { DotContext };
