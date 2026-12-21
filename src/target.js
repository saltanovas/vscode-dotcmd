'use strict';
// Where the dot was typed and what code it was typed after.
const vscode = require('vscode');
const { IDENTIFIER_CHAR, matchBackward } = require('./textScan');

/**
 * @typedef {object} TypedDot
 * @property {vscode.Position} dot   where the first '.' is
 * @property {number} dotCount       1 for '.', 2 for '..' (commands first)
 * @property {string} filter         what was typed after the dot(s) to filter the list
 * @property {number} typedLength    the dot(s) and the filter together
 */

/**
 * @typedef {object} Target
 * @property {vscode.Range} range               the code the dot was typed after
 * @property {vscode.Position} [name]            start of the name right before the dot, if any
 * @property {vscode.Range} [nameRange]
 * @property {boolean} isStatement               a whole statement or block, so it can be surrounded
 */

const TYPED_DOT = /(\.\.?)([\w ]*)$/;
/** A number literal right before the dot: `1.` is the start of `1.5`, not a command. */
const NUMBER_BEFORE = /(^|[^\w$])\d+$/;
/** What may follow the target on its line without making it part of a longer expression. */
const TYPED_AFTER_TARGET = /^\s*\.\.?[\w ]*/;

/**
 * The '.' or '..' right before the cursor, with the letters typed after it.
 * @returns {TypedDot | undefined}
 */
function findTypedDot(doc, position) {
    const prefix = doc.lineAt(position.line).text.slice(0, position.character);
    const match = TYPED_DOT.exec(prefix);
    if (!match) return undefined;
    const [typed, dots, filter] = match;
    const dot = position.translate(0, -typed.length);
    const before = prefix.slice(0, dot.character);
    // a number literal, or a third dot (JavaScript's spread '...')
    if (NUMBER_BEFORE.test(before) || before.endsWith('.')) return undefined;
    return { dot, dotCount: dots.length, filter, typedLength: typed.length };
}

/**
 * The code the dot was typed after:
 * `}` → the whole block statement (if/else chains, loops, methods…), `;` → the statement,
 * `)`, `]` or a name → the expression chain (`a.b(c)[0]`).
 * @returns {Target | undefined}
 */
function findTarget(doc, dot) {
    // Only the text before the dot is needed: the target ends there.
    const text = doc.getText(new vscode.Range(new vscode.Position(0, 0), dot));
    let last = text.length - 1;
    while (last >= 0 && /\s/.test(text[last])) last--;
    if (last < 0) return undefined;
    const ch = text[last];
    const end = last + 1;
    // A dot after a gap only counts after a finished statement. Anything else is a call chain
    // continued on a new line (`foo()\n    .bar()`), which is left to the language.
    if (end !== text.length && ch !== '}' && ch !== ';') return undefined;

    let start;
    let name;
    if (ch === '}') {
        start = blockStatementStart(doc, text, last);
        if (start < 0) return undefined;
    } else if (ch === ';') {
        start = lineIndentStart(doc, last);
    } else if (ch === ')' || ch === ']' || IDENTIFIER_CHAR.test(ch)) {
        start = chainStart(text, end);
        if (IDENTIFIER_CHAR.test(ch)) name = doc.positionAt(identifierStart(text, last));
    } else {
        return undefined;
    }

    const range = new vscode.Range(doc.positionAt(start), doc.positionAt(end));
    return {
        range,
        name,
        nameRange: name && doc.getWordRangeAtPosition(name),
        isStatement: ch === '}' || ch === ';' || isAloneOnItsLines(doc, start, range),
    };
}

/** Start of the statement a block belongs to, walking back over `} else {` and `} catch (…) {`. */
function blockStatementStart(doc, text, close) {
    for (;;) {
        const open = matchBackward(text, close);
        if (open < 0) return -1;
        const start = headerStart(doc, text, lineIndentStart(doc, open));
        if (text[start] === '}' && start < open) close = start;
        else return start;
    }
}

/** A line starting with `)` ends a condition spanning lines (`if (\n a\n) {`): its start is where `(` is. */
function headerStart(doc, text, start) {
    while (text[start] === ')') {
        const open = matchBackward(text, start);
        if (open < 0) return start;
        start = lineIndentStart(doc, open);
    }
    return start;
}

/** Start offset of a call/field chain ending at `end` (exclusive), e.g. `a.b(c).d`. */
function chainStart(text, end) {
    let i = end;
    for (;;) {
        while (i > 0 && IDENTIFIER_CHAR.test(text[i - 1])) i--;
        const before = text[i - 1];
        if (before === '.') {
            i--;
        } else if (before === ')' || before === ']') {
            const open = matchBackward(text, i - 1);
            if (open < 0) return i;
            i = open;
        } else {
            return i;
        }
    }
}

function identifierStart(text, last) {
    let start = last;
    while (start > 0 && IDENTIFIER_CHAR.test(text[start - 1])) start--;
    return start;
}

/** Offset of the first non-blank character on the line containing `offset`. */
function lineIndentStart(doc, offset) {
    const line = doc.lineAt(doc.positionAt(offset).line);
    return doc.offsetAt(line.range.start) + line.firstNonWhitespaceCharacterIndex;
}

/** An expression that is all there is on its lines (ignoring the typed dot and filter after it). */
function isAloneOnItsLines(doc, start, range) {
    const after = doc.lineAt(range.end.line).text.slice(range.end.character).replace(TYPED_AFTER_TARGET, '');
    return start === lineIndentStart(doc, start) && after.trim() === '';
}

module.exports = { findTypedDot, findTarget, chainStart };
