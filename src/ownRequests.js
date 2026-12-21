'use strict';
// dotcmd asks VS Code for code actions itself (for the '.' list, and to see what the ⌘. menu
// already has). VS Code then asks every provider, dotcmd's own ⌘. provider included, which must
// stay out of those answers.

let depth = 0;

/** Runs `request` as one of dotcmd's own code-action requests. */
async function asOwnRequest(request) {
    depth++;
    try {
        return await request();
    } finally {
        depth--;
    }
}

function isOwnRequest() {
    return depth > 0;
}

module.exports = { asOwnRequest, isOwnRequest };
