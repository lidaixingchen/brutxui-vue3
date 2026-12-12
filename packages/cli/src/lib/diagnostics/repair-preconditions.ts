import type { DiagnosticContext, RepairAction, RepairPlan } from './types.js';
import type { PlannedComponentSource } from '../component-files.js';
import { CliError } from '../error.js';

type RecheckRepair = (
    current: DiagnosticContext,
    plannedSources: ReadonlyMap<string, PlannedComponentSource>,
) => Promise<readonly RepairAction[]>;

interface RepairPrecondition {
    readonly recheck: RecheckRepair;
    readonly usesPlannedSources: boolean;
}

const preconditions = new WeakMap<RepairPlan, RepairPrecondition>();

export function guardRepairPlan(plan: RepairPlan, recheck: RecheckRepair, options?: {
    usesPlannedSources: boolean;
}): RepairPlan {
    preconditions.set(plan, { recheck, usesPlannedSources: options?.usesPlannedSources ?? false });
    return plan;
}

export function getRepairPrecondition(plan: RepairPlan): RepairPrecondition | undefined {
    return preconditions.get(plan);
}

export function repairConflict(target: string): CliError {
    return new CliError(`The project state for ${target} changed during repair planning. Run doctor again.`, {
        code: 'ACTION_CONFLICT',
    });
}
