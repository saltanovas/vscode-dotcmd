'use strict';
const vscode = require('vscode');
const { SETTINGS_SECTION } = require('./constants');

/**
 * @typedef {object} Settings
 * @property {string[]} languages        language IDs where typing '.' offers commands
 * @property {boolean} highlightTarget
 * @property {boolean} showHeading
 */

/**
 * The current settings. Values that aren't set fall back to the defaults declared in package.json.
 * @returns {Settings}
 */
function readSettings() {
    const config = vscode.workspace.getConfiguration(SETTINGS_SECTION);
    return {
        languages: config.get('languages') ?? [],
        highlightTarget: config.get('highlightTarget') ?? true,
        showHeading: config.get('showHeading') ?? true,
    };
}

module.exports = { readSettings };
