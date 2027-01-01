'use strict';
// A small stand-in for the `vscode` module: just what dotcmd uses, so the logic can be
// tested with plain Node (`npm test`). Tests set `mock.handlers[commandId]` to answer commands
// such as 'vscode.executeCodeActionProvider', and read what happened from `mock.recorded`.
const path = require('path');
const manifest = require('../package.json');

class Position {
    constructor(line, character) {
        this.line = line;
        this.character = character;
    }
    translate(lineDelta = 0, characterDelta = 0) {
        return new Position(this.line + lineDelta, this.character + characterDelta);
    }
    isEqual(other) {
        return this.line === other.line && this.character === other.character;
    }
    compareTo(other) {
        return this.line - other.line || this.character - other.character;
    }
}

class Range {
    constructor(start, end, endLine, endCharacter) {
        if (typeof start === 'number') {
            this.start = new Position(start, end);
            this.end = new Position(endLine, endCharacter);
        } else {
            this.start = start;
            this.end = end;
        }
    }
    get isEmpty() {
        return this.start.isEqual(this.end);
    }
    get isSingleLine() {
        return this.start.line === this.end.line;
    }
    contains(p) {
        if (p instanceof Range) return this.contains(p.start) && this.contains(p.end);
        return p.compareTo(this.start) >= 0 && p.compareTo(this.end) <= 0;
    }
    with({ start, end }) {
        return new Range(start ?? this.start, end ?? this.end);
    }
}

class Selection extends Range {
    get active() {
        return this.end;
    }
}

class Uri {
    constructor(fsPath) {
        this.path = fsPath;
        this.scheme = 'file';
    }
    toString() {
        return `file://${this.path}`;
    }
    static file(fsPath) {
        return new Uri(fsPath);
    }
}

class Location {
    constructor(uri, rangeOrPosition) {
        this.uri = uri;
        this.range =
            rangeOrPosition instanceof Position ? new Range(rangeOrPosition, rangeOrPosition) : rangeOrPosition;
    }
}

class CompletionItem {
    constructor(label, kind) {
        this.label = label;
        this.kind = kind;
    }
}
class CompletionList {
    constructor(items, isIncomplete) {
        this.items = items;
        this.isIncomplete = isIncomplete;
    }
}

class TextEdit {
    constructor(range, newText) {
        this.range = range;
        this.newText = newText;
    }
    static delete(range) {
        return new TextEdit(range, '');
    }
    static replace(range, newText) {
        return new TextEdit(range, newText);
    }
}

class WorkspaceEdit {
    constructor() {
        this.byUri = new Map();
    }
    replace(uri, range, newText) {
        const key = uri.toString();
        if (!this.byUri.has(key)) this.byUri.set(key, [uri, []]);
        this.byUri.get(key)[1].push(new TextEdit(range, newText));
    }
    entries() {
        return [...this.byUri.values()];
    }
}

class MarkdownString {
    constructor(value = '') {
        this.value = value;
    }
    appendMarkdown(text) {
        this.value += text;
        return this;
    }
    appendCodeblock(code, language) {
        this.value += `\`\`\`${language}\n${code}\n\`\`\`\n`;
        return this;
    }
}

class SnippetString {
    constructor(value) {
        this.value = value;
    }
}
class SourceBreakpoint {
    constructor(location, enabled, condition, hitCondition, logMessage) {
        this.location = location;
        this.logMessage = logMessage;
    }
}
class ThemeColor {
    constructor(id) {
        this.id = id;
    }
}

const recorded = { commands: {}, executed: [], breakpoints: [], clipboard: undefined, applied: [], decorations: [] };
const handlers = {};
const noEvent = () => ({ dispose() {} });
const settingDefaults = Object.fromEntries(
    Object.entries(manifest.contributes.configuration.properties).map(([key, schema]) => [
        key.split('.').pop(),
        schema.default,
    ]),
);

const vscode = {
    Position,
    Range,
    Selection,
    Uri,
    Location,
    CompletionItem,
    CompletionList,
    TextEdit,
    WorkspaceEdit,
    MarkdownString,
    SnippetString,
    SourceBreakpoint,
    ThemeColor,
    CompletionItemKind: { Text: 0, Event: 22, Snippet: 27 },
    Disposable: { from: (...disposables) => ({ dispose: () => disposables.forEach((d) => d.dispose()) }) },
    CodeActionTriggerKind: { Invoke: 1, Automatic: 2 },
    CodeAction: class {
        constructor(title, kind) {
            this.title = title;
            this.kind = kind;
        }
    },
    CodeActionKind: (() => {
        const kind = (value) => ({ value, append: (part) => kind(value ? `${value}.${part}` : part) });
        return { Empty: kind(''), Refactor: kind('refactor'), RefactorRewrite: kind('refactor.rewrite') };
    })(),
    DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
    SymbolKind: { Class: 4, Method: 5, Field: 7, Enum: 9, Interface: 10, Struct: 22 },
    OverviewRulerLane: { Full: 7 },
    window: {
        activeTextEditor: undefined,
        visibleTextEditors: [],
        createOutputChannel: () => ({ trace() {}, warn() {}, dispose() {} }),
        createTextEditorDecorationType: () => ({ dispose() {} }),
        setStatusBarMessage: () => {},
        showInformationMessage: () => {},
        onDidChangeTextEditorSelection: noEvent,
        onDidChangeActiveTextEditor: noEvent,
    },
    workspace: {
        textDocuments: [],
        getConfiguration: () => ({ get: (key) => settingDefaults[key] }),
        onDidChangeConfiguration: noEvent,
        asRelativePath: (uri) => path.relative('/ws', uri.path),
        openTextDocument: async (uri) =>
            vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString()),
        applyEdit: async (edit) => {
            recorded.applied.push(edit);
            return true;
        },
    },
    languages: {
        registerCompletionItemProvider: (selector, provider) => {
            recorded.provider = provider;
            return { dispose() {} };
        },
        registerCodeActionsProvider: (selector, provider) => {
            recorded.codeActionProvider = provider;
            return { dispose() {} };
        },
        onDidChangeDiagnostics: noEvent,
    },
    commands: {
        registerCommand: (id, callback) => {
            recorded.commands[id] = callback;
            return { dispose() {} };
        },
        executeCommand: async (id, ...args) => {
            recorded.executed.push([id, ...args]);
            return handlers[id]?.(...args);
        },
    },
    env: {
        clipboard: {
            writeText: async (text) => {
                recorded.clipboard = text;
            },
        },
    },
    debug: { addBreakpoints: (breakpoints) => recorded.breakpoints.push(...breakpoints) },
};

/** A text document over `text`. */
function createDocument(fsPath, text, languageId = 'java') {
    const lines = text.split('\n');
    const lineStarts = [0];
    for (const line of lines) lineStarts.push(lineStarts[lineStarts.length - 1] + line.length + 1);
    const offsetAt = (p) => lineStarts[p.line] + p.character;
    const positionAt = (offset) => {
        let line = 0;
        while (line < lines.length - 1 && lineStarts[line + 1] <= offset) line++;
        return new Position(line, offset - lineStarts[line]);
    };
    const doc = {
        uri: Uri.file(fsPath),
        languageId,
        version: 1,
        lineCount: lines.length,
        getText: (range) => (range ? text.slice(offsetAt(range.start), offsetAt(range.end)) : text),
        offsetAt,
        positionAt,
        lineAt: (line) => ({
            text: lines[line],
            range: new Range(line, 0, line, lines[line].length),
            rangeIncludingLineBreak: new Range(line, 0, line + 1, 0),
            firstNonWhitespaceCharacterIndex: lines[line].length - lines[line].trimStart().length,
        }),
        getWordRangeAtPosition: (p) => {
            const lineText = lines[p.line];
            let start = p.character;
            let end = p.character;
            while (start > 0 && /\w/.test(lineText[start - 1])) start--;
            while (end < lineText.length && /\w/.test(lineText[end])) end++;
            return start === end ? undefined : new Range(p.line, start, p.line, end);
        },
    };
    vscode.workspace.textDocuments.push(doc);
    return doc;
}

/** An editor showing `doc`, made the active one. */
function openEditor(doc, cursor) {
    const editor = {
        document: doc,
        selection: new Selection(cursor, cursor),
        options: { insertSpaces: true, tabSize: 4 },
        setDecorations: (type, ranges) => recorded.decorations.push(ranges),
        insertSnippet: async (snippet, range) => {
            recorded.snippet = { value: snippet.value, range };
        },
        edit: async (callback) => {
            const edits = [];
            callback({
                replace: (range, text) => edits.push({ range, text }),
                delete: (range) => edits.push({ range, text: '' }),
            });
            recorded.editorEdits = edits;
            return true;
        },
    };
    vscode.window.activeTextEditor = editor;
    vscode.window.visibleTextEditors = [editor];
    return editor;
}

function reset() {
    for (const key of Object.keys(handlers)) delete handlers[key];
    Object.assign(recorded, { executed: [], breakpoints: [], clipboard: undefined, applied: [], decorations: [] });
}

module.exports = { vscode, createDocument, openEditor, handlers, recorded, reset };
