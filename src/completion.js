'use strict';
// The completion provider: after a '.', the commands for the code before it join the suggest list.
const vscode = require('vscode');
const { COMMANDS, GROUP, ROW_MARKER, HEADING_LABEL, SORT_LAST } = require('./constants');
const { readSettings } = require('./settings');
const { findTypedDot, findTarget } = require('./target');
const { DotContext } = require('./dotContext');
const { codeActionCommands } = require('./commands/codeActions');
const { invertIfCommands } = require('./commands/invertIf');
const { editorCommands } = require('./commands/editorCommands');
const { surroundCommands } = require('./commands/surround');
const { HEADING } = require('./focus');
const { stepOverHeading } = require('./navigation');

class CommandCompletionProvider {
    /**
     * @param {import('./focus').FocusTracker} focus
     * @param {vscode.LogOutputChannel} log
     */
    constructor(focus, log) {
        this.focus = focus;
        this.log = log;
    }

    async provideCompletionItems(doc, position, token) {
        const typedDot = findTypedDot(doc, position);
        const target = typedDot && findTarget(doc, typedDot.dot);
        if (!target) return undefined;

        const ctx = new DotContext(doc, typedDot, target);
        const settings = readSettings();
        const commands = await collectCommands(ctx);
        if (token.isCancellationRequested || !commands.length) return undefined;

        const items = commands.map((command, index) => toCompletionItem(command, index));
        const hasHeading =
            settings.showHeading &&
            (ctx.filter === '' || items.some((item) => matchesFilter(ctx.filter, item.filterText)));
        if (hasHeading) items.unshift(headingItem(ctx));

        const editor = vscode.window.activeTextEditor;
        if (editor?.document === doc) {
            this.focus.listShown(editor, commands, { inOrder: ctx.filter === '', hasHeading, cursor: position });
        }
        // Incomplete: VS Code asks again on every keystroke, which keeps the heading, the code
        // actions (cached per dot) and the focus tracking in step with what is typed.
        return new vscode.CompletionList(items, true);
    }

    /** Runs when an item first gets focus: note the focus and attach the preview. */
    async resolveCompletionItem(item) {
        const command = item.command?.arguments?.[0];
        if (!command) return item;
        if (command === HEADING) {
            if (this.focus.suggestionFocused(HEADING)) stepOverHeading(this.focus);
            return item;
        }
        this.focus.suggestionFocused(command);
        try {
            item.documentation = await command.preview?.();
        } catch (error) {
            this.log.warn(`preview of "${command.title}" failed: ${error}`);
        }
        return item;
    }
}

/**
 * All commands for the dot, in list order (fixes, code actions, editor commands).
 * @returns {Promise<import('./commands/dotCommand').DotCommand[]>}
 */
async function collectCommands(ctx) {
    const codeActions = await codeActionCommands(ctx);
    const offeredTitles = codeActions.map((command) => command.title);
    const commands = [
        ...codeActions,
        ...invertIfCommands(ctx),
        ...editorCommands(ctx, offeredTitles),
        ...surroundCommands(ctx, offeredTitles),
    ];
    return commands.sort((a, b) => a.group - b.group); // stable: keeps the order within a group
}

/** A command as a suggestion. Where it sorts depends on the dots typed (see DotContext). */
function toCompletionItem(command, index) {
    const { ctx } = command;
    const marker = command.group === GROUP.fix ? ROW_MARKER.fix : ROW_MARKER.command;
    const label = {
        label: displayTitle(command.title),
        detail: marker,
        description: command.keys && `(${command.keys})`,
    };
    const item = new vscode.CompletionItem(label, ctx.itemKind);
    item.insertText = '';
    item.range = ctx.replaceRange;
    item.filterText = ctx.filterPrefix + [command.title, command.aliases].filter(Boolean).join(' ');
    item.sortText = SORT_LAST + String(index).padStart(3, '0');
    item.additionalTextEdits = ctx.removeDotEdits;
    item.command = { command: COMMANDS.run, title: command.title, arguments: [command] };
    return item;
}

/**
 * The "Commands" heading row. Its filter text is exactly what was typed, so it is the best match
 * of the group and stays on top of it.
 */
function headingItem(ctx) {
    const item = new vscode.CompletionItem({ label: HEADING_LABEL, detail: ROW_MARKER.heading }, ctx.itemKind);
    item.insertText = '';
    item.range = ctx.replaceRange;
    item.filterText = ctx.filterPrefix + ctx.filter;
    item.sortText = SORT_LAST;
    item.command = { command: COMMANDS.heading, title: '', arguments: [HEADING] };
    return item;
}

/**
 * The title as shown: "Generate Getters..." → "Generate Getters…". VS Code highlights the typed
 * text in the label, so with the commands first (the dots are matched too) the dots of "..." would light up.
 */
function displayTitle(title) {
    return title.replace(/\.{2,}/g, '…');
}

/** VS Code's filter, roughly: are the letters of `filter` in `text`, in order (ignoring case)? */
function matchesFilter(filter, text) {
    const letters = filter.toLowerCase().replace(/\s+/g, '');
    let matched = 0;
    for (const ch of text.toLowerCase()) {
        if (ch === letters[matched]) matched++;
    }
    return matched === letters.length;
}

module.exports = { CommandCompletionProvider };
