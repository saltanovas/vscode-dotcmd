'use strict';
// Editor commands offered after a dot, IntelliJ style. Each one acts on the target (the code
// before the dot) or on the name right before the dot.
const vscode = require('vscode');
const { GROUP, LIMITS } = require('../constants');
const { codeBlock } = require('../preview');
const { copyReference } = require('./copyReference');
const { sameTitle } = require('./dotCommand');

/**
 * `on`: what the command acts on and highlights — 'target', 'name' (offered only after a name)
 * or 'imports'. `keys`: VS Code's default shortcut, shown next to the title.
 */
const EDITOR_COMMANDS = [
    {
        title: 'Reformat code',
        keys: { mac: '⌘K ⌘F', other: 'Ctrl+K Ctrl+F' },
        aliases: 'format fmt',
        on: 'target',
        run: formatTarget,
    },
    {
        title: 'Optimize imports',
        keys: { mac: '⇧⌥O', other: 'Shift+Alt+O' },
        aliases: 'organize imports',
        on: 'imports',
        run: execute('editor.action.organizeImports'),
    },
    {
        title: 'Comment with line comment',
        keys: { mac: '⌘/', other: 'Ctrl+/' },
        aliases: 'toggle comment //',
        on: 'target',
        run: lineComment,
    },
    {
        title: 'Comment with block comment',
        keys: { mac: '⇧⌥A', windows: 'Shift+Alt+A', other: 'Ctrl+Shift+A' },
        aliases: 'toggle comment /*',
        on: 'target',
        run: onSelectedTarget('editor.action.blockComment'),
    },
    { title: 'Select element', aliases: 'selection', on: 'target', run: selectTarget },
    { title: 'Delete element', aliases: 'remove', on: 'target', run: deleteTarget, preview: previewDelete },
    {
        title: 'Add logpoint',
        aliases: 'log print debug trace',
        on: 'target',
        run: addLogpoint,
        preview: previewLogpoint,
    },
    {
        title: 'Toggle breakpoint',
        keys: { mac: 'F9', other: 'F9' },
        aliases: 'debug stop',
        on: 'target',
        run: toggleBreakpoint,
    },
    {
        title: 'Rename…',
        keys: { mac: 'F2', other: 'F2' },
        aliases: 'refactor',
        on: 'name',
        run: atName('editor.action.rename'),
    },
    {
        title: 'Find usages',
        keys: { mac: '⇧F12', other: 'Shift+F12' },
        aliases: 'references',
        on: 'name',
        run: atName('editor.action.goToReferences'),
    },
    {
        title: 'Go to declaration',
        keys: { mac: 'F12', other: 'F12' },
        aliases: 'definition goto',
        on: 'name',
        run: atName('editor.action.revealDefinition'),
    },
    {
        title: 'Go to implementation',
        keys: { mac: '⌘F12', other: 'Ctrl+F12' },
        aliases: 'implementations goto',
        on: 'name',
        run: atName('editor.action.goToImplementation'),
    },
    {
        title: 'Quick documentation',
        keys: { mac: '⌘K ⌘I', other: 'Ctrl+K Ctrl+I' },
        aliases: 'docs javadoc hover',
        on: 'name',
        run: atName('editor.action.showHover'),
    },
    { title: 'Type hierarchy', aliases: 'supertypes subtypes', on: 'name', run: atName('editor.showTypeHierarchy') },
    {
        title: 'Call hierarchy',
        keys: { mac: '⌥⇧H', other: 'Shift+Alt+H' },
        aliases: 'callers',
        on: 'name',
        run: atName('editor.showCallHierarchy'),
    },
    { title: 'Copy reference', aliases: 'qualified name', on: 'name', run: copyReferenceToClipboard },
];

/**
 * The editor commands that apply to this dot, minus those the language server already offers.
 * @param {import('../dotContext').DotContext} ctx
 * @param {string[]} offeredTitles
 * @param {string[]} [on]  only the commands acting on these ('target', 'name', 'imports')
 * @returns {import('./dotCommand').DotCommand[]}
 */
function editorCommands(ctx, offeredTitles, on) {
    return EDITOR_COMMANDS.filter((spec) => !on || on.includes(spec.on))
        .filter((spec) => spec.on !== 'name' || ctx.target.name)
        .filter((spec) => !offeredTitles.some((title) => sameTitle(title, spec.title)))
        .map((spec) => ({
            ctx,
            title: spec.title,
            group: GROUP.editor,
            keys: shortcutLabel(spec.keys),
            aliases: spec.aliases,
            highlight: () => highlightOf(spec.on, ctx),
            preview: spec.preview && (() => spec.preview(ctx)),
            run: (editor) => spec.run(editor, ctx),
        }));
}

function shortcutLabel(keys) {
    if (!keys) return undefined;
    if (process.platform === 'darwin') return keys.mac;
    if (process.platform === 'win32') return keys.windows ?? keys.other;
    return keys.other;
}

function highlightOf(on, ctx) {
    if (on === 'name') return ctx.target.nameRange;
    if (on === 'imports') return importsRange(ctx.doc);
    return ctx.target.range;
}

/** The lines holding the import statements, if any. */
function importsRange(doc) {
    let first;
    let last;
    for (let line = 0; line < Math.min(doc.lineCount, LIMITS.importScanLines); line++) {
        if (/^\s*import\s/.test(doc.lineAt(line).text)) {
            first ??= line;
            last = line;
        }
    }
    return first === undefined ? undefined : new vscode.Range(first, 0, last, doc.lineAt(last).text.length);
}

// ── Running ─────────────────────────────────────────────────────────────────

function execute(commandId) {
    return () => vscode.commands.executeCommand(commandId);
}

function select(editor, range) {
    editor.selection = new vscode.Selection(range.start, range.end);
}

function placeCursor(editor, position) {
    editor.selection = new vscode.Selection(position, position);
}

/** Selects the target and runs a command on the selection. */
function onSelectedTarget(commandId) {
    return async (editor, ctx) => {
        select(editor, ctx.target.range);
        await vscode.commands.executeCommand(commandId);
    };
}

/** Puts the cursor on the name and runs a command there. */
function atName(commandId) {
    return async (editor, ctx) => {
        placeCursor(editor, ctx.target.name);
        await vscode.commands.executeCommand(commandId);
    };
}

/** Reformats the target only, not the whole file (like IntelliJ). */
async function formatTarget(editor, ctx) {
    await onSelectedTarget('editor.action.formatSelection')(editor, ctx);
    placeCursor(editor, editor.selection.end);
}

async function lineComment(editor, ctx) {
    const cursor = editor.selection.active;
    await onSelectedTarget('editor.action.commentLine')(editor, ctx);
    placeCursor(editor, cursor);
}

async function selectTarget(editor, ctx) {
    select(editor, ctx.target.range);
}

/** Deletes the target; whole lines when it fills them, so no blank line is left behind. */
async function deleteTarget(editor, ctx) {
    const { range } = ctx.target;
    const doc = editor.document;
    const firstLine = doc.lineAt(range.start.line);
    const lastLine = doc.lineAt(range.end.line);
    const fillsLines =
        range.start.character <= firstLine.firstNonWhitespaceCharacterIndex &&
        lastLine.text.slice(range.end.character).trim() === '';
    const deleted = fillsLines ? lastLine.rangeIncludingLineBreak.with({ start: firstLine.range.start }) : range;
    await editor.edit((builder) => builder.delete(deleted));
}

function previewDelete(ctx) {
    const { range } = ctx.target;
    const lines = ctx.linesWithoutTyped().slice(range.start.line, range.end.line + 1);
    return codeBlock(lines, ctx.languageId, 'Deletes:');
}

async function toggleBreakpoint(editor, ctx) {
    const cursor = editor.selection.active;
    placeCursor(editor, new vscode.Position(ctx.target.range.start.line, 0));
    await vscode.commands.executeCommand('editor.debug.action.toggleBreakpoint');
    placeCursor(editor, cursor);
}

async function addLogpoint(editor, ctx) {
    const message = logMessage(ctx.doc, ctx.target);
    const location = new vscode.Location(ctx.uri, new vscode.Position(ctx.target.range.start.line, 0));
    vscode.debug.addBreakpoints([new vscode.SourceBreakpoint(location, true, undefined, undefined, message)]);
    vscode.window.setStatusBarMessage(`Logpoint: ${message}`, LIMITS.statusMessageMs);
}

function previewLogpoint(ctx) {
    const markdown = new vscode.MarkdownString();
    markdown.appendMarkdown(`Logs on line ${ctx.target.range.start.line + 1}, without changing the code:\n\n`);
    markdown.appendCodeblock(logMessage(ctx.doc, ctx.target), 'text');
    return markdown;
}

/** What a logpoint logs: a short expression with its value, otherwise that the line was reached. */
function logMessage(doc, target) {
    const text = doc.getText(target.range).trim();
    const isShortExpression =
        target.range.isSingleLine && text.length <= LIMITS.logExpressionLength && !/[;{}]$/.test(text);
    if (isShortExpression) return `${text} = {${text}}`;
    const fileName = doc.uri.path.split('/').pop();
    return `${fileName}:${target.range.start.line + 1} reached`;
}

async function copyReferenceToClipboard(editor, ctx) {
    const reference = await copyReference(ctx.doc, ctx.target.name);
    if (!reference) return;
    await vscode.env.clipboard.writeText(reference);
    vscode.window.setStatusBarMessage(`Copied ${reference}`, LIMITS.statusMessageMs);
}

module.exports = { editorCommands, logMessage };
