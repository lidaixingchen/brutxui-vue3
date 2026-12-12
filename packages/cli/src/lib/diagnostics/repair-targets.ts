import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { CONFIG_FILE_NAME } from '../config.js';
import { CliError } from '../error.js';
import { isSameWriteTarget, resolveWriteTarget, type WriteTarget } from '../fs/write-target.js';
import { lstatIfPresent } from '../fs/file-entry.js';
import { assertSafePath } from '../security.js';
import type { DiagnosticContext, RepairAction, RepairPlan } from './types.js';

export function repairPath(action: RepairAction): string {
    switch (action.type) {
        case 'write-file': return action.filePath;
        case 'remove-path': return action.targetPath;
        case 'ensure-dir': return action.dirPath;
        case 'patch-config': return CONFIG_FILE_NAME;
    }
}

export interface ObservedRepairTarget {
    readonly destination: WriteTarget;
    readonly exists: boolean;
}

const plannedTargets = new WeakMap<RepairAction, ObservedRepairTarget>();

export async function observeRepairTarget(file: string, fs: DiagnosticContext['fs']): Promise<ObservedRepairTarget> {
    const destination = await resolveWriteTarget(file, fs);
    return { destination, exists: Boolean(await lstatIfPresent(fs, file)) };
}

export async function readRepairTarget(file: string, fs: DiagnosticContext['fs']) {
    const target = await observeRepairTarget(file, fs);
    const resolved = target.destination.path;
    const content = await fs.pathExists(resolved) ? await fs.readFile(resolved, 'utf-8') : undefined;
    return { target, content };
}

export function rememberRepairTarget<Action extends RepairAction>(action: Action, target: ObservedRepairTarget): Action {
    plannedTargets.set(action, target);
    return action;
}

export function plannedRepairTarget(action: RepairAction): ObservedRepairTarget | undefined {
    return plannedTargets.get(action);
}

export function repairTargetKey(target: ObservedRepairTarget): string {
    return target.destination.inode ?? target.destination.key;
}

export function assertRepairTargetUnchanged(
    action: RepairAction,
    before: ObservedRepairTarget,
    current: ObservedRepairTarget,
): void {
    if (isSameWriteTarget(before.destination, current.destination)) return;
    if (action.type === 'write-file' && (action.createOnly || action.expectedContent === null)
        && !before.exists && current.exists) return;
    conflict(`The physical target for "${repairPath(action)}" changed during repair planning. Run doctor again.`);
}

function conflict(message: string): never {
    throw new CliError(message, { code: 'ACTION_CONFLICT' });
}

function checkSameTarget(previous: RepairAction, action: RepairAction, target: string): void {
    if (previous.type === 'write-file' && action.type === 'write-file') {
        if (previous.content !== action.content || Boolean(previous.createOnly) !== Boolean(action.createOnly)
            || previous.expectedContent !== action.expectedContent
            || !isDeepStrictEqual(previous.installedRepair, action.installedRepair)) {
            conflict(`Conflicting write actions detected for path "${target}".`);
        }
        return;
    }
    if (previous.type === action.type) return;
    if (previous.type === 'patch-config' || action.type === 'patch-config') {
        conflict(`Conflicting file and configuration actions for "${target}".`);
    }
    if (previous.type === 'ensure-dir' || action.type === 'ensure-dir') {
        conflict(`Conflicting directory actions for "${target}".`);
    }
    conflict(`Conflicting actions detected: path "${target}" is targeted by both write-file and remove-path.`);
}

/** 文件身份用于识别硬链接，目录层次仍按各自的真实路径检查。 */
export async function indexRepairTargets(
    { cwd, fs }: DiagnosticContext,
    plans: readonly RepairPlan[],
): Promise<ReadonlyMap<RepairAction, ObservedRepairTarget>> {
    const paths = new Map<string, RepairAction>();
    const files = new Map<string, RepairAction>();
    const targets = new Map<RepairAction, ObservedRepairTarget>();
    for (const { actions } of plans) {
        for (const action of actions) {
            const absolute = path.resolve(cwd, repairPath(action));
            await assertSafePath(absolute, cwd, fs);
            const target = await observeRepairTarget(absolute, fs);
            const { key, inode } = target.destination;
            const previous = paths.get(key) ?? (inode && files.get(inode));
            if (previous) checkSameTarget(previous, action, absolute);
            paths.set(key, action);
            if (inode) files.set(inode, action);
            targets.set(action, target);
        }
    }
    for (const [target, action] of paths) {
        for (let dir = path.dirname(target); dir !== path.dirname(dir); dir = path.dirname(dir)) {
            const ancestor = paths.get(dir);
            if (!ancestor || ancestor.type === 'ensure-dir') continue;
            if (ancestor.type === 'remove-path' && action.type === 'remove-path') continue;
            conflict(`Conflicting repair targets "${repairPath(ancestor)}" and "${repairPath(action)}".`);
        }
    }
    return targets;
}
