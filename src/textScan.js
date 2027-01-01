'use strict';
// Small scanners over source text. They know the brackets, strings and comments of C-like
// languages, which is enough to find statements and conditions without a parser.

const IDENTIFIER_CHAR = /[\w$]/;
// opening bracket → its closing bracket, and back
const CLOSER_OF = { '(': ')', '[': ']', '{': '}' };
const OPENER_OF = { ')': '(', ']': '[', '}': '{' };
const QUOTES = '"\'`';

/** Index of the quote that ends the string starting at `start` (or the end of the text). */
function skipString(text, start) {
    const quote = text[start];
    for (let i = start + 1; i < text.length; i++) {
        if (text[i] === '\\') i++;
        else if (text[i] === quote) return i;
    }
    return text.length;
}

/** Index of the last character of the comment starting at `start`, or -1 if there is none there. */
function skipComment(text, start) {
    if (text[start] !== '/') return -1;
    if (text[start + 1] === '/') {
        const end = text.indexOf('\n', start);
        return end < 0 ? text.length : end - 1;
    }
    if (text[start + 1] === '*') {
        const end = text.indexOf('*/', start + 2);
        return end < 0 ? text.length : end + 1;
    }
    return -1;
}

/**
 * Index of the bracket that opens the one at `close`, scanning backwards; -1 if none.
 * Strings and comments are not skipped (scanning them backwards is ambiguous).
 */
function matchBackward(text, close) {
    const open = OPENER_OF[text[close]];
    let depth = 0;
    for (let i = close; i >= 0; i--) {
        if (text[i] === text[close]) depth++;
        else if (text[i] === open && --depth === 0) return i;
    }
    return -1;
}

/** Index of the bracket that closes the one at `open`, skipping strings and comments; -1 if none. */
function matchForward(text, open) {
    const close = CLOSER_OF[text[open]];
    let depth = 0;
    for (let i = open; i < text.length; i++) {
        const ch = text[i];
        if (QUOTES.includes(ch)) {
            i = skipString(text, i);
            continue;
        }
        const commentEnd = skipComment(text, i);
        if (commentEnd >= 0) {
            i = commentEnd;
            continue;
        }
        if (ch === text[open]) depth++;
        else if (ch === close && --depth === 0) return i;
    }
    return -1;
}

/** Splits `text` on `operator` where it appears outside brackets and strings. The parts are trimmed. */
function splitTopLevel(text, operator) {
    const parts = [];
    let depth = 0;
    let partStart = 0;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (QUOTES.includes(ch)) {
            i = skipString(text, i);
            continue;
        }
        if (ch in CLOSER_OF) depth++;
        else if (ch in OPENER_OF) depth--;
        else if (depth === 0 && text.startsWith(operator, i)) {
            parts.push(text.slice(partStart, i));
            i += operator.length - 1;
            partStart = i + 1;
        }
    }
    parts.push(text.slice(partStart));
    return parts.map((part) => part.trim());
}

/** Whether `text` is one parenthesized group, like `(a && b)` (but not `(a) && (b)`). */
function isParenthesized(text) {
    return text.startsWith('(') && matchForward(text, 0) === text.length - 1;
}

module.exports = {
    IDENTIFIER_CHAR,
    QUOTES,
    skipString,
    skipComment,
    matchBackward,
    matchForward,
    splitTopLevel,
    isParenthesized,
};
