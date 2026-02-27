import * as vscode from 'vscode';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import * as fs from 'fs';

const execAsync = promisify(exec);

interface WorkflowFile {
    name: string;
    filePath: string;
}

// --- TreeView Provider ---

export class CommanderTreeProvider implements vscode.TreeDataProvider<WorkflowTreeItem> {
    private _onDidChangeTreeData = new vscode.EventEmitter<WorkflowTreeItem | undefined>();
    readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

    refresh(): void {
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(element: WorkflowTreeItem): vscode.TreeItem {
        return element;
    }

    async getChildren(): Promise<WorkflowTreeItem[]> {
        const workflows = await this.listWorkflows();
        if (workflows.length === 0) {
            return [new WorkflowTreeItem('No workflows found', '', vscode.TreeItemCollapsibleState.None, true)];
        }
        return workflows.map(w => new WorkflowTreeItem(
            w.name,
            w.filePath,
            vscode.TreeItemCollapsibleState.None
        ));
    }

    private async listWorkflows(): Promise<WorkflowFile[]> {
        const homeDir = process.env.HOME || process.env.USERPROFILE || '';
        const workflowsDir = path.join(homeDir, '.mur', 'workflows');

        try {
            const entries = await fs.promises.readdir(workflowsDir, { withFileTypes: true });
            return entries
                .filter(e => e.isFile() && (e.name.endsWith('.yml') || e.name.endsWith('.yaml')))
                .map(e => ({
                    name: e.name.replace(/\.ya?ml$/, ''),
                    filePath: path.join(workflowsDir, e.name)
                }));
        } catch {
            return [];
        }
    }
}

class WorkflowTreeItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly filePath: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        placeholder = false
    ) {
        super(label, collapsibleState);

        if (placeholder) {
            this.description = 'Add workflows to ~/.mur/workflows/';
            this.iconPath = new vscode.ThemeIcon('info');
        } else {
            this.iconPath = new vscode.ThemeIcon('play');
            this.tooltip = filePath;
            this.contextValue = 'workflow';
            this.command = {
                command: 'mur.runWorkflow',
                title: 'Run Workflow',
                arguments: [this]
            };
        }
    }
}

// --- Run Workflow Command ---

async function getMurcPath(): Promise<string> {
    const config = vscode.workspace.getConfiguration('mur');
    return config.get<string>('commander.path') || 'murc';
}

export async function runWorkflow(
    outputChannel: vscode.OutputChannel,
    statusBar: WorkflowStatusBar,
    item?: WorkflowTreeItem
): Promise<void> {
    const workflowName = item?.label || await pickWorkflow();
    if (!workflowName) {
        return;
    }

    const murcPath = await getMurcPath();
    statusBar.increment();
    outputChannel.appendLine(`[commander] Running workflow: ${workflowName}`);
    outputChannel.show(true);

    try {
        const { stdout, stderr } = await execAsync(`${murcPath} run "${workflowName}"`, {
            timeout: 120000
        });
        if (stderr) {
            outputChannel.appendLine(`[commander stderr] ${stderr}`);
        }
        outputChannel.appendLine(stdout);
        vscode.window.showInformationMessage(`Workflow "${workflowName}" completed`);
    } catch (error: any) {
        outputChannel.appendLine(`[commander error] ${error.message}`);
        vscode.window.showErrorMessage(`Workflow "${workflowName}" failed: ${error.message}`);
    } finally {
        statusBar.decrement();
    }
}

export async function runWorkflowShadow(
    outputChannel: vscode.OutputChannel,
    statusBar: WorkflowStatusBar,
    item?: WorkflowTreeItem
): Promise<void> {
    const workflowName = item?.label || await pickWorkflow();
    if (!workflowName) {
        return;
    }

    const murcPath = await getMurcPath();
    statusBar.increment();
    outputChannel.appendLine(`[commander/shadow] Preview workflow: ${workflowName}`);
    outputChannel.show(true);

    try {
        const { stdout, stderr } = await execAsync(`${murcPath} run --shadow "${workflowName}"`, {
            timeout: 120000
        });
        if (stderr) {
            outputChannel.appendLine(`[commander/shadow stderr] ${stderr}`);
        }
        outputChannel.appendLine('=== Shadow Mode Preview ===');
        outputChannel.appendLine(stdout);
        outputChannel.appendLine('=== No changes applied ===');
        vscode.window.showInformationMessage(`Shadow preview for "${workflowName}" complete — no changes applied`);
    } catch (error: any) {
        outputChannel.appendLine(`[commander/shadow error] ${error.message}`);
        vscode.window.showErrorMessage(`Shadow preview failed: ${error.message}`);
    } finally {
        statusBar.decrement();
    }
}

async function pickWorkflow(): Promise<string | undefined> {
    const homeDir = process.env.HOME || process.env.USERPROFILE || '';
    const workflowsDir = path.join(homeDir, '.mur', 'workflows');

    let names: string[] = [];
    try {
        const entries = await fs.promises.readdir(workflowsDir);
        names = entries
            .filter(e => e.endsWith('.yml') || e.endsWith('.yaml'))
            .map(e => e.replace(/\.ya?ml$/, ''));
    } catch {
        // directory doesn't exist
    }

    if (names.length === 0) {
        vscode.window.showInformationMessage('No workflows found in ~/.mur/workflows/');
        return undefined;
    }

    return vscode.window.showQuickPick(names, { placeHolder: 'Select a workflow to run' });
}

// --- Status Bar ---

export class WorkflowStatusBar {
    private item: vscode.StatusBarItem;
    private running = 0;

    constructor() {
        this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
        this.item.command = 'mur.listWorkflows';
        this.update();
    }

    increment(): void {
        this.running++;
        this.update();
    }

    decrement(): void {
        this.running = Math.max(0, this.running - 1);
        this.update();
    }

    private update(): void {
        if (this.running > 0) {
            this.item.text = `$(sync~spin) MUR Workflows (${this.running})`;
            this.item.tooltip = `${this.running} workflow(s) running`;
            this.item.show();
        } else {
            this.item.text = '$(terminal) MUR Workflows';
            this.item.tooltip = 'MUR Commander — click to list workflows';
            this.item.show();
        }
    }

    dispose(): void {
        this.item.dispose();
    }
}
