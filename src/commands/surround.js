'use strict';
// "Surround with" commands from the per-language templates (see languages.js).
const vscode = require('vscode');
const { GROUP } = require('../constants');
const { languageSupport } = require('../languages');
const { codeBlock } = require('../preview');
const { sameTitle } = require('./dotCommand');

/**
 * @param {import('../dotContext').DotContext} ctx
 * @param {string[]} offeredTitles  titles the language server already offers ("Surround with try/catch")
 * @returns {import('./dotCommand').DotCommand[]}
 */
function surroundCommands(ctx, offeredTitles) {
    if (!ctx.target.isStatement) return [];
    return Object.entries(languageSupport(ctx.languageId).surround)
        .map(([name, template]) => ({ title: `Surround with '${name}'`, template }))
        .filter(({ title }) => !offeredTitles.some((offered) => sameTitle(offered, title)))
        .map(({ title, template }) => ({
            ctx,
            title,
            group: GROUP.editor,
            aliases: 'wrap',
            highlight: () => ctx.target.range,
            preview() {
                const lines = ctx.linesWithoutTyped();
                const snippet = surroundSnippet((line) => lines[line], ctx.target.range, template);
                return codeBlock(snippetToText(snippet, ctx.indentUnit()).split('\n'), ctx.languageId);
            },
            async run(editor) {
                const { doc } = ctx;
                const { range } = ctx.target;
                const snippet = surroundSnippet((line) => doc.lineAt(line).text, range, template);
                const firstLine = doc.lineAt(range.start.line);
                const replaced = new vscode.Range(
                    firstLine.range.start.translate(0, firstLine.firstNonWhitespaceCharacterIndex),
                    doc.lineAt(range.end.line).range.end,
                );
                await editor.insertSnippet(new vscode.SnippetString(snippet), replaced);
            },
        }));
}

/**
 * The template with the target's lines in it, one level deeper.
 * @param {(line: number) => string} lineText
 */
function surroundSnippet(lineText, range, template) {
    const escapeSnippet = (text) => text.replace(/[\\$}]/g, '\\$&');
    const body = bodyLines(lineText, range)
        .map((line) => (line ? '\t' + escapeSnippet(line) : ''))
        .join('\n');
    return template.replace('${body}', body);
}

/** The target's whole lines without their common indentation. */
function bodyLines(lineText, range) {
    const lines = [];
    for (let line = range.start.line; line <= range.end.line; line++) lines.push(lineText(line));
    const indentOf = (line) => line.length - line.trimStart().length;
    const common = Math.min(...lines.filter((line) => line.trim()).map(indentOf));
    return lines.map((line) => line.slice(Math.min(common, indentOf(line))));
}

/** A snippet as the text it inserts (tab stops show their defaults), for the preview. */
function snippetToText(snippet, indentUnit) {
    return snippet
        .replace(/\$\{\d+:([^}]*)\}/g, '$1')
        .replace(/\$\d+/g, '')
        .replace(/\\([\\$}])/g, '$1')
        .replace(/^\t+/gm, (tabs) => indentUnit.repeat(tabs.length));
}

module.exports = { surroundCommands, surroundSnippet, snippetToText };
