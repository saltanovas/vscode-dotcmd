'use strict';
// Highlighting the code the focused command acts on (IntelliJ's green).
//
// VS Code doesn't tell extensions which suggestion is focused. Two signals are combined:
//  - resolveCompletionItem runs the first time an item gets focus (and only then: VS Code caches
//    the result), which tells exactly which command is focused;
//  - the arrow keys are routed through our navigation commands, which move a known position.
// Rows are counted from the top of the list. With nothing typed after the dot, our commands come
// last, in our order, so once one of them has been focused, every row's command is known. Once
// letters are typed, VS Code orders by match score, so only the resolve signal is used.
const vscode = require('vscode');
const { LISTED_CONTEXT_KEY, TARGET_COLOR } = require('./constants');
const { readSettings } = require('./settings');

/** Stands for the "Commands" heading row; it sits right above the first command (index -1). */
const HEADING = Object.freeze({ isHeading: true });
const HEADING_INDEX = -1;

class FocusTracker {
    /** @param {vscode.LogOutputChannel} log */
    constructor(log) {
        this.log = log;
        this.decoration = vscode.window.createTextEditorDecorationType({
            backgroundColor: new vscode.ThemeColor(TARGET_COLOR),
            overviewRulerColor: new vscode.ThemeColor(TARGET_COLOR),
            overviewRulerLane: vscode.OverviewRulerLane.Full,
        });
        /** Direction of the last arrow key (+1 down, -1 up), to step over the heading the same way. */
        this.lastDirection = 1;
        this.#forget();
    }

    dispose() {
        this.clear('disposed');
        this.decoration.dispose();
    }

    /**
     * The suggest list was (re)computed with these commands.
     * @param {vscode.TextEditor} editor
     * @param {import('./commands/dotCommand').DotCommand[]} commands  in list order
     * @param {{ inOrder: boolean, hasHeading: boolean, cursor: vscode.Position }} list
     */
    listShown(editor, commands, { inOrder, hasHeading, cursor }) {
        this.editor = editor;
        this.commands = commands;
        this.inOrder = inOrder;
        this.hasHeading = hasHeading;
        this.cursor = cursor;
        this.version = editor.document.version;
        this.focusedRow = inOrder ? 0 : undefined; // VS Code focuses the first row
        this.focusedIndex = undefined;
        this.firstCommandRow = undefined;
        this.lastDirection = 1;
        vscode.commands.executeCommand('setContext', LISTED_CONTEXT_KEY, true);
        this.log.trace(
            `list: ${commands.length} commands, ${inOrder ? 'nothing typed' : 'filtered'}${hasHeading ? ', with heading' : ''}`,
        );
        this.#updateHighlight();
    }

    /**
     * A suggestion of ours got focus for the first time.
     * @param {import('./commands/dotCommand').DotCommand | typeof HEADING} command
     * @returns {boolean} true if it is the heading, which the caller should step over
     */
    suggestionFocused(command) {
        if (!this.editor) return false;
        if (command === HEADING) {
            const positionUnknown = this.focusedIndex === undefined || this.focusedIndex === HEADING_INDEX;
            if (!this.hasHeading || !positionUnknown) return false;
            this.#focusIndex(HEADING_INDEX);
            return true;
        }
        const index = this.commands.indexOf(command);
        this.log.trace(`focused: ${command.title} → ${index < 0 ? 'not in the current list' : '#' + index}`);
        if (index >= 0) this.#focusIndex(index);
        return false;
    }

    /** The focus moved by `delta` rows (0: a page jump, the position is lost). */
    moved(delta) {
        if (!this.editor) return;
        if (delta) this.lastDirection = delta;
        if (!delta || !this.inOrder) {
            this.focusedRow = this.focusedIndex = undefined;
        } else {
            if (this.focusedRow !== undefined) this.focusedRow += delta;
            if (this.focusedIndex !== undefined) this.focusedIndex += delta;
            // wrapped around the top, or went past our last command: position unknown
            const wrapped = this.focusedRow < 0 || this.focusedIndex >= this.commands.length;
            if (wrapped) this.focusedRow = this.focusedIndex = undefined;
            this.#inferPosition();
        }
        this.#updateHighlight();
    }

    get isOnHeading() {
        return this.hasHeading && this.focusedIndex === HEADING_INDEX;
    }

    /**
     * Whether a cursor change belongs to the keystroke that produced the current list (it can
     * arrive after the list itself), rather than the user moving away.
     */
    isOwnCursorChange(event) {
        const active = event.selections[0]?.active;
        return Boolean(
            active && this.cursor && active.isEqual(this.cursor) && event.textEditor.document.version === this.version,
        );
    }

    /** Stop tracking: the list is gone or a command was chosen. */
    clear(reason) {
        if (!this.editor) return;
        this.editor.setDecorations(this.decoration, []);
        this.#forget();
        vscode.commands.executeCommand('setContext', LISTED_CONTEXT_KEY, false);
        this.log.trace(`tracking ended: ${reason}`);
    }

    #forget() {
        this.editor = undefined;
        this.commands = [];
        this.inOrder = false;
        this.hasHeading = false;
        this.cursor = undefined;
        this.version = undefined;
        this.focusedRow = undefined; // focused row from the top of the list, if known
        this.focusedIndex = undefined; // index of the focused command (-1: heading), if known
        this.firstCommandRow = undefined; // row of our first command, once learned
    }

    #focusIndex(index) {
        this.focusedIndex = index;
        if (!this.inOrder) this.focusedRow = undefined;
        this.#inferPosition();
        this.#updateHighlight();
    }

    /** Fills in whichever of row, index and first-command row follows from the other two. */
    #inferPosition() {
        const { focusedRow, focusedIndex } = this;
        if (this.firstCommandRow === undefined && focusedRow !== undefined && focusedIndex !== undefined) {
            this.firstCommandRow = focusedRow - focusedIndex;
        }
        if (this.firstCommandRow === undefined) return;
        if (focusedIndex === undefined && focusedRow !== undefined)
            this.focusedIndex = focusedRow - this.firstCommandRow;
        if (focusedRow === undefined && focusedIndex !== undefined)
            this.focusedRow = this.firstCommandRow + focusedIndex;
    }

    #updateHighlight() {
        if (!this.editor) return;
        const index = this.focusedIndex;
        const onCommand = index !== undefined && index >= 0 && index < this.commands.length;
        const range = onCommand && readSettings().highlightTarget ? this.commands[index].highlight() : undefined;
        this.editor.setDecorations(this.decoration, range ? [range] : []);
        this.log.trace(range ? `highlight lines ${range.start.line + 1}–${range.end.line + 1}` : 'highlight cleared');
    }
}

module.exports = { FocusTracker, HEADING };
