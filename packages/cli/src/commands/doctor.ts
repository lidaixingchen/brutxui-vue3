import chalk from 'chalk';
import type { DoctorOptions, FailOnLevel, ReporterType } from '../lib/types.js';
import {
    CliError,
    diagnose,
    generateProjectSbom,
    isOfflineRequested,
    logger,
    mergeDryRun,
    previewRepair,
    printDryRunAction,
    repair,
    withOfflineScope,
} from '../lib/index.js';
import type { DiagnosticCategory, DiagnosticReport, RepairPreviewReport, RepairReport } from '../lib/diagnostics/types.js';
import {
    PrettyReporter,
    GithubReporter,
    JsonReporter,
    SarifReporter,
    JunitReporter,
    type DiagnosticReporter,
} from '../lib/diagnostics/reporters/index.js';

const VALID_REPORTERS: readonly ReporterType[] = ['pretty', 'github', 'json', 'sarif', 'junit'];
const VALID_FAIL_ON: readonly FailOnLevel[] = ['error', 'warn', 'drift'];
const stderrRepairOutput: Pick<typeof logger, 'log' | 'info' | 'success' | 'warn'> = {
    log: message => console.error(message),
    info: message => console.error(chalk.gray(message)),
    success: message => console.error(chalk.green(message)),
    warn: message => console.error(chalk.yellow(message)),
};

export function resolveDoctorReporter(options: DoctorOptions): ReporterType {
    if (options.reporter) {
        if (!VALID_REPORTERS.includes(options.reporter)) {
            throw new CliError(`Invalid --reporter "${options.reporter}". Valid options: ${VALID_REPORTERS.join(', ')}`, {
                adviceToStderr: true,
            });
        }
        return options.reporter;
    }
    if (options.json) {
        return 'json';
    }
    if (options.ci || process.env.GITHUB_ACTIONS === 'true') {
        return 'github';
    }
    return 'pretty';
}

function validateFailOn(failOn: FailOnLevel | undefined): void {
    if (failOn !== undefined && !VALID_FAIL_ON.includes(failOn)) {
        throw new CliError(`Invalid --fail-on "${failOn}". Valid options: ${VALID_FAIL_ON.join(', ')}`);
    }
}

export function determineExitCode(report: DiagnosticReport, failOn: FailOnLevel = 'error'): number {
    validateFailOn(failOn);
    if (failOn === 'warn') {
        return report.hasErrors || report.hasWarnings ? 1 : 0;
    }
    if (failOn === 'drift') {
        const hasDrift = report.checks.some(
            c => c.category === 'integrity' && c.status !== 'pass'
        );
        return report.hasErrors || hasDrift ? 1 : 0;
    }
    return report.hasErrors ? 1 : 0;
}

function createReporterInstance(reporterType: ReporterType): DiagnosticReporter {
    switch (reporterType) {
        case 'github':
            return new GithubReporter();
        case 'json':
            return new JsonReporter();
        case 'sarif':
            return new SarifReporter();
        case 'junit':
            return new JunitReporter();
        case 'pretty':
        default:
            return new PrettyReporter();
    }
}

function renderRepairSummary(repairReport: RepairReport, output: typeof stderrRepairOutput): void {
    for (const item of repairReport.applied) {
        output.success(`Applied fix: ${item.checkName}`);
    }
    for (const item of repairReport.failed) {
        output.warn(`Could not apply fix: ${item.checkName}. ${item.message ?? ''}`);
    }
    for (const item of repairReport.skipped) {
        output.info(`Skipped fix: ${item.checkName}. ${item.message ?? ''}`);
    }

    if (repairReport.configUpdated) {
        output.success('Updated components.json.');
    }
    output.log(`Applied ${repairReport.applied.length}/${repairReport.totalAttempted} fixes.`);
}

function renderDryRunPreview(preview: RepairPreviewReport, output: typeof stderrRepairOutput): void {
    output.log(chalk.bold('\n--- Dry-Run Repair Plan Preview ---'));
    if (preview.plans.length === 0) {
        output.info('No repair plans generated.');
        return;
    }

    output.log(`Generated ${preview.plans.length} repair plan(s):`);
    for (const plan of preview.plans) {
        output.log(`  ${chalk.cyan('•')} [${plan.ruleId}] ${plan.description}`);
        for (const action of plan.actions) {
            if (action.type === 'write-file') {
                output.log(`    ${chalk.green('+')} Write: ${action.filePath}`);
            } else if (action.type === 'ensure-dir') {
                output.log(`    ${chalk.blue('~')} Ensure dir: ${action.dirPath}`);
            } else if (action.type === 'remove-path') {
                output.log(`    ${chalk.red('-')} Remove: ${action.targetPath}`);
            } else if (action.type === 'patch-config') {
                output.log(`    ${chalk.yellow('⚙')} Patch config: ${JSON.stringify(action.patch)}`);
            }
        }
    }

    if (preview.fileDiffs.length > 0) {
        output.log(chalk.bold('\n--- File Diffs ---'));
        for (const fileDiff of preview.fileDiffs) {
            output.log(`\n${chalk.bold.underline(fileDiff.filePath)} (${fileDiff.changeType}):`);
            if (fileDiff.unifiedDiff) {
                const lines = fileDiff.unifiedDiff.split('\n');
                for (const line of lines) {
                    if (line.startsWith('+') && !line.startsWith('+++')) {
                        output.log(chalk.green(line));
                    } else if (line.startsWith('-') && !line.startsWith('---')) {
                        output.log(chalk.red(line));
                    } else if (line.startsWith('@@')) {
                        output.log(chalk.cyan(line));
                    } else {
                        output.log(line);
                    }
                }
            }
        }
    }

    if (preview.skipped.length > 0) {
        output.log(chalk.bold('\n--- Skipped ---'));
        for (const item of preview.skipped) {
            output.info(`Skipped [${item.ruleId}]: ${item.reason}`);
        }
    }

    if (preview.failed.length > 0) {
        output.log(chalk.bold('\n--- Failed ---'));
        for (const item of preview.failed) {
            output.warn(`Failed [${item.ruleId}]: ${item.reason}`);
        }
    }
    output.log('');
}

export async function doctor(options: DoctorOptions): Promise<void> {
    const cwd = options.cwd ?? process.cwd();
    const dryRun = mergeDryRun(options.dryRun);

    if (options.silent) {
        logger.setSilent(true);
    }

    // 1. SBOM 模式分流
    if (options.sbom) {
        const result = await generateProjectSbom({ cwd, outputPath: options.sbomOutput, dryRun });
        if (dryRun) {
            printDryRunAction('write SBOM', result.targetPath);
        } else {
            logger.success(`Generated SBOM: ${result.targetPath} (${result.componentCount} components)`);
        }
        logger.info(`Format: CycloneDX ${result.specVersion}`);
        return;
    }

    const offline = isOfflineRequested(options.offline);
    await withOfflineScope(offline, () => doctorInner(options, cwd, dryRun, offline));
}

async function doctorInner(options: DoctorOptions, cwd: string, dryRun: boolean, offline: boolean): Promise<void> {
    const reporterType = resolveDoctorReporter(options);
    const machineReport = reporterType === 'json' || reporterType === 'sarif' || reporterType === 'junit';
    const repairOutput = machineReport ? stderrRepairOutput : logger;

    // 诊断和修复依赖项也会记录日志，机器报告独占 stdout。
    if (machineReport) {
        logger.setSilent(true);
    }

    try {
        validateFailOn(options.failOn);
        const categories = options.category ? [options.category as DiagnosticCategory] : undefined;
        const ruleIds = options.rule ? [options.rule] : undefined;

        let report = await diagnose({
            cwd,
            offline,
            categories,
            ruleIds,
        });

        // 2. 自愈修复流程与 CI 安全防御
        if (options.fix || options.fixOnly) {
            if (dryRun) {
                const previewReport = await previewRepair({
                    cwd,
                    fixOnly: options.fixOnly,
                    offline,
                    categories,
                    ruleIds,
                });
                if (!options.silent) {
                    renderDryRunPreview(previewReport, repairOutput);
                }
            } else {
                const isInteractive = !options.yes && !options.silent && !!process.stdin.isTTY;
                const autoApply = options.yes || options.silent;

                if (!isInteractive && !autoApply) {
                    repairOutput.warn('Non-interactive mode: pass --yes to apply fixes without confirmation.');
                } else {
                    const repairReport = await repair({
                        cwd,
                        fixOnly: options.fixOnly,
                        offline,
                        categories,
                        ruleIds,
                    });
                    if (!options.silent) {
                        renderRepairSummary(repairReport, repairOutput);
                    }
                    report = repairReport.freshReport;
                }
            }
        }

        // 3. 多态 Reporter 渲染分发
        const reporter = createReporterInstance(reporterType);
        let document: string | undefined;

        await reporter.render(report, {
            cwd,
            failOn: options.failOn,
            silent: options.silent,
            outputFile: dryRun ? undefined : options.outputFile,
            stepSummaryPath: dryRun ? false : undefined,
            write: machineReport ? message => { document = message; } : undefined,
        });

        if (document !== undefined) {
            // stdout 通过管道重定向时，等待报告写完再判定退出码。
            await new Promise<void>((resolve, reject) => {
                process.stdout.write(document + '\n', error => {
                    if (error) reject(error);
                    else resolve();
                });
            });
        }

        // 4. 细粒度退出码判定
        const exitCode = determineExitCode(report, options.failOn);
        if (exitCode !== 0) {
            throw new CliError('Doctor check failed with issues', { exitCode, code: 'DOCTOR_FAILED' });
        }
    } catch (error) {
        if (!machineReport) throw error;

        const businessError = error instanceof CliError ? error : undefined;
        const message = businessError?.message
            ?? `An unexpected error occurred: ${error instanceof Error ? error.message : String(error)}`;
        const reportedError = new CliError(message, {
            code: businessError?.code,
            exitCode: businessError?.exitCode,
            cause: error,
            adviceToStderr: true,
        });
        if (error instanceof Error) reportedError.stack = error.stack;
        throw reportedError;
    } finally {
        if (machineReport && !options.silent) {
            logger.setSilent(false);
        }
    }
}
