'use strict';
// Previews of a command's result, shown in the suggestion's details pane (IntelliJ shows them
// next to the list). The pane opens with ⌃Space ("Show More"); VS Code then keeps it open.
const vscode = require('vscode');
const { LIMITS } = require('./constants');

/** Markdown code block of `lines`, without their common indentation and cut to the preview length. */
function codeBlock(lines, languageId, note) {
    const markdown = new vscode.MarkdownString();
    if (note) markdown.appendMarkdown(`${note}\n\n`);
    let shown = dedent(lines);
    if (shown.length > LIMITS.previewLines) shown = [...shown.slice(0, LIMITS.previewLines - 1), '…'];
    markdown.appendCodeblock(shown.join('\n'), languageId);
    return markdown;
}

function dedent(lines) {
    const indents = lines.filter((line) => line.trim()).map(indentOf);
    const common = indents.length ? Math.min(...indents) : 0;
    return lines.map((line) => line.slice(Math.min(common, indentOf(line))));
}

function indentOf(line) {
    return line.length - line.trimStart().length;
}

/**
 * The lines an edit changes, with one line of context around them.
 * @param {string[]} before     the document's lines
 * @param {vscode.TextEdit[]} edits  edits on those lines
 */
function changedLines(before, edits) {
    const after = applyEdits(before, edits);
    let top = 0;
    while (top < before.length && top < after.length && before[top] === after[top]) top++;
    let bottom = 0;
    while (
        bottom < before.length - top &&
        bottom < after.length - top &&
        before[before.length - 1 - bottom] === after[after.length - 1 - bottom]
    )
        bottom++;
    const from = Math.max(0, top - 1);
    const to = Math.min(after.length, after.length - bottom + 1);
    return to > from ? after.slice(from, to) : [];
}

function applyEdits(lines, edits) {
    const lineStarts = [0];
    for (const line of lines) lineStarts.push(lineStarts[lineStarts.length - 1] + line.length + 1);
    const offset = (position) => lineStarts[Math.min(position.line, lines.length - 1)] + position.character;
    let text = lines.join('\n');
    // from the end backwards, so earlier offsets stay valid
    const sorted = [...edits].sort((a, b) => offset(b.range.start) - offset(a.range.start));
    for (const edit of sorted) {
        text = text.slice(0, offset(edit.range.start)) + (edit.newText ?? '') + text.slice(offset(edit.range.end));
    }
    return text.split('\n');
}

module.exports = { codeBlock, changedLines };
