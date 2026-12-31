const { execFile } = require("node:child_process");
const { readdir, stat } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");
const vscode = require("vscode");

const exec = promisify(execFile);
const helper = path.join(__dirname, "setup-t3-workspace.sh");

async function foldersIn(parent) {
    const entries = await readdir(parent, { withFileTypes: true });
    return entries.filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .sort((left, right) => left.localeCompare(right));
}

async function browseForFolder(workspaces) {
    const picked = await vscode.window.showOpenDialog({
        defaultUri: workspaces[0]?.uri,
        canSelectFiles: false,
        canSelectFolders: true,
        openLabel: "Open folder",
    });
    return picked?.[0]?.fsPath;
}

async function pickProjects() {
    const workspaces = vscode.workspace.workspaceFolders ?? [];
    let folder = workspaces[0]?.uri.fsPath ?? await browseForFolder(workspaces);
    if (!folder) return undefined;

    const override = process.env.JATTS_DIR;
    const shortcuts = override
        ? [path.resolve(override.replace(/^~(?=\/|$)/, os.homedir()))]
        : [...workspaces.map(({ uri }) => path.join(uri.fsPath, "jatts")), path.join(os.homedir(), "jatts")];
    const locations = workspaces.map(({ name, uri }) => ({ label: name, folder: uri.fsPath }));
    for (const candidate of new Set(shortcuts)) {
        const info = await stat(candidate).catch(error => {
            if (!["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(error.code)) throw error;
        });
        if (info?.isDirectory()) locations.push({ label: "JATT shortcut", folder: candidate });
    }

    const picker = vscode.window.createQuickPick();
    const add = { label: "$(add) Add this folder", action: "add", alwaysShow: true };
    const multiple = { label: "$(checklist) Select subfolders?", action: "multiple", alwaysShow: true };
    const browse = { label: "$(folder-opened) Browse elsewhere?", action: "browse", alwaysShow: true };
    let children = [];
    let busy = false;
    let switching = false;

    async function open(next) {
        const names = await foldersIn(next);
        folder = next;
        children = names.map(name => ({ label: name, folder: path.join(folder, name), description: "Open folder" }));
        const parent = path.dirname(folder);
        picker.title = `Add T3 Projects ? ${folder}`;
        picker.placeholder = "Open a subfolder or choose an action";
        picker.value = "";
        picker.items = [add, ...(children.length ? [multiple] : []),
            ...(parent !== folder ? [{ label: "$(arrow-up) Up one level", folder: parent, alwaysShow: true }] : []),
            ...(children.length ? [{ label: "Subfolders", kind: vscode.QuickPickItemKind.Separator }, ...children] : []),
            { label: "Locations", kind: vscode.QuickPickItemKind.Separator }, browse];
        picker.activeItems = children.length ? [children[0]] : [add];
    }

    try {
        await open(folder);
        return await new Promise((resolve, reject) => {
            picker.onDidHide(() => { if (!switching) resolve(undefined); });
            picker.onDidAccept(async () => {
                const [item] = picker.selectedItems;
                if (!item || busy) return;
                busy = true;
                picker.busy = true;
                try {
                    if (item.action === "add") {
                        resolve([folder]);
                    } else if (item.action === "multiple" || item.action === "browse") {
                        switching = true;
                        picker.hide();
                        if (item.action === "multiple") {
                            const checked = await vscode.window.showQuickPick(children, {
                                canPickMany: true, title: `Select subfolders ? ${folder}`,
                                placeHolder: "Check the folders to add, then press Enter",
                            });
                            resolve(checked?.map(child => child.folder));
                        } else if (locations.length) {
                            const other = await vscode.window.showQuickPick([
                                ...locations.map(location => ({ ...location, description: location.folder })),
                                { label: "Choose a different directory?" },
                            ], { title: "Browse elsewhere" });
                            const next = other && (other.folder ?? await browseForFolder(workspaces));
                            if (next) {
                                await open(next);
                                picker.show();
                            } else resolve(undefined);
                        } else {
                            const next = await browseForFolder(workspaces);
                            if (next) {
                                await open(next);
                                picker.show();
                            } else resolve(undefined);
                        }
                    } else {
                        await open(item.folder);
                    }
                } catch (error) {
                    reject(error);
                } finally {
                    switching = false;
                    busy = false;
                    picker.busy = false;
                }
            });
            picker.show();
        });
    } finally {
        picker.dispose();
    }
}

async function showPairingToken() {
    let pairing;
    try {
        const { stdout } = await exec("/bin/bash", [helper, "pair"]);
        pairing = JSON.parse(stdout);
        if (typeof pairing.credential !== "string" || !/^[!-~]+$/.test(pairing.credential) ||
            typeof pairing.expiresAt !== "string" || !Number.isFinite(Date.parse(pairing.expiresAt))) {
            throw new Error("Invalid pairing response");
        }
    } catch {
        await vscode.window.showErrorMessage("T3 could not create a pairing token.");
        return;
    }

    const { credential, expiresAt } = pairing;
    let clipboardStatus = "Copied to clipboard.";
    try {
        await vscode.env.clipboard.writeText(credential);
    } catch {
        clipboardStatus = "Clipboard copy failed. You can select the token in the next field.";
    }
    await vscode.window.showInputBox({
        title: "One-time T3 pairing token",
        prompt: `Expires ${expiresAt}. ${clipboardStatus}`,
        value: credential,
        ignoreFocusOut: true,
    });
}

async function addProjects() {
    const projects = await pickProjects();
    if (!projects?.length) return;
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Adding T3 projects",
    }, async () => {
        await exec("/bin/bash", [helper, "add", ...projects]);
        void vscode.window.showInformationMessage(
            projects.length === 1 ? "T3 project is ready." : `${projects.length} T3 projects are ready.`,
        );
    });
}

async function applyTheme() {
    await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: "Applying Gainwell Nightly",
    }, () => exec("/bin/bash", [helper, "theme"]));
    void vscode.window.showInformationMessage("Gainwell Nightly is active.");
}

async function checkAscent(folder) {
    const args = ["-I", "-B", path.join(__dirname, "jatt_ascent.py")];
    if (folder) args.push(folder);
    const { stdout } = await exec("python3", args, { timeout: 30000 });
    return JSON.parse(stdout);
}

async function connectAscent() {
    const pick = "Pick Ascent folder";
    const enter = "Enter Room…";
    const cancelled = "Ascent connection unchanged.";
    if (vscode.env.remoteName || !vscode.workspace.isTrusted) {
        const message = "Open Work-JATT in a trusted local VS Code window on the dashboard host to connect Ascent.";
        void vscode.window.showWarningMessage(message);
        return message;
    }
    const result = await checkAscent();
    const restart = "If JATT is running, wait for jobs, tasks and pairing to finish, then use Restart JATT.";
    const status = result.status === "ready" ? `Ascent verified. ${restart}` :
        result.status === "missing" ? "Ascent is missing. Choose the restored game folder." :
            "Ascent files are missing or incompatible. Check the game version, models and Three.js dependencies.";
    const prompt = result.override ? `${status} JATT_ASCENT_ROOT overrides the saved folder.` : status;
    const choices = [pick];
    if (result.status !== "ready" && (await vscode.commands.getCommands(true)).includes("joshRoom.enter")) {
        choices.push(enter);
    }
    const choice = await vscode.window.showInformationMessage(prompt, ...choices);
    if (choice === enter) {
        const resume = "After entering the Room, return to Work-JATT and run Connect Ascent again. Choose Pick Ascent folder.";
        if (await vscode.window.showInformationMessage(resume, { modal: true }, enter) !== enter) return cancelled;
        try {
            const outcome = await vscode.commands.executeCommand("joshRoom.enter");
            return outcome === "cancelled" ? cancelled : resume;
        } catch {
            void vscode.window.showWarningMessage("Josh Room could not open the picker. Retry Connect Ascent or pick a local folder.");
            return cancelled;
        }
    }
    if (choice !== pick) return result.status === "ready" ? prompt : cancelled;
    const [uri] = await vscode.window.showOpenDialog({
        title: "Select the Ascent game root on this computer", openLabel: "Verify and connect",
        canSelectFolders: true, canSelectFiles: false, canSelectMany: false,
    }) ?? [];
    if (!uri) return cancelled;
    if (uri.scheme !== "file" || uri.authority) {
        void vscode.window.showWarningMessage("Choose a local folder on the dashboard host.");
        return cancelled;
    }
    const verified = await checkAscent(uri.fsPath);
    if (verified.status !== "ready") {
        void vscode.window.showWarningMessage("Folder not saved. Check the Ascent version, models and Three.js dependencies.");
        return cancelled;
    }
    const message = `Ascent verified and saved locally. ${verified.override ? "Unset JATT_ASCENT_ROOT to use it. " : ""}${restart}`;
    void vscode.window.showInformationMessage(message);
    return message;
}

function activate(context) {
    const commands = [
        ["workJatt.connectAscent", connectAscent],
        ["workJatt.addProjects", addProjects],
        ["workJatt.createPairingToken", showPairingToken],
        ["workJatt.applyTheme", applyTheme],
    ];
    for (const [command, run] of commands) {
        let running = false;
        context.subscriptions.push(vscode.commands.registerCommand(command, async () => {
            if (running) return;
            running = true;
            try {
                if (run === connectAscent) return await connectAscent();
                try {
                    await exec("/bin/bash", [helper, "status"]);
                } catch {
                    void vscode.window.showErrorMessage("Start the T3 user service first.");
                    return;
                }
                await run();
            } catch (error) {
                if (run === connectAscent) {
                    const message = "Ascent verification failed. Check Python 3 and local file permissions.";
                    void vscode.window.showErrorMessage(message);
                    return message;
                }
                void vscode.window.showErrorMessage(`T3: ${error.stderr?.trim() || error.message}`);
            } finally {
                running = false;
            }
        }));
    }
}

module.exports = { activate };
