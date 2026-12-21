'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { vscode, createDocument } = require('./vscode-mock');
const { findTypedDot, findTarget } = require('../src/target');

const { Position } = vscode;

function targetAt(text, line, character, languageId) {
    const doc = createDocument(`/ws/T${Math.random()}.java`, text, languageId);
    const typed = findTypedDot(doc, new Position(line, character));
    return { doc, typed, target: typed && findTarget(doc, typed.dot) };
}

const rangeOf = ({ start, end }) => [start.line, start.character, end.line, end.character];

test('a name before the dot is the target and its name', () => {
    const { typed, target } = targetAt('    content.', 0, 12);
    assert.deepStrictEqual([typed.dotCount, typed.filter, typed.typedLength], [1, '', 1]);
    assert.deepStrictEqual(rangeOf(target.range), [0, 4, 0, 11]);
    assert.deepStrictEqual([target.name.line, target.name.character], [0, 4]);
    assert.strictEqual(target.isStatement, true);
});

test('a call chain is one target; letters after the dot are the filter', () => {
    const { typed, target } = targetAt('x = a.b(c)[0].ref', 0, 17);
    assert.strictEqual(typed.filter, 'ref');
    assert.deepStrictEqual(rangeOf(target.range), [0, 4, 0, 13]);
    assert.strictEqual(target.isStatement, false);
});

test("'..' is counted, and a block target spans its whole if/else chain", () => {
    const text = 'class C {\n  void f() {\n    if (a) {\n      b();\n    } else {\n      c();\n    }..\n  }\n}';
    const { typed, target } = targetAt(text, 6, 7);
    assert.strictEqual(typed.dotCount, 2);
    assert.deepStrictEqual(rangeOf(target.range), [2, 4, 6, 5]);
    assert.strictEqual(target.isStatement, true);
});

test('number literals, spread and continued chains are left alone', () => {
    assert.strictEqual(targetAt('x = 1.', 0, 6).typed, undefined);
    assert.strictEqual(targetAt('f(...', 0, 5).typed, undefined);
    assert.strictEqual(targetAt('foo()\n    .', 1, 5).target, undefined);
});

test('a block whose condition spans lines starts at the if', () => {
    const text = 'class C {\n  void f() {\n    if (\n      a\n      && b\n    ) {\n      go();\n    }.\n  }\n}';
    const { target } = targetAt(text, 7, 6);
    assert.deepStrictEqual(rangeOf(target.range), [2, 4, 7, 5]);
    assert.strictEqual(target.isStatement, true);
});
