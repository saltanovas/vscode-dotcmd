'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { recorded } = require('./vscode-mock');
const { activate } = require('../src/extension');
const manifest = require('../package.json');

test('every command bound in package.json is registered on activation', () => {
    activate({ subscriptions: [] });
    for (const { command } of manifest.contributes.keybindings) {
        assert.ok(recorded.commands[command], command);
    }
    assert.ok(recorded.provider, 'completion provider registered');
});
