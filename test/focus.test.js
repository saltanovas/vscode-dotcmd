'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { vscode, createDocument, openEditor, recorded, reset } = require('./vscode-mock');
const { FocusTracker, HEADING } = require('../src/focus');

const { Position, Range } = vscode;
const log = { trace() {}, warn() {} };

function setUp() {
    reset();
    const doc = createDocument('/ws/F.java', 'a\nb\nc\nd');
    const editor = openEditor(doc, new Position(0, 0));
    const commands = [0, 1, 2].map(line => ({ title: `command ${line}`, highlight: () => new Range(line, 0, line, 1) }));
    return { focus: new FocusTracker(log), editor, commands };
}

const lastHighlight = () => recorded.decorations[recorded.decorations.length - 1];

test('with nothing typed, one focused command tells every row', () => {
    const { focus, editor, commands } = setUp();
    focus.listShown(editor, commands, { inOrder: true, hasHeading: false, cursor: new Position(0, 0) });
    focus.moved(1);
    focus.moved(1);                       // row 2 = first command (two members above)
    focus.suggestionFocused(commands[0]);
    assert.strictEqual(lastHighlight()[0].start.line, 0);
    focus.moved(1);
    assert.strictEqual(lastHighlight()[0].start.line, 1);
    focus.moved(-1);
    focus.moved(-1);                      // back on a member: nothing highlighted
    assert.deepStrictEqual(lastHighlight(), []);
});

test('the heading is reported so it can be stepped over', () => {
    const { focus, editor, commands } = setUp();
    focus.listShown(editor, commands, { inOrder: true, hasHeading: true, cursor: new Position(0, 0) });
    focus.moved(1);
    assert.strictEqual(focus.suggestionFocused(HEADING), true);
    assert.ok(focus.isOnHeading);
    focus.moved(1);
    assert.strictEqual(focus.focusedIndex, 0);
    assert.strictEqual(lastHighlight()[0].start.line, 0);
});

test('when filtered, only the focused command is known', () => {
    const { focus, editor, commands } = setUp();
    focus.listShown(editor, commands, { inOrder: false, hasHeading: false, cursor: new Position(0, 0) });
    focus.suggestionFocused(commands[2]);
    assert.strictEqual(lastHighlight()[0].start.line, 2);
    focus.moved(1);
    assert.deepStrictEqual(lastHighlight(), []);
});

test("the list's own cursor change doesn't end the tracking", () => {
    const { focus, editor, commands } = setUp();
    const cursor = new Position(0, 0);
    focus.listShown(editor, commands, { inOrder: true, hasHeading: false, cursor });
    assert.ok(focus.isOwnCursorChange({ textEditor: editor, selections: [{ active: cursor }] }));
    assert.ok(!focus.isOwnCursorChange({ textEditor: editor, selections: [{ active: new Position(1, 0) }] }));
});
