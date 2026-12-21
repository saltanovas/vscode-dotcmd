'use strict';
// Makes `require('vscode')` return the mock (loaded with `node --require ./test/setup.js`).
const Module = require('module');
const { vscode } = require('./vscode-mock');

const originalLoad = Module._load;
Module._load = function load(request, ...rest) {
    return request === 'vscode' ? vscode : originalLoad.call(this, request, ...rest);
};
