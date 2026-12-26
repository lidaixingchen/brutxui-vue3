import { describe, expect, it } from 'vitest';
import { isCaretPackageSpec } from '../src/lib/package-spec.js';
import { runProcess } from '../src/lib/run-process.js';

describe('包管理器的兼容版本范围', () => {
    it.each(['validation@^4.15.1', '@example/validation-tools@^0.8.0'])('识别 %s', spec => {
        expect(isCaretPackageSpec(spec)).toBe(true);
    });

    it.each(['^4.15.1', 'validation@^', 'validation@^4.15.1 other', 'validation@^4.15.1^'])('按完整参数匹配 %s', spec => {
        expect(isCaretPackageSpec(spec)).toBe(false);
    });

    it('普通进程保留原有参数约束', async () => {
        await expect(runProcess(process.execPath, ['validation@^4.15.1'])).rejects.toThrow('invalid shell metacharacters');
    });
});
