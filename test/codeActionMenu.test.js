'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { vscode, createDocument, openEditor, handlers, reset } = require('./vscode-mock');
const { provideCodeActions } = require('../src/codeActionMenu');

const { Position, Range, Selection } = vscode;
const INVOKE = { triggerKind: vscode.CodeActionTriggerKind.Invoke };

const SOURCE = [
    'class C {',
    '    void f() {',
    '        if (content.version() != SUPPORTED) {',
    '            throw new IllegalStateException();',
    '        } else {',
    '            go();',
    '        }',
    '        go();',
    '    }',
    '}',
].join('\n');

async function menuAt(range, { context = INVOKE, others = [] } = {}) {
    reset();
    const doc = createDocument(`/ws/M${Math.random()}.java`, SOURCE);
    openEditor(doc, range.start);
    handlers['vscode.executeCodeActionProvider'] = async () => others;
    const actions = await provideCodeActions(doc, range, context);
    return { doc, titles: actions.map((action) => action.title), actions };
}

const at = (line, character) => new Range(line, character, line, character);

test('on an if line: invert, surround and the statement commands, for the whole if/else', async () => {
    const { titles, actions } = await menuAt(at(2, 9));
    assert.ok(titles.includes("Invert 'if' condition"));
    assert.ok(titles.includes("Surround with 'try / catch'"));
    assert.ok(titles.includes('Reformat code'));
    const invert = actions.find((action) => action.title === "Invert 'if' condition");
    const { range } = invert.command.arguments[0].ctx.target;
    assert.deepStrictEqual([range.start.line, range.end.line], [2, 6]);
    assert.strictEqual(invert.kind.value, 'refactor.rewrite');
    assert.strictEqual(actions.find((action) => action.title === "Surround with 'if'").kind.value, 'refactor.surround');
});

test('on a name: the name commands too', async () => {
    const { titles } = await menuAt(at(2, 14));
    for (const title of ['Rename…', 'Find usages', 'Copy reference']) assert.ok(titles.includes(title), title);
});

test("what the menu already has isn't repeated", async () => {
    const { titles } = await menuAt(at(2, 9), { others: [{ title: 'Surround with try/catch' }] });
    assert.ok(!titles.includes("Surround with 'try / catch'"));
    assert.ok(!titles.includes('Optimize imports'));
});

test('a selection of whole lines is the target', async () => {
    const { actions } = await menuAt(new Selection(new Position(7, 8), new Position(7, 13)));
    const surround = actions.find((action) => action.title === "Surround with 'if'");
    assert.ok(surround);
    assert.deepStrictEqual(surround.command.arguments[0].ctx.target.range.end.character, 13);
});

test('nothing for the automatic lightbulb or a filtered menu', async () => {
    assert.deepStrictEqual(
        (await menuAt(at(2, 9), { context: { triggerKind: vscode.CodeActionTriggerKind.Automatic } })).titles,
        [],
    );
    assert.deepStrictEqual(
        (await menuAt(at(2, 9), { context: { ...INVOKE, only: vscode.CodeActionKind.RefactorRewrite } })).titles,
        [],
    );
});

test('on the closing } of an if: the whole if/else, like }. in the list', async () => {
    for (const line of [6, 4]) {
        // `}` and `} else {`
        const { actions } = await menuAt(at(line, 8));
        const invert = actions.find((action) => action.title === "Invert 'if' condition");
        assert.ok(invert, `line ${line}`);
        const { range } = invert.command.arguments[0].ctx.target;
        assert.deepStrictEqual([range.start.line, range.end.line], [2, 6]);
    }
});

test('a condition spanning lines', async () => {
    reset();
    const text =
        'class C {\n    void f() {\n        if (\n            a\n            && b\n        ) {\n            go();\n        }\n    }\n}';
    const doc = createDocument(`/ws/N${Math.random()}.java`, text);
    openEditor(doc, new Position(2, 9));
    handlers['vscode.executeCodeActionProvider'] = async () => [];
    for (const line of [2, 7]) {
        const titles = (await provideCodeActions(doc, at(line, 9), INVOKE)).map((action) => action.title);
        assert.ok(titles.includes("Invert 'if' condition"), `line ${line}`);
    }
});

test('a keyword under the cursor is not a name: no Rename for `if`', async () => {
    const { titles } = await menuAt(at(2, 9));
    assert.ok(!titles.includes('Rename…'));
    assert.ok(titles.includes("Invert 'if' condition"));
});
