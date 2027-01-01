'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { recorded } = require('./vscode-mock');
const { activate } = require('../src/extension');
const manifest = require('../package.json');

test('every command bound in package.json is registered on activation', () => {
    activate({ subscriptions: [] });
    for (const { command } of manifest.contributes.keybindings) {
        assert.ok(recorded.commands[command], command);
    }
    assert.ok(recorded.provider, 'completion provider registered');
});

test("⌘. while the list is open after '..' removes the dots, then opens the ⌘. menu", async () => {
    const { vscode, createDocument, openEditor, recorded, reset } = require('./vscode-mock');
    const { FocusTracker } = require('../src/focus');
    const { CommandCompletionProvider } = require('../src/completion');
    reset();
    activate({ subscriptions: [] });
    const doc = createDocument('/ws/Q.java', '    private List..imp pools;');
    const editor = openEditor(doc, new vscode.Position(0, 21));
    // the list was shown: its focus tracker is the one the command uses
    const focus = new FocusTracker({ trace() {}, warn() {} });
    await new CommandCompletionProvider(focus, { trace() {}, warn() {} }).provideCompletionItems(
        doc,
        new vscode.Position(0, 21),
        { isCancellationRequested: false },
    );
    recorded.commands['dotcmd.quickFix'] = undefined;
    const { contextActionsFromList } = require('../src/extension');
    await contextActionsFromList(focus);
    assert.deepStrictEqual(
        recorded.editorEdits.map((e) => [e.range.start.character, e.range.end.character, e.text]),
        [[16, 21, '']],
    );
    assert.deepStrictEqual([editor.selection.start.line, editor.selection.start.character], [0, 16]);
    assert.strictEqual(recorded.executed.at(-1)[0], 'editor.action.quickFix');
});

test("after a single '.', ⌘. removes the dot and the search typed after it too", async () => {
    const { vscode, createDocument, openEditor, recorded, reset } = require('./vscode-mock');
    const { FocusTracker } = require('../src/focus');
    const { CommandCompletionProvider } = require('../src/completion');
    const { contextActionsFromList } = require('../src/extension');
    reset();
    const doc = createDocument('/ws/Q1.java', '    content.get');
    openEditor(doc, new vscode.Position(0, 15));
    const focus = new FocusTracker({ trace() {}, warn() {} });
    await new CommandCompletionProvider(focus, { trace() {}, warn() {} }).provideCompletionItems(
        doc,
        new vscode.Position(0, 15),
        { isCancellationRequested: false },
    );
    await contextActionsFromList(focus);
    assert.deepStrictEqual(
        recorded.editorEdits.map((e) => [e.range.start.character, e.range.end.character, e.text]),
        [[11, 15, '']],
    );
    assert.strictEqual(recorded.executed.at(-1)[0], 'editor.action.quickFix');
});
