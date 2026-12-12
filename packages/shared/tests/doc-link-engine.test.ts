import { describe, it, expect, beforeEach } from 'vitest';
import { DocLinkEngine } from '../../../scripts/docs/lib/doc-link-engine.mjs';
import { MemoryFileSystemAdapter } from '../../../scripts/docs/lib/doc-link-fs.mjs';

describe('DocLinkEngine (文档链接检查与自愈引擎)', () => {
    let vfs: MemoryFileSystemAdapter;
    const ROOT = '/workspace';

    beforeEach(() => {
        vfs = new MemoryFileSystemAdapter();
    });

    it('默认扫描技能分册、贡献说明和包级中英文入口', async () => {
        const files = [
            'CONTRIBUTING.md', 'docs/index.md', 'packages/ui/README-en.md', 'packages/ui/README.md',
            'skills/README.md', 'skills/brutxui/SKILL.md', 'skills/brutxui/references/components/form.md',
        ];
        for (const file of [...files, 'packages/ui/docs/api/README.md', 'packages/ui/CHANGELOG.md']) {
            await vfs.writeFile(`${ROOT}/${file}`, '# 标题');
        }
        const engine = new DocLinkEngine(vfs, { rootDir: ROOT });
        expect(await engine.getTargetFiles()).toEqual(files.map(file => `${ROOT}/${file}`));
    });

    it('技能安装后可独立访问参考文件与标题，自动修复保留生成的索引', async () => {
        await vfs.writeFile(`${ROOT}/README.md`, '[参考](#缺少标题)');
        await vfs.writeFile(`${ROOT}/docs/locale.md`, '# 语言');
        const index = `${ROOT}/skills/brutxui/references/components.md`;
        const content = '[跳转](./wrong/guide.md) [外部](../../../README.md) [示例](./example.vue)';
        await vfs.writeFile(index, content);
        await vfs.writeFile(`${ROOT}/skills/brutxui/references/guide.md`, '[缺少标题](#用法) [语言](./locale.md)');
        await vfs.writeFile(`${ROOT}/skills/brutxui/SKILL.md`, '[跳转](./references/guide.md#缺少标题)');

        const engine = new DocLinkEngine(vfs, { rootDir: ROOT });
        const report = await engine.scan();
        expect(report.dead).toHaveLength(6);
        expect(report.anchorWarn).toHaveLength(1);
        expect(report.dead.find(item => item.target === './locale.md')?.heuristicFix).toBeNull();
        await engine.fix();
        expect(await vfs.readFile(index)).toBe(content);
    });

    it('技能内检查引用定义和以 L 开头的标题，保留代码围栏与引用标题', async () => {
        const file = `${ROOT}/skills/brutxui/SKILL.md`;
        const content = [
            '# Language',
            '[本页](#Language) [标题](#Locale) [源码](./locale.md#L1-L2)',
            '[语言][locale] [配置][config]',
            '[locale]: ./locale.md#Locale "语言"',
            '  [config]: <./old/configuration.md> "设置"',
            '```md', '[示例]: ./missing.md', '```',
        ].join('\n');
        await vfs.writeFile(file, content);
        await vfs.writeFile(`${ROOT}/skills/brutxui/locale.md`, '# 语言');
        await vfs.writeFile(`${ROOT}/skills/brutxui/references/configuration.md`, '# 配置');
        const engine = new DocLinkEngine(vfs, { rootDir: ROOT });
        const report = await engine.scan();
        expect(report.dead.map(issue => issue.line)).toEqual([2, 4, 5]);
        expect((await engine.fix()).changedLinks).toBe(1);
        expect(await vfs.readFile(file)).toBe(content.replace('./old/', 'references/'));
    });

    describe('CommonMark 分词与代码围栏保护', () => {
        it('正确跳过 4 级反引号嵌套 3 级反引号的代码块，不提取伪链接', async () => {
            const content = [
                '# 测试围栏',
                '````carousel',
                '```ts',
                '[fake-link](fake-target.md)',
                '```',
                '````',
                '[real-link](./guides/REAL.md)',
            ].join('\n');

            await vfs.writeFile(`${ROOT}/docs/guides/REAL.md`, '# Real');
            await vfs.writeFile(`${ROOT}/docs/test.md`, content);

            const engine = new DocLinkEngine(vfs, { rootDir: ROOT, targetFiles: ['docs/test.md'] });
            const report = await engine.scan();

            expect(report.dead.length).toBe(0);
            expect(report.scannedCount).toBe(1);
        });

        it('行内多反引号代码块中的链接展示示例在 fix 时不被改写', async () => {
            const content = [
                '# 行内代码示例',
                '请勿修改此示例：`` `[demo](old-path.md)` ``',
                '有效链接：[有效目标](./target.md)',
            ].join('\n');

            await vfs.writeFile(`${ROOT}/docs/target.md`, '# Target');
            await vfs.writeFile(`${ROOT}/docs/test.md`, content);

            const engine = new DocLinkEngine(vfs, { rootDir: ROOT, targetFiles: ['docs/test.md'] });
            const fixResult = await engine.fix();

            expect(fixResult.changedLinks).toBe(0);
            const after = await vfs.readFile(`${ROOT}/docs/test.md`);
            expect(after).toBe(content);
        });
    });

    describe('跨平台大小写一致性核验与自愈', () => {
        it('通过工作区符号链接核验大小写并在逻辑路径下生成修正链接', async () => {
            const alias = '/workspace-link';
            await vfs.writeFile(`${ROOT}/docs/Heading.md`, '# Heading');
            await vfs.writeFile(`${ROOT}/docs/readme.md`, [
                '[正确](Heading.md)',
                '[大小写错误](heading.md)',
            ].join('\n'));
            await vfs.symlink(ROOT, alias);
            const engine = new DocLinkEngine(vfs, { rootDir: alias, targetFiles: ['docs/readme.md'] });

            const report = await engine.scan();

            expect(report.dead).toEqual([]);
            expect(report.caseErrors).toEqual([
                { rel: 'docs/readme.md', line: 2, target: 'heading.md', realTarget: 'Heading.md' },
            ]);
            expect((await engine.fix(true)).changedLinks).toBe(1);
        });

        it('能够精准识别大小写假阳性并自愈为真实大小写', async () => {
            // 在内存文件系统中写入正确的大写文件
            await vfs.writeFile(`${ROOT}/docs/guides/VISUAL_SYSTEM.md`, '# Visual System');
            // 在另一篇文档中误写为小写文件名
            await vfs.writeFile(`${ROOT}/docs/plans/ui/demo.md`, '[视觉规范](../../guides/visual_system.md)');

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/plans/ui/demo.md', 'docs/guides/VISUAL_SYSTEM.md'],
            });

            const report = await engine.scan();
            expect(report.caseErrors.length).toBe(1);
            expect(report.caseErrors[0].target).toBe('../../guides/visual_system.md');
            expect(report.caseErrors[0].realTarget).toBe('../../guides/VISUAL_SYSTEM.md');

            // 执行自愈
            const fixResult = await engine.fix();
            expect(fixResult.changedFiles).toBe(1);

            // 复测验证：大小写错误清零
            const afterReport = await engine.scan();
            expect(afterReport.caseErrors.length).toBe(0);
            expect(afterReport.dead.length).toBe(0);

            const fixedContent = await vfs.readFile(`${ROOT}/docs/plans/ui/demo.md`);
            expect(fixedContent).toContain('[视觉规范](../../guides/VISUAL_SYSTEM.md)');
        });
    });

    describe('纯动态 Basename 倒排索引自愈', () => {
        it('文档归档移动后，零配置自动纠偏重算相对路径', async () => {
            // 原活跃方案已移入 2026 年度归档目录
            await vfs.writeFile(
                `${ROOT}/docs/archive/2026/cli/Tailwind解耦方案.md`,
                '# Tailwind 归档方案'
            );
            // 引用方仍指向旧位置 docs/plans/Tailwind解耦方案.md
            await vfs.writeFile(
                `${ROOT}/docs/guides/DOC_GOVERNANCE.md`,
                '[关联方案](../plans/Tailwind解耦方案.md)'
            );

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: [
                    'docs/archive/2026/cli/Tailwind解耦方案.md',
                    'docs/guides/DOC_GOVERNANCE.md',
                ],
            });

            // 扫描阶段：死链被标记并给出启发式建议
            const report = await engine.scan();
            expect(report.dead.length).toBe(1);
            expect(report.dead[0].heuristicFix).toBe('../archive/2026/cli/Tailwind解耦方案.md');

            // 执行修复
            const fixResult = await engine.fix();
            expect(fixResult.changedFiles).toBe(1);

            // 修复后再次扫描：0 死链
            const afterReport = await engine.scan();
            expect(afterReport.dead.length).toBe(0);

            const fixedDoc = await vfs.readFile(`${ROOT}/docs/guides/DOC_GOVERNANCE.md`);
            expect(fixedDoc).toBe('[关联方案](../archive/2026/cli/Tailwind解耦方案.md)');
        });

        it('命中保留字黑名单（如 README.md）时安全阻断，不进行盲目猜测', async () => {
            await vfs.writeFile(`${ROOT}/packages/cli/README.md`, '# CLI Readme');
            await vfs.writeFile(`${ROOT}/packages/ui/README.md`, '# UI Readme');
            await vfs.writeFile(
                `${ROOT}/docs/guides/index.md`,
                '[说明](./README.md)' // 此处不存在 README.md
            );

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/guides/index.md'],
            });

            const report = await engine.scan();
            expect(report.dead.length).toBe(1);
            // 黑名单保护：不猜测
            expect(report.dead[0].heuristicFix).toBeNull();

            // fix 亦不发生改写
            const fixResult = await engine.fix();
            expect(fixResult.changedFiles).toBe(0);
        });
    });

    describe('锚点解析与 VitePress 自定义 id 兼容', () => {
        it('保留多反引号行内代码之后的标题锚点', async () => {
            await vfs.writeFile(`${ROOT}/docs/target.md`, '```示例```\n\n## 可链接标题');
            await vfs.writeFile(`${ROOT}/docs/test.md`, '[真实标题](target.md#可链接标题)');
            const engine = new DocLinkEngine(vfs, { rootDir: ROOT, targetFiles: ['docs/test.md'] });

            const report = await engine.scan();

            expect(report.dead).toEqual([]);
            expect(report.anchorWarn).toEqual([]);
        });

        it.each([
            ['````ts', '```', '~~~~', '```` extra', '`````  '],
            ['~~~~语言~~~~', '~~~', '````', '~~~~ extra', '~~~~~  '],
        ])('从 %s 开始的围栏按标记类型、长度和尾随内容闭合', async (
            opener, shorterMarker, otherMarker, markerWithText, closer
        ) => {
            await vfs.writeFile(`${ROOT}/docs/target.md`, [
                opener,
                shorterMarker,
                otherMarker,
                markerWithText,
                '## 示例标题',
                '[示例链接](example.md)',
                closer,
                '## 可链接标题',
            ].join('\n'));
            await vfs.writeFile(`${ROOT}/docs/test.md`, [
                '[示例标题](target.md#示例标题)',
                '[真实标题](target.md#可链接标题)',
            ].join('\n'));
            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/test.md', 'docs/target.md'],
            });

            const report = await engine.scan();

            expect(report.dead).toEqual([]);
            expect(report.anchorWarn).toEqual([
                { rel: 'docs/test.md', line: 1, target: 'docs/target.md', anchor: '示例标题' },
            ]);
        });

        it('能够正确识别 VitePress 自定义锚点与清洗内联 HTML', async () => {
            const targetContent = [
                '# 组件总览',
                '## 按钮 <code>Button</code> {#custom-btn}',
                '## 正常标题',
            ].join('\n');

            await vfs.writeFile(`${ROOT}/docs/guides/components.md`, targetContent);
            await vfs.writeFile(
                `${ROOT}/docs/plans/demo.md`,
                '[自定义锚点](../guides/components.md#custom-btn)\n[正常锚点](../guides/components.md#正常标题)'
            );

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/guides/components.md', 'docs/plans/demo.md'],
            });

            const report = await engine.scan();
            expect(report.dead.length).toBe(0);
            expect(report.anchorWarn.length).toBe(0);
        });
    });

    describe('高危边界与防御性自愈增强', () => {
        it('链接文本与目标完全同名时，精准替换 URL 且绝不损坏展示文本', async () => {
            // 测试针对 indexOf 前向误匹配的防御：展示文本也是 target.md
            const content = '参考链接：[target.md](target.md)';
            await vfs.writeFile(`${ROOT}/docs/guides/target.md`, '# New Target Location');
            await vfs.writeFile(`${ROOT}/docs/plans/ui/doc.md`, content);

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/guides/target.md', 'docs/plans/ui/doc.md'],
            });

            const fixResult = await engine.fix();
            expect(fixResult.changedFiles).toBe(1);

            const after = await vfs.readFile(`${ROOT}/docs/plans/ui/doc.md`);
            // 文本 "[target.md]" 必须完好无损，圆括号内的 URL 被替换为相对路径
            expect(after).toBe('参考链接：[target.md](../../guides/target.md)');
        });

        it('能够正确解析并识别 URL 百分号编码路径', async () => {
            await vfs.writeFile(`${ROOT}/docs/guides/设计规范.md`, '# 设计规范');
            await vfs.writeFile(
                `${ROOT}/docs/plans/doc.md`,
                '[设计规范](../guides/%E8%AE%BE%E8%AE%A1%E8%A7%84%E8%8C%83.md)'
            );

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/guides/设计规范.md', 'docs/plans/doc.md'],
            });

            const report = await engine.scan();
            // 能够正常识别并存在，不产生 404 死链
            expect(report.dead.length).toBe(0);
        });

        it('多重同名方案在不同领域（cli vs ui）下按领域精准消歧自愈', async () => {
            // cli 领域有一个 config.md，ui 领域也有一个同名 config.md
            await vfs.writeFile(`${ROOT}/docs/plans/cli/config.md`, '# CLI Config');
            await vfs.writeFile(`${ROOT}/docs/plans/ui/config.md`, '# UI Config');

            // 位于 ui 领域的一篇方案，引用了失效的相对路径 config.md
            await vfs.writeFile(`${ROOT}/docs/plans/ui/feature.md`, '[配置方案](../config.md)');

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: [
                    'docs/plans/cli/config.md',
                    'docs/plans/ui/config.md',
                    'docs/plans/ui/feature.md',
                ],
            });

            const report = await engine.scan();
            expect(report.dead.length).toBe(1);
            // 应该精准自愈到同在 ui 领域的 config.md，而不是跨领域漂移到 cli
            expect(report.dead[0].heuristicFix).toBe('config.md');

            await engine.fix();
            const after = await vfs.readFile(`${ROOT}/docs/plans/ui/feature.md`);
            expect(after).toBe('[配置方案](config.md)');
        });

        it('跨生命周期安全防线：Tier 1 常青文档禁止自动自愈连入 Tier 2 历史归档', async () => {
            // 历史归档区（Tier 2）存在一个已被废弃的普通文档
            await vfs.writeFile(`${ROOT}/docs/archive/2026/core/legacy.md`, '# 历史废弃普通文档');
            // 常青规范文档（Tier 1）误写了一个普通死链
            await vfs.writeFile(`${ROOT}/docs/guides/VISUAL_SYSTEM.md`, '[过时引用](../components/legacy.md)');

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/archive/2026/core/legacy.md', 'docs/guides/VISUAL_SYSTEM.md'],
            });

            const report = await engine.scan();
            expect(report.dead.length).toBe(1);
            // 常青文档非方案类死链被拦截，禁止自愈连入历史归档区
            expect(report.dead[0].heuristicFix).toBeNull();

            // fix 执行时不盲目改写
            const fixResult = await engine.fix();
            expect(fixResult.changedFiles).toBe(0);
        });

        it('自愈时完整保留末尾 #anchor 锚点与尖括号包裹', async () => {
            await vfs.writeFile(`${ROOT}/docs/guides/detail.md`, '# 标题\n## 细节 {#detail-anchor}');
            await vfs.writeFile(
                `${ROOT}/docs/plans/doc.md`,
                '链接：[详情](<./old/detail.md#detail-anchor>)'
            );

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/guides/detail.md', 'docs/plans/doc.md'],
            });

            const report = await engine.scan();
            expect(report.dead.length).toBe(1);

            await engine.fix();
            const after = await vfs.readFile(`${ROOT}/docs/plans/doc.md`);
            // 尖括号与 #detail-anchor 完整保留
            expect(after).toBe('链接：[详情](<../guides/detail.md#detail-anchor>)');
        });
    });

    describe('改写幂等性保障', () => {
        it('连续运行多次 fix，第二轮改写文件数严格为 0', async () => {
            await vfs.writeFile(`${ROOT}/docs/archive/2026/ui/Button方案.md`, '# Button Doc');
            await vfs.writeFile(`${ROOT}/docs/plans/menu.md`, '[Button](../plans/ui/Button方案.md)');

            const engine = new DocLinkEngine(vfs, {
                rootDir: ROOT,
                targetFiles: ['docs/archive/2026/ui/Button方案.md', 'docs/plans/menu.md'],
            });

            const firstFix = await engine.fix();
            expect(firstFix.changedFiles).toBe(1);

            const secondFix = await engine.fix();
            expect(secondFix.changedFiles).toBe(0);
            expect(secondFix.changedLinks).toBe(0);
        });
    });
});
