<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, Sparkles } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import Button from '../button/Button.vue'
import Badge from '../badge/Badge.vue'
import Card from '../card/Card.vue'
import CardContent from '../card/CardContent.vue'
import CardWindowHeader from '../card-window-header/CardWindowHeader.vue'
import BrutalShape from '../brutal-shape/BrutalShape.vue'

interface BrutalistHeroProps {
    title?: string
    subtitle?: string
    primaryCtaText?: string
    secondaryCtaText?: string
    class?: string
    iconSize?: IconSize
}

const CLI_COMMAND = 'pnpm dlx brutx-vue'

const props = withDefaults(defineProps<BrutalistHeroProps>(), {
    title: undefined,
    subtitle: undefined,
    primaryCtaText: undefined,
    secondaryCtaText: undefined,
    class: undefined,
    iconSize: 'lg',
})

const { t } = useLocale()

// 空字符串视为未提供：与 subtitle 的 v-if 语义一致，title="" 不会渲染空白标题/空 CTA 按钮
const resolvedTitle = computed(() => props.title || t('brutalistHero.title'))
const resolvedSubtitle = computed(() => props.subtitle || t('brutalistHero.defaultSubtitle'))
const resolvedPrimaryCtaText = computed(() => props.primaryCtaText || t('brutalistHero.primaryCtaText'))
const resolvedSecondaryCtaText = computed(() => props.secondaryCtaText || t('brutalistHero.secondaryCtaText'))

const emit = defineEmits<{
    'primary-cta': []
    'secondary-cta': []
}>()

const rootClasses = computed(() => cn('grid w-full min-w-0 grid-cols-1', props.class))

const primaryCtaIconClasses = computed(() =>
    cn(iconSizeVariants({ size: props.iconSize }), 'ml-2 stroke-[3]')
)

const badgeIconClasses = cn(iconSizeVariants({ size: 'md' }), 'stroke-[3]')
</script>

<template>
    <div :class="rootClasses">
        <div class="@container/brutalist-hero [contain-intrinsic-inline-size:var(--container-5xl)] min-w-0">
            <div class="grid min-w-0 grid-cols-1 items-center gap-12 @3xl/brutalist-hero:grid-cols-2">
                <div class="min-w-0">
                    <Badge variant="accent" class="mb-6 gap-2 rotate-[-1deg] font-black">
                        <Sparkles :class="badgeIconClasses" aria-hidden="true" />
                        <span>{{ t('brutalistHero.neoBrutalismUI') }}</span>
                    </Badge>
                    <h1 class="wrap-anywhere text-4xl leading-tight font-black tracking-tight @3xl/brutalist-hero:text-5xl">
                        {{ resolvedTitle }}
                    </h1>
                    <p v-if="resolvedSubtitle" class="mt-4 wrap-anywhere text-lg font-medium text-brutal-muted-foreground">
                        {{ resolvedSubtitle }}
                    </p>
                    <div class="mt-8 flex flex-wrap gap-4">
                        <Button variant="primary" size="lg" flair="stacked" class="h-auto min-h-14 max-w-full whitespace-normal wrap-anywhere text-left" @click="emit('primary-cta')">
                            {{ resolvedPrimaryCtaText }}
                            <ArrowRight :class="primaryCtaIconClasses" aria-hidden="true" />
                        </Button>
                        <Button variant="outline" size="lg" class="h-auto min-h-14 max-w-full whitespace-normal wrap-anywhere text-left" @click="emit('secondary-cta')">
                            {{ resolvedSecondaryCtaText }}
                        </Button>
                    </div>
                </div>

                <div class="@container/hero-terminal relative mx-5 min-w-0">
                    <!-- 背景水印字符：低透明度等宽符号，纯装饰层 -->
                    <span
                        aria-hidden="true"
                        class="pointer-events-none absolute -top-10 right-0 select-none font-mono text-[min(120px,50cqi)] leading-none font-black text-brutal-fg opacity-5 @xs/hero-terminal:-top-14 @xs/hero-terminal:right-4"
                    >&lt;/&gt;</span>
                    <!-- 四角爆炸星图腾点缀（内收定位避免溢出污染相邻布局） -->
                    <BrutalShape
                        name="star-8"
                        :size="40"
                        class="absolute -left-3 -top-3 z-10 rotate-12"
                    />
                    <BrutalShape
                        name="star-12"
                        :size="26"
                        color="var(--brutal-secondary, #4ECDC4)"
                        class="absolute -bottom-2.5 -right-2 z-10 -rotate-6"
                    />
                    <div class="absolute inset-0 bg-brutal-primary border-3 border-brutal translate-x-3 translate-y-3" />
                    <Card texture="grid" variant="default" padding="none" class="relative bg-brutal-bg font-mono text-sm">
                        <CardWindowHeader title="terminal_shell // brutxui" />
                        <CardContent class="p-5">
                            <slot name="terminal">
                                <div class="space-y-1">
                                    <p class="text-brutal-muted-foreground">
                                        $ {{ CLI_COMMAND }} init
                                    </p>
                                    <p class="w-fit max-w-full break-words rounded-brutal bg-brutal-success px-2 py-1 font-bold text-brutal-success-foreground">
                                        ✓ Project initialized
                                    </p>
                                    <p class="text-brutal-muted-foreground">
                                        $ {{ CLI_COMMAND }} add button
                                    </p>
                                    <p class="w-fit max-w-full break-words rounded-brutal bg-brutal-success px-2 py-1 font-bold text-brutal-success-foreground">
                                        ✓ Button component added
                                    </p>
                                    <p class="text-brutal-muted-foreground">
                                        $ {{ CLI_COMMAND }} add card dialog
                                    </p>
                                    <p class="w-fit max-w-full break-words rounded-brutal bg-brutal-success px-2 py-1 font-bold text-brutal-success-foreground">
                                        ✓ 2 components added
                                    </p>
                                    <p class="text-brutal-fg font-bold motion-safe:animate-pulse">
                                        █
                                    </p>
                                </div>
                            </slot>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    </div>
</template>
