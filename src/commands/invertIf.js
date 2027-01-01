'use strict';
// IntelliJ's "Invert 'if' condition": negates the condition and swaps the branches, so the code
// still does the same. (The Java language server only has "Invert conditions", which negates the
// condition in place and so changes what the code does.)
//
//   if (c) {A} else {B}  →  if (!c) {B} else {A}
//   if (c) {A}           →  if (!c) {} else {A}
const { GROUP } = require('../constants');
const { languageSupport } = require('../languages');
const { codeBlock } = require('../preview');
const { matchForward, splitTopLevel, isParenthesized } = require('../textScan');

const TITLE = "Invert 'if' condition";
const ALIASES = 'negate flip swap';

const COMPARISON_OPERATORS = ['===', '!==', '==', '!=', '<=', '>=', '<', '>'];
const INVERSE_OPERATOR = {
    '===': '!==',
    '!==': '===',
    '==': '!=',
    '!=': '==',
    '<=': '>',
    '>=': '<',
    '<': '>=',
    '>': '<=',
};
/** A name, field access or call chain that `!` can be put in front of without parentheses. */
const SIMPLE_OPERAND = /^[\w$.]+(\([^()]*\))*$/;
/** Operators around which a comparison must not be flipped: ternary, lambda, shift, assignment, instanceof. */
const NOT_A_PLAIN_COMPARISON = /\?|->|=>|<<|>>|\binstanceof\b|(^|[^=!<>])=($|[^=])/;

/**
 * @param {import('../dotContext').DotContext} ctx
 * @returns {import('./dotCommand').DotCommand[]}
 */
function invertIfCommands(ctx) {
    if (!languageSupport(ctx.languageId).invertIf || !ctx.target.isStatement) return [];
    const { range } = ctx.target;
    const inverted = () => invertIf(ctx.doc.getText(range), ctx.indentUnit());
    if (!inverted()) return [];
    return [
        {
            ctx,
            title: TITLE,
            group: GROUP.codeAction,
            aliases: ALIASES,
            highlight: () => range,
            preview() {
                const indent = ctx.linesWithoutTyped()[range.start.line].slice(0, range.start.character);
                return codeBlock((indent + inverted()).split('\n'), ctx.languageId);
            },
            async run(editor) {
                const text = inverted();
                if (text) await editor.edit((builder) => builder.replace(range, text));
            },
        },
    ];
}

/**
 * The inverted if statement, or undefined if `text` isn't a braced `if` (with an optional braced
 * `else` or `else if`).
 * @param {string} text        starts with `if`
 * @param {string} indentUnit  one level of indentation, for an `else if` that becomes nested
 */
function invertIf(text, indentUnit) {
    const statement = parseIf(text);
    if (!statement) return undefined;
    const { condition, thenBody, closingIndent, elseBody } = statement;
    const newThen =
        elseBody === undefined
            ? `\n${closingIndent}`
            : elseBody.isIf
              ? nestElseIf(elseBody.text, closingIndent, indentUnit)
              : elseBody.text;
    return `if (${negate(condition)}) {${newThen}} else {${thenBody}}`;
}

function parseIf(text) {
    const head = /^if\s*\(/.exec(text);
    if (!head) return undefined;
    const conditionOpen = head[0].length - 1;
    const conditionClose = matchForward(text, conditionOpen);
    if (conditionClose < 0) return undefined;

    let thenOpen = conditionClose + 1;
    while (/\s/.test(text[thenOpen] ?? '')) thenOpen++;
    if (text[thenOpen] !== '{') return undefined;
    const thenClose = matchForward(text, thenOpen);
    if (thenClose < 0) return undefined;
    const thenBody = text.slice(thenOpen + 1, thenClose);

    const rest = text.slice(thenClose + 1).trim();
    const elseBody = rest ? parseElse(rest) : undefined;
    if (rest && !elseBody) return undefined;
    return {
        condition: text.slice(conditionOpen + 1, conditionClose),
        thenBody,
        closingIndent: /\n([ \t]*)$/.exec(thenBody)?.[1] ?? '',
        elseBody,
    };
}

/** `else {…}` → its body; `else if …` → the whole nested if. */
function parseElse(rest) {
    if (!rest.startsWith('else')) return undefined;
    const branch = rest.slice('else'.length).trimStart();
    if (branch.startsWith('{')) {
        return matchForward(branch, 0) === branch.length - 1 ? { text: branch.slice(1, -1), isIf: false } : undefined;
    }
    return /^if\b/.test(branch) ? { text: branch, isIf: true } : undefined;
}

/** An `else if …` chain moved inside the new first branch, one level deeper. */
function nestElseIf(elseIf, closingIndent, indentUnit) {
    const lines = elseIf.split('\n').map((line, i) => {
        if (i === 0) return closingIndent + indentUnit + line;
        return line.trim() ? indentUnit + line : line;
    });
    return `\n${lines.join('\n')}\n${closingIndent}`;
}

/** `!condition`, simplified: comparisons flip, `!x` loses its `!`, `&&` and `||` follow De Morgan. */
function negate(condition) {
    const c = condition.trim();
    if (isParenthesized(c)) return negate(c.slice(1, -1));

    const alternatives = splitTopLevel(c, '||');
    if (alternatives.length > 1) return alternatives.map(negate).map(parenthesizeOr).join(' && ');
    const conjuncts = splitTopLevel(c, '&&');
    if (conjuncts.length > 1) return conjuncts.map(negate).map(parenthesizeOr).join(' || ');

    if (c.startsWith('!') && c[1] !== '=') {
        const operand = c.slice(1).trim();
        if (isParenthesized(operand)) return operand.slice(1, -1).trim();
        if (SIMPLE_OPERAND.test(operand)) return operand;
    }
    const flipped = flipComparison(c);
    if (flipped) return flipped;
    return SIMPLE_OPERAND.test(c) ? `!${c}` : `!(${c})`;
}

function parenthesizeOr(expression) {
    return splitTopLevel(expression, '||').length > 1 ? `(${expression})` : expression;
}

/** `a < b` → `a >= b`, or undefined if `c` isn't a single plain comparison. */
function flipComparison(c) {
    if (NOT_A_PLAIN_COMPARISON.test(c)) return undefined;
    for (const operator of COMPARISON_OPERATORS) {
        const sides = splitTopLevel(c, operator);
        const [left, right] = sides;
        const isThisOperator = sides.length === 2 && left && right && !/[<>=!]$/.test(left) && !/^[<>=]/.test(right);
        if (!isThisOperator) continue;
        // `<` and `>` may be generics (List<String> x): only flip when both sides look like values
        if ((operator === '<' || operator === '>') && /[<>]/.test(left + right)) return undefined;
        return `${left} ${INVERSE_OPERATOR[operator]} ${right}`;
    }
    return undefined;
}

module.exports = { invertIfCommands, invertIf, negate };
