'use strict';
const test = require('node:test');
const assert = require('node:assert');
require('./vscode-mock');
const { invertIf, negate } = require('../src/commands/invertIf');

test('negate simplifies the condition', () => {
    const cases = [
        ['content.version() != SUPPORTED_VERSION', 'content.version() == SUPPORTED_VERSION'],
        ['a < b', 'a >= b'],
        ['!ok', 'ok'],
        ['!(a && b)', 'a && b'],
        ['a && b', '!a || !b'],
        ['a || b && c', '!a && (!b || !c)'],
        ['a == null || b > 2', 'a != null && b <= 2'],
        ['x instanceof Foo', '!(x instanceof Foo)'],
        ['list.isEmpty()', '!list.isEmpty()'],
        ['s.equals("a<b")', '!s.equals("a<b")'],
        ['(a)', '!a'],
        ['i = next()', '!(i = next())'],
    ];
    for (const [condition, expected] of cases) assert.strictEqual(negate(condition), expected, condition);
});

test('an if without else gets an empty first branch', () => {
    const text = 'if (a != b) {\n        x();\n    }';
    assert.strictEqual(invertIf(text, '    '), 'if (a == b) {\n    } else {\n        x();\n    }');
});

test('the branches are swapped', () => {
    const text = 'if (a > 1) {\n        x();\n    } else {\n        y();\n    }';
    assert.strictEqual(invertIf(text, '    '), 'if (a <= 1) {\n        y();\n    } else {\n        x();\n    }');
});

test('an else-if chain is nested in the first branch', () => {
    const text = 'if (a) {\n        x();\n    } else if (b) {\n        y();\n    }';
    assert.strictEqual(
        invertIf(text, '    '),
        'if (!a) {\n        if (b) {\n            y();\n        }\n    } else {\n        x();\n    }',
    );
});

test('an if without braces is not offered', () => {
    assert.strictEqual(invertIf('if (a) x();', '    '), undefined);
});
