'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { vscode, createDocument, openEditor, handlers, recorded, reset } = require('./vscode-mock');
const { FocusTracker } = require('../src/focus');
const { CommandCompletionProvider } = require('../src/completion');
const { ROW_MARKER } = require('../src/constants');

const { Position, Range } = vscode;
const log = { trace() {}, warn() {} };
const token = { isCancellationRequested: false };

const SOURCE = [
    'package io.github.app.config;',
    '',
    'public record Configuration(FormatOptions format) {',
    '    static Configuration read(Path path) {',
    '        content.',
    '        return null;',
    '    }',
    '}',
].join('\n');

function setUp(text = SOURCE, cursor = new Position(4, 16), languageId = 'java') {
    reset();
    const doc = createDocument(`/ws/src/F${Math.random()}.java`, text, languageId);
    const editor = openEditor(doc, cursor);
    const focus = new FocusTracker(log);
    const provider = new CommandCompletionProvider(focus, log);
    return { doc, editor, focus, provider, list: () => provider.provideCompletionItems(doc, cursor, token) };
}

const labels = (list) => list.items.map((item) => item.label.label);
const find = (list, title) => list.items.find((item) => item.label.label === title);
const commandOf = (item) => item.command.arguments[0];

function answerCodeActions(actionsFor) {
    handlers['vscode.executeCodeActionProvider'] = async (uri, range) => actionsFor(uri, range);
}

test('a fix comes first with the red marker, under the heading', async () => {
    const { list } = setUp();
    answerCodeActions((uri) => {
        const edit = new vscode.WorkspaceEdit();
        edit.replace(uri, new Range(4, 8, 4, 16), 'var x = content;');
        return [
            { title: 'Extract to method', kind: { value: 'refactor.extract.function' } },
            {
                title: 'Introduce local variable',
                kind: { value: 'quickfix' },
                diagnostics: [{ severity: 0, range: new Range(4, 8, 4, 15) }],
                edit,
            },
        ];
    });
    const result = await list();
    assert.deepStrictEqual(labels(result).slice(0, 3), ['Commands', 'Introduce local variable', 'Extract to method']);
    assert.strictEqual(result.items[0].label.detail, ROW_MARKER.heading);
    assert.strictEqual(result.items[1].label.detail, ROW_MARKER.fix);
    assert.strictEqual(result.items[2].label.detail, ROW_MARKER.command);
    assert.ok(result.items.every((item, i, all) => i === 0 || all[i - 1].sortText < item.sortText));
    assert.ok(result.isIncomplete);
});

test('the preview of a code action is its edit, without the typed dot', async () => {
    const { list, provider } = setUp();
    answerCodeActions((uri) => {
        const edit = new vscode.WorkspaceEdit();
        edit.replace(uri, new Range(4, 8, 4, 16), 'var x = content;');
        return [{ title: 'Introduce local variable', kind: { value: 'quickfix' }, edit }];
    });
    const item = find(await list(), 'Introduce local variable');
    await provider.resolveCompletionItem(item);
    assert.match(item.documentation.value, /var x = content;/);
    assert.doesNotMatch(item.documentation.value, /content\./);
});

test('editor commands and surround templates are offered for a statement', async () => {
    const { list } = setUp();
    const titles = labels(await list());
    for (const title of [
        'Reformat code',
        'Add logpoint',
        'Copy reference',
        "Surround with 'try / catch'",
        "Surround with 'try / catch / finally'",
    ]) {
        assert.ok(titles.includes(title), title);
    }
    assert.strictEqual(find(await list(), 'Reformat code').filterText, 'Reformat code format fmt');
});

test("a surround the language server offers isn't listed twice", async () => {
    const { list } = setUp();
    answerCodeActions(() => [{ title: 'Surround with try/catch' }]);
    const titles = labels(await list());
    assert.ok(titles.includes('Surround with try/catch'));
    assert.ok(!titles.includes("Surround with 'try / catch'"));
});

test("'..' ranks the heading and commands above everything else", async () => {
    const text = SOURCE.replace('content.', 'content..');
    const { list } = setUp(text, new Position(4, 17));
    const result = await list();
    const [heading, first] = result.items;
    assert.strictEqual(heading.label.label, 'Commands');
    assert.strictEqual(heading.filterText, '..');
    // the range covers the dots, so VS Code matches them: no other suggestion can rank higher
    assert.deepStrictEqual(rangeOf(first.range), [4, 15, 4, 17]);
    assert.ok(first.filterText.startsWith('..'));
    assert.deepStrictEqual(first.additionalTextEdits, []);
    // not snippets, which "editor.snippetSuggestions": "bottom" would push down
    assert.strictEqual(first.kind, vscode.CompletionItemKind.Event);
});

test("'...' in a title is shown as '…', so typed dots don't light up in it", async () => {
    const text = SOURCE.replace('content.', 'content..');
    const { list } = setUp(text, new Position(4, 17));
    answerCodeActions(() => [{ title: 'Generate Getters...', kind: { value: 'source.generate.accessors' } }]);
    const item = (await list()).items.find((item) => item.label.label.startsWith('Generate Getters'));
    assert.strictEqual(item.label.label, 'Generate Getters…');
    assert.ok(item.filterText.startsWith('..Generate Getters...'));
});

test("'.' keeps the commands as snippets below, removing the dot on accept", async () => {
    const { list } = setUp();
    const first = (await list()).items[1];
    assert.strictEqual(first.kind, vscode.CompletionItemKind.Snippet);
    assert.deepStrictEqual(rangeOf(first.range), [4, 16, 4, 16]);
    assert.deepStrictEqual(rangeOf(first.additionalTextEdits[0].range), [4, 15, 4, 16]);
});

test('the heading stays while filtering if a command matches', async () => {
    const block = 'class C {\n  void f() {\n    if (a) {\n      b();\n    }.con\n  }\n}';
    const matching = await setUp(block, new Position(4, 9)).list();
    assert.strictEqual(labels(matching)[0], 'Commands');
    assert.strictEqual(matching.items[0].filterText, '.con'); // after `}` the dot is matched too
    const none = await setUp(block.replace('.con', '.zzq'), new Position(4, 9)).list();
    assert.ok(!labels(none).includes('Commands'));
});

test("invert 'if' replaces the statement", async () => {
    const block = 'class C {\n  void f() {\n    if (a != b) {\n      x();\n    }.\n  }\n}';
    const { list, editor } = setUp(block, new Position(4, 6));
    const command = commandOf(find(await list(), "Invert 'if' condition"));
    await command.run(editor);
    assert.match(recorded.editorEdits[0].text, /^if \(a == b\) \{\n {4}\} else \{\n {6}x\(\);\n {4}\}$/);
});

test('surround inserts a snippet over the whole lines', async () => {
    const { list, editor } = setUp();
    await commandOf(find(await list(), "Surround with 'try / catch'")).run(editor);
    assert.match(recorded.snippet.value, /^try \{\n\tcontent\.\n\} catch/);
    assert.deepStrictEqual(rangeOf(recorded.snippet.range), [4, 8, 4, 16]);
});

test('a logpoint logs a short expression by value', async () => {
    const { list, editor } = setUp();
    await commandOf(find(await list(), 'Add logpoint')).run(editor);
    assert.strictEqual(recorded.breakpoints[0].logMessage, 'content = {content}');
});

test('copy reference gives the Java qualified name of the declaration', async () => {
    const { list, editor, doc } = setUp();
    handlers['vscode.executeDefinitionProvider'] = async () => [new vscode.Location(doc.uri, new Range(3, 25, 3, 29))];
    handlers['vscode.executeDocumentSymbolProvider'] = async () => [
        {
            name: 'Configuration',
            kind: vscode.SymbolKind.Class,
            range: new Range(2, 0, 7, 1),
            selectionRange: new Range(2, 14, 2, 27),
            children: [
                {
                    name: 'read(Path)',
                    kind: vscode.SymbolKind.Method,
                    range: new Range(3, 4, 6, 5),
                    selectionRange: new Range(3, 25, 3, 29),
                    children: [],
                },
            ],
        },
    ];
    await commandOf(find(await list(), 'Copy reference')).run(editor);
    assert.strictEqual(recorded.clipboard, 'io.github.app.config.Configuration#read');
});

const rangeOf = ({ start, end }) => [start.line, start.character, end.line, end.character];

test('what ⌘. offered before the dot was typed is listed, e.g. an import', async () => {
    const { remember } = require('../src/actionsBeforeDot');
    reset();
    const path = `/ws/src/Before${Math.random()}.java`;
    const before = createDocument(path, '    private Path file;');
    const importPath = {
        title: "Import 'Path' (java.nio.file)",
        kind: { value: 'quickfix' },
        diagnostics: [{ severity: 0, range: new Range(0, 12, 0, 16) }],
    };
    let cleanText = true;
    handlers['vscode.executeCodeActionProvider'] = async () => (cleanText ? [importPath] : []);
    remember(openEditor(before, new Position(0, 16)));

    cleanText = false; // with the dot typed, the server no longer offers the import
    const after = createDocument(path, '    private Path..impor file;');
    const editor = openEditor(after, new Position(0, 23));
    const provider = new CommandCompletionProvider(new FocusTracker(log), log);
    const result = await provider.provideCompletionItems(after, new Position(0, 23), token);
    const item = find(result, "Import 'Path' (java.nio.file)");
    assert.ok(item, 'import listed');
    assert.strictEqual(item.label.detail, ROW_MARKER.fix);

    cleanText = true; // accepting removes the dot: the server offers it again, and it is applied
    await commandOf(item).run(editor);
    assert.ok(recorded.executed.some(([id]) => id === 'vscode.executeCodeActionProvider'));
});

test('what ⌘. offers is asked again when the errors change (e.g. right after an undo)', async () => {
    const { registerActionsBeforeDot, remember } = require('../src/actionsBeforeDot');
    reset();
    let fireDiagnostics;
    vscode.languages.onDidChangeDiagnostics = (listener) => {
        fireDiagnostics = listener;
        return { dispose() {} };
    };
    const registration = registerActionsBeforeDot();
    const path = `/ws/src/Undo${Math.random()}.java`;
    const before = createDocument(path, '    private List pools;');
    const importList = {
        title: "Import 'List' (java.util)",
        kind: { value: 'quickfix' },
        diagnostics: [{ severity: 0, range: new Range(0, 12, 0, 16) }],
    };
    let errorReported = false; // the server hasn't reported "List cannot be resolved" yet
    handlers['vscode.executeCodeActionProvider'] = async (uri, range) =>
        errorReported && range.start.character === 16 ? [importList] : [];
    const editor = openEditor(before, new Position(0, 16));
    remember(editor);

    errorReported = true;
    fireDiagnostics({ uris: [before.uri] });
    await new Promise((resolve) => setTimeout(resolve, 400));

    const after = createDocument(path, '    private List..import pools;');
    openEditor(after, new Position(0, 24));
    const provider = new CommandCompletionProvider(new FocusTracker(log), log);
    const result = await provider.provideCompletionItems(after, new Position(0, 24), token);
    assert.ok(find(result, "Import 'List' (java.util)"));
    registration.dispose();
});

test("after } or ; the commands come first, as after '..': the dot can't be member access there", async () => {
    const block = 'class C {\n  void f() {\n    if (a) {\n      b();\n    }.\n  }\n}';
    const result = await setUp(block, new Position(4, 6)).list();
    const [heading, first] = result.items;
    assert.strictEqual(heading.label.label, 'Commands');
    assert.strictEqual(first.kind, vscode.CompletionItemKind.Event);
    assert.deepStrictEqual(rangeOf(first.range), [4, 5, 4, 6]);
    assert.ok(first.filterText.startsWith('.') && !first.filterText.startsWith('..'));
    assert.deepStrictEqual(first.additionalTextEdits, []);

    // after a name the dot is member access: commands stay below the members
    const name = await setUp().list();
    assert.strictEqual(name.items[1].kind, vscode.CompletionItemKind.Snippet);
});

test('after the } of an expression (anonymous class, initializer, literal) the members come first', async () => {
    const cases = [
        ['    new Runnable() {\n        public void run() {}\n    }.', new Position(2, 6), 'java'],
        ['    int n = new int[] {1, 2}.', new Position(0, 29), 'java'],
        ['    p := Point{1, 2}.', new Position(0, 21), 'go'],
    ];
    for (const [text, cursor, languageId] of cases) {
        const result = await setUp(text, cursor, languageId).list();
        const commands = result.items.filter((item) => item.label.label !== 'Commands');
        assert.ok(commands.length, text);
        assert.ok(
            commands.every((item) => item.kind === vscode.CompletionItemKind.Snippet),
            text,
        );
    }
});
