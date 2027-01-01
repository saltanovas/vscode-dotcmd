'use strict';
// IntelliJ's "Copy reference": a fully qualified name such as io.github.app.Config#read for Java,
// otherwise path:line. It goes through the declaration, so it works on usages too.
const vscode = require('vscode');

const JAVA_PACKAGE = /^\s*package\s+([\w.]+)\s*;/m;
/** A method's symbol name includes its parameters: `read(Path)`. */
const PARAMETERS = /\(.*$/;

/**
 * @param {vscode.TextDocument} doc
 * @param {vscode.Position} name  a name in `doc`
 */
async function copyReference(doc, name) {
    const { uri, position } = await declarationOf(doc, name);
    const declaringDoc = uri.toString() === doc.uri.toString() ? doc : await vscode.workspace.openTextDocument(uri);
    if (declaringDoc.languageId === 'java') {
        const qualified = await javaReference(declaringDoc, position);
        if (qualified) return qualified;
    }
    return `${vscode.workspace.asRelativePath(uri, false)}:${position.line + 1}`;
}

async function declarationOf(doc, name) {
    try {
        const [declaration] =
            (await vscode.commands.executeCommand('vscode.executeDefinitionProvider', doc.uri, name)) ?? [];
        if (declaration) {
            const range = declaration.targetSelectionRange ?? declaration.targetRange ?? declaration.range;
            return { uri: declaration.targetUri ?? declaration.uri, position: range.start };
        }
    } catch {
        // no definition provider: use the name itself
    }
    return { uri: doc.uri, position: name };
}

/** `package.Outer.Inner#member` for the declaration at `position`. */
async function javaReference(doc, position) {
    const symbols = (await vscode.commands.executeCommand('vscode.executeDocumentSymbolProvider', doc.uri)) ?? [];
    const path = symbolPath(symbols, position);
    const typeKinds = [
        vscode.SymbolKind.Class,
        vscode.SymbolKind.Interface,
        vscode.SymbolKind.Enum,
        vscode.SymbolKind.Struct,
    ];
    const types = path.filter((symbol) => typeKinds.includes(symbol.kind)).map((symbol) => symbol.name);
    if (!types.length) return undefined;
    const innermost = path[path.length - 1];
    const member = typeKinds.includes(innermost.kind) ? undefined : innermost.name.replace(PARAMETERS, '');
    const packageName = JAVA_PACKAGE.exec(doc.getText())?.[1];
    return [packageName, types.join('.')].filter(Boolean).join('.') + (member ? `#${member}` : '');
}

/** The symbols containing `position`, outermost first, down to the one it names. */
function symbolPath(symbols, position) {
    const path = [];
    let level = symbols;
    for (;;) {
        const symbol = level.find((s) => s.range?.contains(position));
        if (!symbol) return path;
        path.push(symbol);
        if (symbol.selectionRange?.contains(position)) return path;
        level = symbol.children ?? [];
    }
}

module.exports = { copyReference };
