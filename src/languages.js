'use strict';
// What each language supports beyond the language server's code actions.
//
// "Surround with" templates: `${body}` becomes the target's lines, indented one level; `$1`,
// `${1:default}` and `$0` are snippet tab stops. Templates use tabs; they are converted to the
// editor's indentation when inserted.
//
// `closingBrace`: how to tell whether a `}` ends an expression, which a dot may follow as member
// access, or a statement, after which the commands come first. One of the rules in memberAccess.js.

const C_LIKE_SURROUND = {
    'if': 'if (${1:condition}) {\n${body}\n}',
    'if / else': 'if (${1:condition}) {\n${body}\n} else {\n\t$0\n}',
    'while': 'while (${1:condition}) {\n${body}\n}',
    'do / while': 'do {\n${body}\n} while (${1:condition});',
};

const JAVA = {
    invertIf: true,
    closingBrace: 'java',
    surround: {
        ...C_LIKE_SURROUND,
        'for': 'for (${1:int i = 0}; ${2:i < n}; ${3:i++}) {\n${body}\n}',
        'try / catch': 'try {\n${body}\n} catch (${1:Exception} ${2:e}) {\n\t${3:throw new RuntimeException(e);}\n}',
        'try / catch / finally': 'try {\n${body}\n} catch (${1:Exception} ${2:e}) {\n\t${3:throw new RuntimeException(e);}\n} finally {\n\t$0\n}',
        'try / finally': 'try {\n${body}\n} finally {\n\t$0\n}',
        'synchronized': 'synchronized (${1:this}) {\n${body}\n}',
    },
};

const JAVASCRIPT = {
    invertIf: true,
    closingBrace: 'controlFlow',
    surround: {
        ...C_LIKE_SURROUND,
        'for': 'for (let ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n${body}\n}',
        'for…of': 'for (const ${1:item} of ${2:items}) {\n${body}\n}',
        'try / catch': 'try {\n${body}\n} catch (${1:e}) {\n\t$0\n}',
        'try / catch / finally': 'try {\n${body}\n} catch (${1:e}) {\n\t$2\n} finally {\n\t$0\n}',
        'try / finally': 'try {\n${body}\n} finally {\n\t$0\n}',
    },
};

const GO = {
    invertIf: false,
    closingBrace: 'controlFlow',
    surround: {
        'if': 'if ${1:condition} {\n${body}\n}',
        'for': 'for ${1:condition} {\n${body}\n}',
    },
};

const PYTHON = {
    invertIf: false,
    closingBrace: 'expression',   // braces are only dict and set literals
    surround: {
        'if': 'if ${1:condition}:\n${body}',
        'while': 'while ${1:condition}:\n${body}',
        'for': 'for ${1:item} in ${2:items}:\n${body}',
        'try / except': 'try:\n${body}\nexcept ${1:Exception}:\n\t${2:raise}',
        'with': 'with ${1:expression} as ${2:name}:\n${body}',
    },
};

const NONE = { invertIf: false, closingBrace: 'controlFlow', surround: {} };

/** @type {Record<string, {invertIf: boolean, closingBrace: string, surround: Record<string, string>}>} */
const LANGUAGES = {
    java: JAVA,
    javascript: JAVASCRIPT,
    typescript: JAVASCRIPT,
    javascriptreact: JAVASCRIPT,
    typescriptreact: JAVASCRIPT,
    go: GO,
    python: PYTHON,
};

/** @param {string} languageId */
function languageSupport(languageId) {
    return LANGUAGES[languageId] ?? NONE;
}

module.exports = { languageSupport };
