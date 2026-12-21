'use strict';
// The shape every offered command has, whatever its source (language server, editor, template).
// The completion provider and the focus tracker only work with this shape.

/**
 * @typedef {object} DotCommand
 * @property {import('../dotContext').DotContext} ctx  the dot it was offered for
 * @property {string} title
 * @property {number} group                 a GROUP value (list order and bulb color)
 * @property {string} [keys]                shortcut shown next to the title
 * @property {string} [aliases]             extra words to find it by (`.fmt` finds "Reformat code")
 * @property {() => import('vscode').Range | undefined} highlight   the code it acts on
 * @property {() => Promise<import('vscode').MarkdownString | undefined> | import('vscode').MarkdownString | undefined} [preview]
 * @property {(editor: import('vscode').TextEditor) => Promise<unknown>} run   runs it; the typed dot is already removed
 */

/** Title comparison that ignores case, quotes and spaces ("Surround with try/catch" = "Surround with 'try / catch'"). */
function sameTitle(a, b) {
    const normalize = (title) => title.toLowerCase().replace(/['\s]/g, '');
    return normalize(a) === normalize(b);
}

module.exports = { sameTitle };
