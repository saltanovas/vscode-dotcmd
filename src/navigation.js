'use strict';
// Moving through the suggest list. The arrow keys are bound to these commands while our commands
// are listed (package.json), so the focus tracker can follow them.
const vscode = require('vscode');
const { COMMANDS } = require('./constants');

const NAVIGATION = [
    { command: COMMANDS.next, delta: 1, suggestCommand: 'selectNextSuggestion' },
    { command: COMMANDS.prev, delta: -1, suggestCommand: 'selectPrevSuggestion' },
    { command: COMMANDS.pageNext, delta: 0, suggestCommand: 'selectNextPageSuggestion' },
    { command: COMMANDS.pagePrev, delta: 0, suggestCommand: 'selectPrevPageSuggestion' },
];

/** Moves the list focus, stepping over the "Commands" heading like IntelliJ (it can't be selected there). */
async function moveFocus(focus, delta, suggestCommand) {
    focus.moved(delta);
    await vscode.commands.executeCommand(suggestCommand);
    if (focus.isOnHeading) {
        focus.moved(delta);
        await vscode.commands.executeCommand(suggestCommand);
    }
}

/** The heading got focus some other way (e.g. it is the first row): move on in the last direction. */
function stepOverHeading(focus) {
    const delta = focus.lastDirection;
    focus.moved(delta);
    return vscode.commands.executeCommand(delta < 0 ? 'selectPrevSuggestion' : 'selectNextSuggestion');
}

/** @param {import('./focus').FocusTracker} focus */
function registerNavigation(focus) {
    return NAVIGATION.map(({ command, delta, suggestCommand }) =>
        vscode.commands.registerCommand(command, () => moveFocus(focus, delta, suggestCommand)),
    );
}

module.exports = { registerNavigation, stepOverHeading };
