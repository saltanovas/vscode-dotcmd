'use strict';
// Code actions from the language server (quick fixes, refactorings, source actions) as commands.
const vscode = require('vscode');
const { GROUP, CODE_ACTION_TIMEOUT_MS, CODE_ACTION_RETRY, WHOLE_FILE_ACTION_TITLE } = require('../constants');
const { codeBlock, changedLines } = require('../preview');
const { actionsBeforeDot } = require('../actionsBeforeDot');
const { asOwnRequest } = require('../ownRequests');

/**
 * The request for one dot is shared by every keystroke typed after it, so if the server is slow,
 * its actions still show up as soon as the next letter is typed. It is keyed by the code without
 * what was typed: once anything else in the file changes, the server is asked again.
 */
const requestCache = { key: undefined, promise: undefined };

/**
 * Commands for the code actions available on the target, deduplicated by title: first what ⌘. offered
 * where the dot is, asked for before it was typed, then what the server offers with the dot there.
 * @param {import('../dotContext').DotContext} ctx
 * @returns {Promise<import('./dotCommand').DotCommand[]>}
 */
async function codeActionCommands(ctx) {
    const queries = queryRanges(ctx.target);
    const beforeDot = actionsBeforeDot(ctx);
    const [actionsBefore, responses] = (await withTimeout(
        Promise.all([beforeDot ?? [], cachedRequest(ctx, queries)]),
        CODE_ACTION_TIMEOUT_MS,
    )) ?? [[], []];
    const titles = new Set();
    const commands = [];
    const add = (action, makeCommand) => {
        if (titles.has(action.title)) return;
        // the editor command "Optimize imports" does the same
        if (kindOf(action).startsWith('source.organizeImports')) return;
        titles.add(action.title);
        commands.push(makeCommand());
    };
    const atDot = new vscode.Range(ctx.dot, ctx.dot);
    actionsBefore.forEach((action) => add(action, () => codeActionBeforeDotCommand(ctx, atDot, action)));
    responses.forEach((actions, queryIndex) => {
        actions.forEach((action, index) =>
            add(action, () => codeActionCommand(ctx, queries[queryIndex], index, action)),
        );
    });
    return commands;
}

/**
 * The ranges code actions are asked for: the whole target (refactorings like "Extract method"),
 * its start (actions on the statement) and the name before the dot (actions on the symbol).
 */
function queryRanges(target) {
    const { start, end } = target.range;
    const queries = [new vscode.Selection(start, end), new vscode.Range(start, start)];
    if (target.name) queries.push(new vscode.Range(target.name, target.name));
    return queries;
}

function cachedRequest(ctx, queries) {
    const key = `${ctx.uri}#${ctx.doc.offsetAt(ctx.dot)}#${ctx.dotCount}\n${ctx.textWithoutTyped()}`;
    if (requestCache.key !== key) {
        requestCache.key = key;
        requestCache.promise = Promise.all(queries.map((query) => fetchCodeActions(ctx.uri, query)));
    }
    return requestCache.promise;
}

/** @returns {Promise<(vscode.CodeAction | vscode.Command)[]>} */
async function fetchCodeActions(uri, query, resolveCount) {
    try {
        const actions = await asOwnRequest(() =>
            vscode.commands.executeCommand('vscode.executeCodeActionProvider', uri, query, undefined, resolveCount),
        );
        return (actions ?? []).filter((action) => action && !action.disabled);
    } catch {
        return [];
    }
}

/** @returns {import('./dotCommand').DotCommand} */
function codeActionCommand(ctx, query, index, action) {
    let resolved; // the action with its edit, resolved while the dot was still in the text
    const resolve = async () => {
        resolved ??= findSame(await fetchCodeActions(ctx.uri, query, index + 1), action.title, index);
        return resolved;
    };

    return {
        ctx,
        title: action.title,
        group: isFixForProblem(action) ? GROUP.fix : GROUP.codeAction,
        highlight: () => highlightOf(action, query, ctx.target),
        async preview() {
            const edit = (await resolve())?.edit;
            if (!edit) return undefined;
            const lines = changedLines(ctx.linesWithoutTyped(), editsOn(ctx.uri, withoutTypedDot(edit, ctx)));
            return lines.length ? codeBlock(lines, ctx.languageId) : undefined;
        },
        async run() {
            if (resolved) return apply(withoutTypedDot(resolved.edit, ctx), resolved);
            // Not resolved in time: ask again on the text without the dot.
            const fresh = await retry(async () =>
                findSame(await fetchCodeActions(ctx.uri, query, index + 1), action.title, index),
            );
            if (!fresh) {
                vscode.window.showInformationMessage(`"${action.title}" is no longer available here.`);
                return;
            }
            return apply(fresh.edit, fresh);
        },
    };
}

/**
 * An action computed on the code without the dot. Once the dot is removed the code is that again,
 * so it is simply asked for again at the same spot and applied as it is.
 * @returns {import('./dotCommand').DotCommand}
 */
function codeActionBeforeDotCommand(ctx, query, action) {
    return {
        ctx,
        title: action.title,
        group: isFixForProblem(action) ? GROUP.fix : GROUP.codeAction,
        highlight: () => highlightOf(action, query, ctx.target),
        preview() {
            if (!action.edit) return undefined;
            const lines = changedLines(ctx.linesWithoutTyped(), editsOn(ctx.uri, action.edit));
            return lines.length ? codeBlock(lines, ctx.languageId) : undefined;
        },
        async run() {
            const fresh = await retry(() => fetchResolved(ctx.uri, query, action.title));
            if (!fresh) {
                vscode.window.showInformationMessage(`"${action.title}" is no longer available here.`);
                return;
            }
            return apply(fresh.edit, fresh);
        },
    };
}

async function apply(edit, action) {
    if (isPlainCommand(action)) {
        await vscode.commands.executeCommand(action.command, ...(action.arguments ?? []));
        return;
    }
    if (edit) await vscode.workspace.applyEdit(edit);
    if (action.command)
        await vscode.commands.executeCommand(action.command.command, ...(action.command.arguments ?? []));
}

/** The action with this title at `query`, resolved (with its edit). */
async function fetchResolved(uri, query, title) {
    const index = (await fetchCodeActions(uri, query)).findIndex((action) => action.title === title);
    if (index < 0) return undefined;
    return findSame(await fetchCodeActions(uri, query, index + 1), title, index);
}

/** The action with this title, preferably at the same position as before. */
function findSame(actions, title, index) {
    return actions[index]?.title === title ? actions[index] : actions.find((action) => action.title === title);
}

async function retry(attempt) {
    for (let i = 0; i < CODE_ACTION_RETRY.attempts; i++) {
        if (i > 0) await sleep(CODE_ACTION_RETRY.delayMs);
        const result = await attempt();
        if (result) return result;
    }
    return undefined;
}

/** A quick fix for an error or warning shown in the code (IntelliJ's red bulb). */
function isFixForProblem(action) {
    const kind = kindOf(action);
    const isQuickFix = kind === '' || kind.startsWith('quickfix');
    const severe = [vscode.DiagnosticSeverity.Error, vscode.DiagnosticSeverity.Warning];
    return isQuickFix && (action.diagnostics ?? []).some((diagnostic) => severe.includes(diagnostic.severity));
}

/**
 * What an action acts on: its problem, the name or the target it was asked for. Source actions
 * (generate getters, add Javadoc…) change the whole class or file, so nothing is highlighted.
 */
function highlightOf(action, query, target) {
    if (action.diagnostics?.length) return action.diagnostics[0].range;
    if (kindOf(action).startsWith('source') || WHOLE_FILE_ACTION_TITLE.test(action.title)) return undefined;
    const askedForName = target.name && query.isEmpty && query.start.isEqual(target.name);
    return askedForName ? target.nameRange : target.range;
}

/**
 * Moves an edit computed while the typed dot and filter were still in the text onto the text
 * without them (they are always on the dot's line, after the dot).
 */
function withoutTypedDot(edit, ctx) {
    if (!edit) return edit;
    const { dot, typedLength } = ctx;
    const shift = (p) =>
        p.line !== dot.line || p.character <= dot.character
            ? p
            : new vscode.Position(p.line, Math.max(dot.character, p.character - typedLength));
    const moved = new vscode.WorkspaceEdit();
    for (const [uri, edits] of edit.entries()) {
        const inThisFile = uri.toString() === ctx.uri.toString();
        for (const textEdit of edits) {
            if (!textEdit.range) continue;
            const range = inThisFile
                ? new vscode.Range(shift(textEdit.range.start), shift(textEdit.range.end))
                : textEdit.range;
            moved.replace(uri, range, textEdit.newText ?? textEdit.snippet?.value ?? '');
        }
    }
    return moved;
}

function editsOn(uri, edit) {
    return edit
        .entries()
        .filter(([u]) => u.toString() === uri.toString())
        .flatMap(([, edits]) => edits);
}

function kindOf(action) {
    return action.kind?.value ?? '';
}

/** A bare `vscode.Command` instead of a `CodeAction`. */
function isPlainCommand(action) {
    return typeof action.command === 'string';
}

function withTimeout(promise, ms) {
    let timer;
    const timeout = new Promise((resolve) => {
        timer = setTimeout(resolve, ms, undefined);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

module.exports = { codeActionCommands, isFixForProblem };
