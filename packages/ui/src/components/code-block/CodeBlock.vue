<script setup lang="ts">
import { computed, onBeforeUpdate, ref, watch, useId, useTemplateRef, type VNode } from 'vue'
import CopyToClipboard from '../copy-to-clipboard/CopyToClipboard.vue'
import Button from '../button/Button.vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { useHorizontalOverflow } from '@/lib/horizontal-overflow'
import { revealKeyboardFocus } from '@/lib/focus-visibility'
import { useLocale } from '@/composables/useLocale'
import { CODE_BLOCK_LINE_HEIGHT_REM, codeBlockRootVariants, codeBlockHeaderVariants, codeBlockHeaderMetadataVariants, codeBlockFilenameVariants, codeBlockLanguageVariants, codeBlockBodyVariants, codeBlockLineNumbersVariants, codeBlockCopyButtonVariants } from './code-block-variants'
import { Prism, resolveLanguage, loadLanguage, isLanguageLoaded, getGrammar } from './prism-languages'

const slots = defineSlots<{ default?: (scope: { code: string }) => VNode[] }>()
// 插槽表原地更新，单独记录插槽是否存在以切换内置高亮。
const hasDefaultSlot = ref(Boolean(slots.default))
onBeforeUpdate(() => {
    hasDefaultSlot.value = Boolean(slots.default)
})
interface CodeBlockProps {
    code: string
    language?: string
    filename?: string
    showLineNumbers?: boolean
    maxLines?: number
    class?: string
}

const props = withDefaults(defineProps<CodeBlockProps>(), {
    language: undefined,
    filename: undefined,
    showLineNumbers: false,
    maxLines: undefined,
    class: undefined,
})

const { t } = useLocale()
const viewportId = useId()
const sourceLabelId = useId()

// 语言与文件名的默认值属技术哨兵而非界面文案，不放入语言包（翻译者改写会破坏高亮回退逻辑）
const resolvedLanguage = computed(() => props.language ?? 'plaintext')
const resolvedFilename = computed(() => props.filename ?? '')

const rootClasses = computed(() =>
    cn(codeBlockRootVariants(), props.class)
)

const headerClasses = computed(() => codeBlockHeaderVariants())
const headerMetadataClasses = computed(() => codeBlockHeaderMetadataVariants())
const filenameClasses = computed(() => codeBlockFilenameVariants())
const languageClasses = computed(() => codeBlockLanguageVariants())
const actionClasses = computed(() => codeBlockCopyButtonVariants())
const bodyClasses = computed(() => cn(
    codeBlockBodyVariants(),
    FOCUS_RING_CLASSES,
    'text-start focus-visible:ring-inset forced-colors:focus-visible:-outline-offset-2',
))
const lineNumbersClasses = computed(() => cn(codeBlockLineNumbersVariants(), 'shrink-0'))

const viewport = useTemplateRef('viewport')
const hasOverflow = useHorizontalOverflow(viewport)

// DOM 将各类行尾显示为换行。复制始终读取原始 code，预览和行号按同一份显示文本计算。
const source = computed(() => props.code.replace(/\r\n?/g, '\n'))
const lines = computed(() => {
    const rows = source.value.split('\n')
    if (rows.at(-1) === '') rows.pop()
    return rows
})

const expanded = ref(false)
const showToggleButton = computed(() =>
    props.maxLines !== undefined && Number.isInteger(props.maxLines)
    && props.maxLines > 0 && lines.value.length > props.maxLines
)
watch([resolvedFilename, showToggleButton], ([filename], [previous]) => {
    expanded.value = false
    if (filename !== previous && viewport.value) viewport.value.scrollLeft = 0
})

const needsClipping = computed(() => showToggleButton.value && !expanded.value)
const visibleLines = computed(() => needsClipping.value ? lines.value.slice(0, props.maxLines) : lines.value)
const visibleCode = computed(() => {
    if (!needsClipping.value) return source.value
    // pre 末尾的换行不另起空行，保留预览末行自身的换行才能显示空白行。
    const rows = visibleLines.value
    return rows.join('\n') + (rows.at(-1) === '' ? '\n' : '')
})

const codeLineHeight = computed(() => `${CODE_BLOCK_LINE_HEIGHT_REM}rem`)

const bodyStyle = computed<Record<string, string>>(() => ({
    '--brutal-code-line-height': codeLineHeight.value,
}))

const lineHeightStyle = computed<Record<string, string>>(() => ({
    lineHeight: codeLineHeight.value,
}))

const clipStyle = computed<Record<string, string>>(() => {
    const style = { ...lineHeightStyle.value }
    if (!needsClipping.value || props.maxLines === undefined) return style
    return {
        ...style,
        maxHeight: `${props.maxLines * CODE_BLOCK_LINE_HEIGHT_REM}rem`,
        overflow: 'hidden',
    }
})

const toggleExpand = () => {
    expanded.value = !expanded.value
}

const highlightedHtml = ref('')

const resolvedPrismLang = computed(() => resolveLanguage(resolvedLanguage.value))

let highlightVersion = 0

watch(
    [visibleCode, resolvedPrismLang, hasDefaultSlot],
    async ([code, lang, custom]) => {
        const version = ++highlightVersion
        if (custom) return

        try {
            if (lang === 'plaintext') {
                highlightedHtml.value = escapeHtml(code)
                return
            }

            if (!isLanguageLoaded(lang)) {
                highlightedHtml.value = escapeHtml(code)
                const loaded = await loadLanguage(lang)
                if (version !== highlightVersion) return
                if (loaded === 'plaintext') {
                    highlightedHtml.value = escapeHtml(code)
                    return
                }
            }

            const grammar = getGrammar(lang)
            if (grammar) {
                highlightedHtml.value = Prism.highlight(code, grammar, lang)
            } else {
                highlightedHtml.value = escapeHtml(code)
            }
        } catch (e) {
            if (version !== highlightVersion) return
            console.error('[CodeBlock] syntax highlighting failed', e)
            highlightedHtml.value = escapeHtml(code)
        }
    },
    { immediate: true }
)

function escapeHtml(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}
</script>

<template>
    <div :class="rootClasses">
        <div class="@container/code-block min-w-0 [contain-intrinsic-inline-size:var(--container-lg)]">
            <div :class="headerClasses">
                <div :class="headerMetadataClasses">
                    <span :id="resolvedFilename ? undefined : sourceLabelId" :class="languageClasses">
                        {{ resolvedLanguage }}
                    </span>
                    <span v-if="resolvedFilename" :id="sourceLabelId" dir="auto" :class="filenameClasses">
                        {{ resolvedFilename }}
                    </span>
                </div>
                <div class="ms-auto flex min-w-0 max-w-full flex-wrap justify-end gap-2">
                    <CopyToClipboard
                        :text="code"
                        :aria-describedby="sourceLabelId"
                        :class="actionClasses"
                    >
                        <template #default="{ copied, failed }">
                            <!-- 三种文案占同一网格单元，反馈切换时保持按钮宽度和标题栏高度。 -->
                            <span class="grid min-w-0 place-items-center">
                                <span class="col-start-1 row-start-1" :class="{ invisible: copied || failed }">{{ t('codeBlock.copy') }}</span>
                                <span class="col-start-1 row-start-1" :class="{ invisible: !copied }">{{ t('codeBlock.copied') }}</span>
                                <span class="col-start-1 row-start-1" :class="{ invisible: !failed }">{{ t('copyToClipboard.copyFailed') }}</span>
                            </span>
                        </template>
                    </CopyToClipboard>
                    <Button
                        v-if="showToggleButton"
                        variant="secondary"
                        size="sm"
                        :class="actionClasses"
                        :aria-describedby="sourceLabelId"
                        :aria-controls="viewportId"
                        :aria-expanded="expanded"
                        @click="toggleExpand"
                    >
                        <span class="grid min-w-0 place-items-center">
                            <span class="col-start-1 row-start-1" :class="{ invisible: expanded }">{{ t('codeBlock.expand') }}</span>
                            <span class="col-start-1 row-start-1" :class="{ invisible: !expanded }">{{ t('codeBlock.collapse') }}</span>
                        </span>
                    </Button>
                </div>
            </div>

            <div
                :id="viewportId"
                ref="viewport"
                dir="ltr"
                :class="bodyClasses"
                :style="bodyStyle"
                :role="hasOverflow ? 'group' : undefined"
                :aria-label="hasOverflow ? resolvedFilename || resolvedLanguage : undefined"
                :tabindex="hasOverflow ? 0 : undefined"
                @focus="revealKeyboardFocus"
            >
                <div
                    v-if="showLineNumbers"
                    aria-hidden="true"
                    :class="lineNumbersClasses"
                    :style="clipStyle"
                >
                    <span v-for="(_, i) in visibleLines" :key="i">{{ i + 1 }}</span>
                </div>

                <!-- Prism 会为缺少 tabindex 的 pre 添加键盘停靠点，横向滚动由外层视口接收。 -->
                <pre v-if="slots.default" tabindex="-1" class="flex-1 min-w-max m-0" :style="clipStyle"><code class="block whitespace-pre font-bold" :style="lineHeightStyle"><slot :code="visibleCode" /></code></pre>
                <!-- 安全假设依赖已修复 XSS 漏洞的 Prism >= 1.27（lockfile 锁定 1.30.0，CVE-2021-32786/23647 均已修复），升级或替换库前需复核 -->
                <!-- eslint-disable-next-line vue/no-v-html -- prismjs highlight() 已对用户输入进行 HTML 转义 -->
                <pre v-else tabindex="-1" class="flex-1 min-w-max m-0" :style="clipStyle"><code class="block whitespace-pre font-bold" :class="`language-${resolvedPrismLang}`" :style="lineHeightStyle" v-html="highlightedHtml" /></pre>
            </div>
        </div>
    </div>
</template>
