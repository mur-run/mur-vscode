import * as vscode from 'vscode';
import { exec } from 'child_process';
import { promisify } from 'util';
import { CommanderTreeProvider, WorkflowStatusBar, runWorkflow, runWorkflowShadow } from './commander';

const execAsync = promisify(exec);

let outputChannel: vscode.OutputChannel;
let statusBarItem: vscode.StatusBarItem;
let workflowStatusBar: WorkflowStatusBar;

export function activate(context: vscode.ExtensionContext) {
    outputChannel = vscode.window.createOutputChannel('MUR Patterns');
    
    // Status bar item
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBarItem.command = 'mur.showStats';
    statusBarItem.text = '$(lightbulb) MUR';
    statusBarItem.tooltip = 'MUR Patterns - Click for stats';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);

    // Commander tree view
    const commanderProvider = new CommanderTreeProvider();
    context.subscriptions.push(
        vscode.window.registerTreeDataProvider('murCommander', commanderProvider)
    );

    // Commander status bar
    workflowStatusBar = new WorkflowStatusBar();
    context.subscriptions.push(workflowStatusBar);

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('mur.injectPatterns', injectPatterns),
        vscode.commands.registerCommand('mur.searchPatterns', searchPatterns),
        vscode.commands.registerCommand('mur.showStats', showStats),
        vscode.commands.registerCommand('mur.learnFromFile', learnFromFile),
        vscode.commands.registerCommand('mur.feedback', giveFeedback),
        vscode.commands.registerCommand('mur.runWorkflow', (item) => runWorkflow(outputChannel, workflowStatusBar, item)),
        vscode.commands.registerCommand('mur.runWorkflowShadow', (item) => runWorkflowShadow(outputChannel, workflowStatusBar, item)),
        vscode.commands.registerCommand('mur.listWorkflows', () => commanderProvider.refresh())
    );

    // Auto-inject on file open (if enabled)
    const config = vscode.workspace.getConfiguration('mur');
    if (config.get('autoInject')) {
        vscode.workspace.onDidOpenTextDocument(async (doc) => {
            if (doc.languageId !== 'plaintext') {
                await injectPatternsForDocument(doc);
            }
        });
    }

    outputChannel.appendLine('MUR Patterns extension activated');
}

async function getMurPath(): Promise<string> {
    const config = vscode.workspace.getConfiguration('mur');
    return config.get('murPath') || 'mur';
}

async function runMurCommand(args: string): Promise<string> {
    const murPath = await getMurPath();
    try {
        const { stdout, stderr } = await execAsync(`${murPath} ${args}`, {
            timeout: 30000
        });
        if (stderr) {
            outputChannel.appendLine(`[mur stderr] ${stderr}`);
        }
        return stdout.trim();
    } catch (error: any) {
        outputChannel.appendLine(`[mur error] ${error.message}`);
        throw error;
    }
}

async function injectPatterns() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showInformationMessage('No active editor');
        return;
    }

    await injectPatternsForDocument(editor.document);
}

async function injectPatternsForDocument(doc: vscode.TextDocument) {
    try {
        const config = vscode.workspace.getConfiguration('mur');
        const maxPatterns = config.get('maxPatterns') || 5;
        
        const ext = doc.fileName.split('.').pop() || '';
        const result = await runMurCommand(`inject --format md --limit ${maxPatterns} --context "*.${ext}"`);
        
        if (result && result.length > 10) {
            // Show in output channel
            outputChannel.clear();
            outputChannel.appendLine('=== Relevant Patterns ===\n');
            outputChannel.appendLine(result);
            outputChannel.show(true);
            
            // Update status bar
            const patternCount = (result.match(/^##/gm) || []).length;
            statusBarItem.text = `$(lightbulb) MUR (${patternCount})`;
            
            vscode.window.showInformationMessage(`Loaded ${patternCount} relevant patterns`);
        } else {
            vscode.window.showInformationMessage('No relevant patterns found');
        }
    } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to inject patterns: ${error.message}`);
    }
}

async function searchPatterns() {
    const query = await vscode.window.showInputBox({
        prompt: 'Search patterns',
        placeHolder: 'e.g., Swift testing, Docker optimization...'
    });

    if (!query) {
        return;
    }

    try {
        const result = await runMurCommand(`search --format md "${query}"`);
        
        if (result && result.length > 10) {
            outputChannel.clear();
            outputChannel.appendLine(`=== Search Results: "${query}" ===\n`);
            outputChannel.appendLine(result);
            outputChannel.show(true);
        } else {
            vscode.window.showInformationMessage('No patterns found');
        }
    } catch (error: any) {
        vscode.window.showErrorMessage(`Search failed: ${error.message}`);
    }
}

async function showStats() {
    try {
        const result = await runMurCommand('stats');
        
        outputChannel.clear();
        outputChannel.appendLine(result);
        outputChannel.show(true);
    } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to get stats: ${error.message}`);
    }
}

async function learnFromFile() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
        vscode.window.showInformationMessage('No active editor');
        return;
    }

    const selection = editor.selection;
    const text = selection.isEmpty 
        ? editor.document.getText()
        : editor.document.getText(selection);

    if (text.length < 50) {
        vscode.window.showWarningMessage('Selection too short for pattern extraction');
        return;
    }

    try {
        // Create a temp file with the content
        const fs = require('fs');
        const os = require('os');
        const path = require('path');
        
        const tmpFile = path.join(os.tmpdir(), `mur-learn-${Date.now()}.txt`);
        fs.writeFileSync(tmpFile, text);

        const result = await runMurCommand(`learn --from-file "${tmpFile}"`);
        
        // Clean up
        fs.unlinkSync(tmpFile);

        outputChannel.clear();
        outputChannel.appendLine('=== Learning Results ===\n');
        outputChannel.appendLine(result);
        outputChannel.show(true);

        vscode.window.showInformationMessage('Pattern extraction complete');
    } catch (error: any) {
        vscode.window.showErrorMessage(`Learning failed: ${error.message}`);
    }
}

async function giveFeedback() {
    // Get recent patterns
    let patterns: string[] = [];
    try {
        const result = await runMurCommand('stats --json 2>/dev/null || echo "[]"');
        const stats = JSON.parse(result);
        patterns = stats.slice(0, 10).map((s: any) => s.pattern_name);
    } catch {
        patterns = ['No recent patterns'];
    }

    if (patterns.length === 0) {
        vscode.window.showInformationMessage('No patterns to rate');
        return;
    }

    const pattern = await vscode.window.showQuickPick(patterns, {
        placeHolder: 'Select a pattern to rate'
    });

    if (!pattern) {
        return;
    }

    const rating = await vscode.window.showQuickPick(
        [
            { label: '👍 Helpful', value: 'helpful' },
            { label: '👎 Not helpful', value: 'not_helpful' },
            { label: '⏭️ Skip', value: 'skip' }
        ],
        { placeHolder: 'Was this pattern helpful?' }
    );

    if (!rating) {
        return;
    }

    try {
        await runMurCommand(`feedback "${pattern}" ${rating.value}`);
        vscode.window.showInformationMessage(`Feedback recorded for ${pattern}`);
    } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to record feedback: ${error.message}`);
    }
}

export function deactivate() {
    if (outputChannel) {
        outputChannel.dispose();
    }
    if (statusBarItem) {
        statusBarItem.dispose();
    }
    if (workflowStatusBar) {
        workflowStatusBar.dispose();
    }
}
