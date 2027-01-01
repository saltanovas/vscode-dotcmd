'use strict';
const test = require('node:test');
const assert = require('node:assert');
require('./vscode-mock');
const { canBeMemberAccess } = require('../src/memberAccess');

test('Java: only an anonymous class or an array creation can be followed by a member', () => {
    const expressions = [
        'new Runnable() {\n    public void run() {}\n}',
        'new Comparator<String>() {\n    public int compare(String a, String b) { return 0; }\n}',
        'outer.new Inner(1, "x") {\n}',
        'new java.util.ArrayList<>() {{ add(1); }}',
        'new int[] {1, 2}',
        'new String[][] {{"a"}}',
        'content.version()',
        'list',
    ];
    for (const code of expressions) assert.strictEqual(canBeMemberAccess(code, 'java'), true, code);

    const statements = [
        'if (a) {\n    b();\n}',
        'if (a) {\n    b();\n} else {\n    c();\n}',
        'for (int i = 0; i < n; i++) {\n}',
        'try {\n} catch (Exception e) {\n} finally {\n}',
        'void run() {\n}',
        'list.forEach(x -> {\n    go(x);\n})'.slice(0, -1), // the lambda body's }
        'static {\n}',
        'synchronized (this) {\n}',
        'int[] a = {1, 2}',
        'switch (k) {\n    case 1 -> go();\n}',
        'go();',
    ];
    for (const code of statements) assert.strictEqual(canBeMemberAccess(code, 'java'), false, code);
});

test('other languages: control-flow statements only', () => {
    assert.strictEqual(canBeMemberAccess('if (a) {\n}', 'javascript'), false);
    assert.strictEqual(canBeMemberAccess('Point{1, 2}', 'go'), true);
    assert.strictEqual(canBeMemberAccess('function () {\n}', 'javascript'), true);
    assert.strictEqual(canBeMemberAccess("{'a': 1}", 'python'), true);
});

test('every language names a closing-brace rule that exists', () => {
    const { languageSupport } = require('../src/languages');
    const { CLOSING_BRACE_RULES } = require('../src/memberAccess');
    for (const id of [
        'java',
        'javascript',
        'typescript',
        'javascriptreact',
        'typescriptreact',
        'go',
        'python',
        'unknown',
    ]) {
        assert.ok(CLOSING_BRACE_RULES[languageSupport(id).closingBrace], id);
    }
});
