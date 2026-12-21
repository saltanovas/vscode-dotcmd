'use strict';
// Whether a dot typed right after some code can be member access (the start of a member name).
// Where it can't, the language server's suggestions there are everything in scope, and dotcmd
// puts its commands first.
//
// After `;` it never can. After `}` it depends on whether the brace ends an expression or a
// statement, which each language answers with one of the CLOSING_BRACE_RULES (see languages.js).
const { matchBackward } = require('./textScan');
const { languageSupport } = require('./languages');

/** Statements whose closing `}` can't be followed by member access. */
const CONTROL_FLOW_STATEMENT = /^(if|else|for|while|do|switch|select|try|catch|finally|synchronized)\b/;

/** What comes before an anonymous class's `(`: `new Runnable`, `new Comparator<String>`, `outer.new Inner`. */
const JAVA_ANONYMOUS_CLASS = /\bnew\s+[\w$.]+\s*(<[^()]*>)?\s*$/;

/** What comes before an array creation's `{`: `new int[]`, `new String[][]`. */
const JAVA_ARRAY_CREATION = /\bnew\s+[\w$.]+\s*(<[^()]*>)?\s*(\[[^\]]*\]\s*)+$/;

/**
 * Whether the `}` at the end of `text` (a statement or expression ending in that brace) ends an
 * expression. By rule name, as languages.js refers to them.
 * @type {Record<string, (text: string) => boolean>}
 */
const CLOSING_BRACE_RULES = {
    /**
     * Java's grammar: a `}` ends an expression only for an anonymous class or an array creation.
     * Every other block (if, for, try, a method, a lambda, an initializer, a class or enum body, a
     * switch) can't be followed by a dot.
     */
    java(text) {
        const open = matchBackward(text, text.length - 1);
        if (open < 0) return true;   // can't tell: keep the usual order
        const before = text.slice(0, open).trimEnd();
        if (before.endsWith(']')) return JAVA_ARRAY_CREATION.test(before);
        if (!before.endsWith(')')) return false;
        const paren = matchBackward(before, before.length - 1);
        return paren >= 0 && JAVA_ANONYMOUS_CLASS.test(before.slice(0, paren));
    },
    /**
     * Only the `}` of a control-flow statement is known to end a statement: elsewhere it may end an
     * object or composite literal (`{a: 1}.a`, `Point{1, 2}.String()`) or a function expression.
     */
    controlFlow(text) {
        return !CONTROL_FLOW_STATEMENT.test(text);
    },
    /** Braces only make expressions (Python's dict and set literals). */
    expression() {
        return true;
    },
};

/**
 * Whether a dot right after `code` (the target's text) can be member access.
 * @param {string} code
 * @param {string} languageId
 */
function canBeMemberAccess(code, languageId) {
    const text = code.trimEnd();
    if (text.endsWith(';')) return false;
    if (!text.endsWith('}')) return true;
    const rule = CLOSING_BRACE_RULES[languageSupport(languageId).closingBrace] ?? CLOSING_BRACE_RULES.controlFlow;
    return rule(text);
}

module.exports = { canBeMemberAccess, CLOSING_BRACE_RULES };
