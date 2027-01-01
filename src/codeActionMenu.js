'use strict';
// dotcmd's commands in VS Code's own ⌘. menu, next to the language server's actions.
//
// They act on the selection or, with none, on what is under the cursor: the name (Rename, Find
// usages…) and the statement on the cursor's line (Invert 'if', Surround with, Reformat…). On a line
// that closes a block (`}` or `} else {`), that is the statement the block belongs to.
// Commands the menu already has, under the same or another title, are left out.
const vscode = require('vscode');
const { CODE_ACTION_TIMEOUT_MS, COMMANDS } = require('./constants');
const { readSettings } = require('./settings');
const { findTarget } = require('./target');
const { DotContext } = require('./dotContext');
const { QUOTES, skipString, skipComment, matchForward } = require('./textScan');
const { invertIfCommands } = require('./commands/invertIf');
const { editorCommands } = require('./commands/editorCommands');
const { surroundCommands } = require('./commands/surround');
const { asOwnRequest, isOwnRequest } = require('./ownRequests');

/** The menu groups actions by kind under headers; actions without a kind go under "More Actions…". */
const KIND = Object.freeze({
    surround: vscode.CodeActionKind.Refactor.append('surround'), // VS Code's "Surround With" kind
    rewrite: vscode.CodeActionKind.RefactorRewrite,
});

/** Our commands that the menu already offers under another title. */
const ALREADY_IN_MENU = new Set([
    'Optimize imports', // the language server's "Organize imports", under Source Actions
]);

/** Words under the cursor that aren't names: no Rename or Find usages for `if`. */
const KEYWORDS = new Set(
    (
        'if else for while do switch case default try catch finally return throw new this super ' +
        'class interface enum record extends implements import package public private protected static final abstract ' +
        'void var let const function async await yield typeof instanceof in of break continue synchronized func go select ' +
        'def elif lambda with pass raise from as'
    ).split(' '),
);

/** Keywords that continue a statement after its block closes: `} else {`, `} catch (e) {`… */
const CONTINUATION = /^\s*(else|catch|finally)\b/;

/** @param {string[]} languages */
function registerCodeActionMenu(languages) {
    return vscode.languages.registerCodeActionsProvider(
        languages.map((language) => ({ language })),
        { provideCodeActions },
    );
}

async function provideCodeActions(doc, range, context) {
    // Only for ⌘. (not the automatic lightbulb), only for the plain menu, and not for our own requests.
    if (context.triggerKind !== vscode.CodeActionTriggerKind.Invoke || context.only || isOwnRequest()) return [];
    if (!readSettings().languages.includes(doc.languageId)) return [];

    const inMenu = await titlesInMenu(doc, range);
    const offered = [...inMenu, ...ALREADY_IN_MENU];
    const commands = range.isEmpty
        ? commandsAtCursor(doc, range.start, offered)
        : commandsForSelection(doc, range, offered);
    return commands.map(toCodeAction);
}

/** Titles of what the other providers put in the menu here. */
async function titlesInMenu(doc, range) {
    const request = asOwnRequest(() =>
        vscode.commands.executeCommand('vscode.executeCodeActionProvider', doc.uri, range),
    );
    const timeout = new Promise((resolve) => setTimeout(resolve, CODE_ACTION_TIMEOUT_MS, []));
    try {
        const actions = (await Promise.race([request, timeout])) ?? [];
        return actions.map((action) => action.title);
    } catch {
        return [];
    }
}

function commandsAtCursor(doc, cursor, offered) {
    const commands = [];
    const word = doc.getWordRangeAtPosition(cursor);
    const isName = word && !KEYWORDS.has(doc.getText(word));
    const nameTarget = isName && findTarget(doc, word.end);
    if (nameTarget?.name) {
        commands.push(...editorCommands(contextFor(doc, word.end, nameTarget), offered, ['name']));
    }
    const startLine = statementStartLine(doc, cursor.line);
    const end = startLine !== undefined && statementEnd(doc, startLine);
    const statement = end && findTarget(doc, end);
    if (statement?.isStatement && statement.range.start.line === startLine) {
        commands.push(...statementCommands(contextFor(doc, end, statement), offered));
    }
    return commands;
}

/** The line where the statement on `line` starts: the line itself, or for `}` its block's statement. */
function statementStartLine(doc, line) {
    const text = doc.lineAt(line).text;
    const indent = doc.lineAt(line).firstNonWhitespaceCharacterIndex;
    if (text[indent] !== '}') return line;
    return findTarget(doc, new vscode.Position(line, indent + 1))?.range.start.line;
}

function commandsForSelection(doc, selection, offered) {
    const text = doc.getText(selection);
    const isName = /^[\w$]+$/.test(text);
    const target = {
        range: selection,
        name: isName ? selection.start : undefined,
        nameRange: isName ? selection : undefined,
        isStatement: coversWholeLines(doc, selection),
    };
    const ctx = contextFor(doc, selection.end, target);
    return [...(isName ? editorCommands(ctx, offered, ['name']) : []), ...statementCommands(ctx, offered)];
}

function statementCommands(ctx, offered) {
    return [...invertIfCommands(ctx), ...surroundCommands(ctx, offered), ...editorCommands(ctx, offered, ['target'])];
}

/** A context as if a dot had been typed at `end`, with nothing typed. */
function contextFor(doc, end, target) {
    return new DotContext(doc, { dot: end, filter: '', typedLength: 0 }, target);
}

/**
 * Where the statement starting on `line` ends: after its `;` (on that line), or after the `}`
 * closing its block, following `else`, `catch` and `finally` blocks too. A condition may span lines.
 */
function statementEnd(doc, line) {
    const all = doc.getText();
    let depth = 0;
    let i = doc.offsetAt(new vscode.Position(line, doc.lineAt(line).firstNonWhitespaceCharacterIndex));
    for (; i < all.length; i++) {
        const ch = all[i];
        if (QUOTES.includes(ch)) {
            i = skipString(all, i);
            continue;
        }
        const commentEnd = skipComment(all, i);
        if (commentEnd >= 0) {
            i = commentEnd;
            continue;
        }
        if (ch === '(' || ch === '[') depth++;
        else if (ch === ')' || ch === ']') depth--;
        else if (depth > 0) continue;
        else if (ch === ';') return doc.positionAt(i).line === line ? doc.positionAt(i + 1) : undefined;
        else if (ch === '{') return blockChainEnd(doc, all, i);
        else if (ch === '}') return undefined; // left the enclosing block
    }
    return undefined;
}

/** After the `}` closing the block opened at `open`, and any `else`/`catch`/`finally` blocks after it. */
function blockChainEnd(doc, all, open) {
    for (;;) {
        const close = matchForward(all, open);
        if (close < 0) return undefined;
        const rest = all.slice(close + 1);
        const next = CONTINUATION.exec(rest) && rest.indexOf('{');
        if (!next || next < 0) return doc.positionAt(close + 1);
        open = close + 1 + next;
    }
}

function coversWholeLines(doc, range) {
    const first = doc.lineAt(range.start.line);
    const last = doc.lineAt(range.end.line);
    return (
        range.start.character <= first.firstNonWhitespaceCharacterIndex &&
        last.text.slice(range.end.character).trim() === ''
    );
}

function toCodeAction(command) {
    const kind = command.title.startsWith('Surround with')
        ? KIND.surround
        : command.title.startsWith('Invert')
          ? KIND.rewrite
          : undefined;
    const action = new vscode.CodeAction(command.title, kind);
    action.command = { command: COMMANDS.run, title: command.title, arguments: [command] };
    return action;
}

module.exports = { registerCodeActionMenu, provideCodeActions };
