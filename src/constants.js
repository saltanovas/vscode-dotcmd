'use strict';
// Names shared with package.json, and the numbers that tune the behaviour. Change them here only.

/** Settings section. The defaults of the settings live in package.json. */
const SETTINGS_SECTION = 'dotcmd';

/** Command IDs. The navigation ones are bound to keys in package.json (contributes.keybindings). */
const COMMANDS = Object.freeze({
    run: 'dotcmd.run',
    heading: 'dotcmd.heading',
    acceptAndDot: 'dotcmd.acceptAndDot',
    quickFix: 'dotcmd.quickFix',
    escape: 'dotcmd.escape',
    next: 'dotcmd.next',
    prev: 'dotcmd.prev',
    pageNext: 'dotcmd.pageNext',
    pagePrev: 'dotcmd.pagePrev',
});

/** Context key that is true while our commands are in the suggest list (used in keybinding `when` clauses). */
const LISTED_CONTEXT_KEY = 'dotcmd.listed';

/** Theme color of the highlighted target (contributes.colors). */
const TARGET_COLOR = 'dotcmd.targetBackground';

const OUTPUT_CHANNEL_NAME = 'dotcmd';

/** List order: fixes for errors and warnings first, then other code actions, then editor commands. */
const GROUP = Object.freeze({ fix: 0, codeAction: 1, editor: 2 });

/**
 * Invisible characters added to a suggestion's label. They end up in the row's aria-label, which
 * the optional stylesheet (extras/suggest-widget.css) matches to draw the bulbs and the heading.
 */
const ROW_MARKER = Object.freeze({ heading: '\u2062', command: '\u2063', fix: '\u2064' });

/** Label of the heading row above the commands. */
const HEADING_LABEL = 'Commands';

/** A sortText prefix that sorts after every ordinary suggestion. */
const SORT_LAST = '\uffff';

const LIMITS = Object.freeze({
    /** Longer previews are cut with '…'. */
    previewLines: 14,
    /** A longer expression is not logged by value; the logpoint logs "File:line reached" instead. */
    logExpressionLength: 60,
    /** Import statements are looked for in this many lines from the top of the file. */
    importScanLines: 400,
    statusMessageMs: 3000,
});

/**
 * How long the list waits for the language server's code actions. VS Code shows the list only once
 * every provider has answered, so a slow server would hold up the ordinary suggestions too. Later
 * answers still show up: the next keystroke reuses the same request.
 */
const CODE_ACTION_TIMEOUT_MS = 500;

/** How long the cursor must rest before dotcmd asks what ⌘. would offer there (see actionsBeforeDot.js). */
const CURSOR_REST_MS = 300;

/** A code action that wasn't resolved before it was chosen is asked for again; the server may still be catching up. */
const CODE_ACTION_RETRY = Object.freeze({ attempts: 5, delayMs: 150 });

/** Code actions that change a whole class or file (by title): nothing is highlighted for them. */
const WHOLE_FILE_ACTION_TITLE = /javadoc|generate|override|implement methods/i;

module.exports = {
    SETTINGS_SECTION,
    COMMANDS,
    LISTED_CONTEXT_KEY,
    TARGET_COLOR,
    OUTPUT_CHANNEL_NAME,
    GROUP,
    ROW_MARKER,
    HEADING_LABEL,
    SORT_LAST,
    LIMITS,
    CODE_ACTION_TIMEOUT_MS,
    CURSOR_REST_MS,
    CODE_ACTION_RETRY,
    WHOLE_FILE_ACTION_TITLE,
};
