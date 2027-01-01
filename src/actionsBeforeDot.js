'use strict';
// What ⌘. would offer at the cursor, asked for *before* a dot is typed there.
//
// Typing the dot changes the code (`Path file;` becomes `Path..impor file;`), so the language server
// sees different errors, and fixes tied to the original error, such as "Import 'Path'", disappear
// while the suggest list is up. So whenever the cursor rests, dotcmd asks for the actions at the
// cursor, as ⌘. would, and keeps the answer. It asks again when the file's errors change: right after
// an edit (or an undo) the server hasn't reported them yet, and fixes come with their errors. When a dot is then typed at that spot, those actions are
// listed too; choosing one removes the dot first, which brings back the code they were computed on.
const vscode = require('vscode');
const { CURSOR_REST_MS } = require('./constants');
const { readSettings } = require('./settings');
const { findTypedDot } = require('./target');
const { asOwnRequest } = require('./ownRequests');

/** @type {{ uri: string, position: vscode.Position, lineText: string, lineCount: number, actions: Promise<any[]> } | undefined} */
let lastRest;
let timer;

function registerActionsBeforeDot() {
    const later = (editor) => {
        clearTimeout(timer);
        timer = setTimeout(() => remember(editor), CURSOR_REST_MS);
    };
    return vscode.Disposable.from(
        vscode.window.onDidChangeTextEditorSelection((event) => later(event.textEditor)),
        vscode.languages.onDidChangeDiagnostics((event) => {
            const editor = vscode.window.activeTextEditor;
            const uri = editor?.document.uri.toString();
            if (editor && event.uris.some((changed) => changed.toString() === uri)) later(editor);
        }),
        { dispose: () => clearTimeout(timer) },
    );
}

function remember(editor) {
    const doc = editor.document;
    const cursor = editor.selection.active;
    if (!editor.selection.isEmpty || !readSettings().languages.includes(doc.languageId)) return;
    // the cursor after a typed dot: keep what was asked for before it
    if (findTypedDot(doc, cursor)) return;
    lastRest = {
        uri: doc.uri.toString(),
        position: cursor,
        lineText: doc.lineAt(cursor.line).text,
        lineCount: doc.lineCount,
        actions: fetch(doc.uri, cursor),
    };
}

async function fetch(uri, position) {
    try {
        const actions = await asOwnRequest(() =>
            vscode.commands.executeCommand(
                'vscode.executeCodeActionProvider',
                uri,
                new vscode.Range(position, position),
            ),
        );
        return (actions ?? []).filter((action) => action && !action.disabled);
    } catch {
        return [];
    }
}

/**
 * The actions asked for where the dot was typed, if the code there hasn't changed since except for
 * the typed dot(s) and filter.
 * @param {import('./dotContext').DotContext} ctx
 * @returns {Promise<any[]> | undefined}
 */
function actionsBeforeDot(ctx) {
    if (!lastRest || lastRest.uri !== ctx.uri.toString() || !lastRest.position.isEqual(ctx.dot)) return undefined;
    const line = ctx.doc.lineAt(ctx.dot.line).text;
    const withoutTyped = line.slice(0, ctx.dot.character) + line.slice(ctx.dot.character + ctx.typedLength);
    if (withoutTyped !== lastRest.lineText || ctx.doc.lineCount !== lastRest.lineCount) return undefined;
    return lastRest.actions;
}

module.exports = { registerActionsBeforeDot, actionsBeforeDot, remember };
