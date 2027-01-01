'use strict';
// dotcmd — IntelliJ-style command completion for VS Code.
// Typing '.' right after some code adds that code's code actions and a few editor commands to the
// completion list ('..' puts them first), and the same commands to VS Code's ⌘. menu. Choosing one
// from the list removes the dot(s) and runs it.
const vscode = require('vscode');
const { COMMANDS, OUTPUT_CHANNEL_NAME, SETTINGS_SECTION } = require('./constants');
const { readSettings } = require('./settings');
const { FocusTracker } = require('./focus');
const { CommandCompletionProvider } = require('./completion');
const { registerNavigation } = require('./navigation');
const { registerCodeActionMenu } = require('./codeActionMenu');
const { registerActionsBeforeDot } = require('./actionsBeforeDot');

/** @param {vscode.ExtensionContext} context */
function activate(context) {
    // Output → dotcmd, with the log level set to Trace, shows what the focus tracking sees.
    const log = vscode.window.createOutputChannel(OUTPUT_CHANNEL_NAME, { log: true });
    const focus = new FocusTracker(log);
    const provider = new CommandCompletionProvider(focus, log);

    context.subscriptions.push(
        log,
        focus,
        registerForConfiguredLanguages(provider),
        ...registerNavigation(focus),
        registerActionsBeforeDot(),
        vscode.commands.registerCommand(COMMANDS.run, (command) => runCommand(command, focus)),
        // the heading row does nothing when accepted
        vscode.commands.registerCommand(COMMANDS.heading, () => undefined),
        vscode.commands.registerCommand(COMMANDS.acceptAndDot, acceptAndTypeDot),
        vscode.commands.registerCommand(COMMANDS.quickFix, () => contextActionsFromList(focus)),
        vscode.commands.registerCommand(COMMANDS.escape, async () => {
            focus.clear('escape');
            await vscode.commands.executeCommand('hideSuggestWidget');
        }),
        vscode.window.onDidChangeTextEditorSelection((event) => {
            if (event.textEditor === focus.editor && !focus.isOwnCursorChange(event)) focus.clear('cursor moved');
        }),
        vscode.window.onDidChangeActiveTextEditor(() => focus.clear('editor changed')),
    );
}

/**
 * Registers the completion provider and the ⌘. menu entries for the languages in the settings,
 * again whenever they change.
 */
function registerForConfiguredLanguages(provider) {
    const register = () => {
        const { languages } = readSettings();
        const completion = vscode.languages.registerCompletionItemProvider(
            languages.map((language) => ({ language })),
            provider,
            '.',
        );
        const menu = registerCodeActionMenu(languages);
        return {
            dispose: () => {
                completion.dispose();
                menu.dispose();
            },
        };
    };
    let registration = register();
    const listener = vscode.workspace.onDidChangeConfiguration((event) => {
        if (!event.affectsConfiguration(`${SETTINGS_SECTION}.languages`)) return;
        registration.dispose();
        registration = register();
    });
    return {
        dispose: () => {
            listener.dispose();
            registration.dispose();
        },
    };
}

/** @param {import('./commands/dotCommand').DotCommand} command */
async function runCommand(command, focus) {
    focus.clear('command chosen');
    const editor = vscode.window.activeTextEditor;
    if (editor?.document.uri.toString() !== command.ctx.uri.toString()) return;
    await command.run(editor);
}

/**
 * ⌘. while dotcmd's list is open: remove the dot(s) and the letters typed after them (a search in the
 * list), then open VS Code's ⌘. menu there. Its actions then apply to the code without the dot: an
 * import would otherwise leave it, and some fixes only exist without it. ⌘Z brings the text back.
 * (Esc can't: VS Code's own Esc for the menu takes precedence over extensions' keys.)
 */
async function contextActionsFromList(focus) {
    const editor = focus.editor;
    const ctx = focus.commands[0]?.ctx;
    focus.clear('⌘.');
    await vscode.commands.executeCommand('hideSuggestWidget');
    if (editor && ctx && editor.document === ctx.doc) {
        await editor.edit((builder) =>
            builder.delete(new vscode.Range(ctx.dot, ctx.dot.translate(0, ctx.typedLength))),
        );
        editor.selection = new vscode.Selection(ctx.dot, ctx.dot);
    }
    await vscode.commands.executeCommand('editor.action.quickFix');
}

/** IntelliJ's ⌃. : accept the selected suggestion and type a dot after it. */
async function acceptAndTypeDot() {
    await vscode.commands.executeCommand('acceptSelectedSuggestion');
    await vscode.commands.executeCommand('type', { text: '.' });
}

module.exports = { activate, contextActionsFromList };
