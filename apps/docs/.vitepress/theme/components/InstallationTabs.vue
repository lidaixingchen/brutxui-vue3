<script setup lang="ts">
import { computed, ref } from 'vue'
import { useData } from 'vitepress'
import { Button, CodeBlock, Tabs, TabsContent, TabsList, TabsTrigger } from 'brutx-ui-vue'
import InstallationCode from './InstallationCode.vue'
import { useI18n } from '../lib/i18n'
import type { InstallationDependencies } from '../../installation-dependencies'

const { t } = useI18n()
const { theme } = useData<{ installationDependencies?: InstallationDependencies }>()

type PackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun'

interface Props {
    componentName: string
    dependencies?: string[]
    imports?: string[]
}

const props = withDefaults(defineProps<Props>(), {
    dependencies: undefined,
    imports: undefined,
})

const componentImports: Record<string, string[]> = {
    button: ['Button', 'buttonVariants'],
    card: ['Card', 'CardHeader', 'CardTitle', 'CardDescription', 'CardContent', 'CardFooter'],
    input: ['Input'],
    textarea: ['Textarea'],
    label: ['Label'],
    badge: ['Badge', 'badgeVariants'],
    dialog: ['DialogContent', 'DialogHeader', 'DialogFooter', 'DialogTitle', 'DialogDescription'],
    'alert-dialog': ['AlertDialogContent', 'AlertDialogHeader', 'AlertDialogFooter', 'AlertDialogTitle', 'AlertDialogDescription', 'AlertDialogAction', 'AlertDialogCancel'],
    popover: ['PopoverContent'],
    tooltip: ['TooltipContent'],
    'dropdown-menu': ['DropdownMenuContent', 'DropdownMenuItem', 'DropdownMenuCheckboxItem', 'DropdownMenuRadioItem', 'DropdownMenuLabel', 'DropdownMenuSeparator', 'DropdownMenuShortcut', 'DropdownMenuSubContent', 'DropdownMenuSubTrigger'],
    select: ['SelectTrigger', 'SelectContent', 'SelectLabel', 'SelectItem', 'SelectSeparator'],
    tabs: ['TabsList', 'TabsTrigger', 'TabsContent'],
    table: ['Table', 'TableHeader', 'TableBody', 'TableFooter', 'TableHead', 'TableRow', 'TableCell', 'TableCaption'],
    alert: ['Alert', 'AlertTitle', 'AlertDescription'],
    avatar: ['Avatar', 'AvatarImage', 'AvatarFallback'],
    separator: ['Separator'],
    switch: ['Switch'],
    checkbox: ['Checkbox'],
    pagination: ['Pagination', 'PaginationContent', 'PaginationEllipsis', 'PaginationItem', 'PaginationLink', 'PaginationNext', 'PaginationPrevious'],
    spinner: ['Spinner', 'BlockSpinner', 'DotsSpinner', 'BarsSpinner'],
    toast: ['Toast', 'ToastContainer', 'useToast'],
    skeleton: ['Skeleton', 'SkeletonText', 'SkeletonAvatar', 'SkeletonCard', 'SkeletonTable'],
    calendar: ['Calendar'],
    command: ['Command', 'CommandDialog', 'CommandInput', 'CommandList', 'CommandEmpty', 'CommandGroup', 'CommandItem', 'CommandShortcut', 'CommandSeparator'],
    combobox: ['Combobox'],
    'scroll-area': ['ScrollArea', 'ScrollBar'],
    form: ['Form', 'FormField', 'FormItem', 'FormLabel', 'FormControl', 'FormDescription', 'FormMessage'],
    sheet: ['SheetContent', 'SheetHeader', 'SheetFooter', 'SheetTitle', 'SheetDescription', 'sheetVariants'],
    slider: ['Slider'],
    toggle: ['Toggle'],
    'toggle-group': ['ToggleGroup', 'ToggleGroupItem', 'toggleGroupKey'],
    'radio-group': ['RadioGroup', 'RadioGroupItem'],
    progress: ['Progress'],
    'sketchy-chart': ['SketchyChart'],
    'brutalist-hero': ['BrutalistHero'],
    'pricing-section': ['PricingSection'],
    'auth-card': ['AuthCard'],
    'dashboard-shell': ['DashboardShell'],
}

const activePackageManager = ref<PackageManager>('pnpm')

const packageManagers: { key: PackageManager; label: string }[] = [
    { key: 'pnpm', label: 'pnpm' },
    { key: 'npm', label: 'npm' },
    { key: 'yarn', label: 'yarn' },
    { key: 'bun', label: 'bun' },
]

const resolvedDeps = computed(() =>
    props.dependencies ?? theme?.value.installationDependencies?.[props.componentName] ?? [],
)

const resolvedImports = computed(() => {
    if (props.imports) return props.imports
    return componentImports[props.componentName] ?? []
})

const cliCommand = computed(() => {
    const name = props.componentName
    switch (activePackageManager.value) {
        case 'pnpm':
            return `pnpm dlx brutx-vue@latest add ${name}`
        case 'npm':
            return `npx brutx-vue@latest add ${name}`
        case 'yarn':
            return `yarn dlx brutx-vue@latest add ${name}`
        case 'bun':
            return `bunx brutx-vue@latest add ${name}`
    }
})

const installCommand = computed(() => {
    const deps = resolvedDeps.value
    if (deps.length === 0) return ''
    const depsStr = deps.map(dependency => /^[-\w@:/.,=+]+$/u.test(dependency)
        ? dependency
        : "'" + dependency.replace(/'/gu, "'\\''") + "'",
    ).join(' ')
    switch (activePackageManager.value) {
        case 'pnpm':
            return `pnpm add ${depsStr}`
        case 'npm':
            return `npm install ${depsStr}`
        case 'yarn':
            return `yarn add ${depsStr}`
        case 'bun':
            return `bun add ${depsStr}`
    }
})

const importStatement = computed(() => {
    const names = resolvedImports.value
    if (names.length === 0) return ''
    const compName = props.componentName

    return names
        .map((name) => {
            if (name === 'useToast') {
                return "import { useToast } from '@/composables/useToast'"
            }
            if (name.endsWith('Variants') || name.endsWith('Key')) {
                const file = name.endsWith('Key') ? `${compName}-key` : `${compName}-variants`
                return `import { ${name} } from '@/components/ui/${compName}/${file}'`
            }
            return `import ${name} from '@/components/ui/${compName}/${name}.vue'`
        })
        .join('\n')
})

const githubUrl = computed(
    () =>
        `https://github.com/lidaixingchen/brutxui-vue3/tree/main/packages/ui/src/components/${props.componentName}`,
)
</script>

<template>
    <Tabs default-value="cli" class="vp-raw min-w-0 border-3 border-brutal bg-brutal-bg shadow-brutal">
        <TabsList class="flex w-full rounded-none border-0 border-b-3 shadow-none" :aria-label="t('installMethod')">
            <TabsTrigger value="cli" class="grow px-2 font-black uppercase">CLI</TabsTrigger>
            <TabsTrigger value="manual" class="grow px-2 font-black uppercase">{{ t('manual') }}</TabsTrigger>
        </TabsList>

        <div class="@container p-3 sm:p-4">
            <div class="grid grid-cols-2 gap-2 @xs:w-fit @xs:grid-cols-4" role="group" :aria-label="t('packageManager')">
                <Button
                    v-for="pm in packageManagers"
                    :key="pm.key"
                    size="sm"
                    :pressed="activePackageManager === pm.key"
                    :variant="activePackageManager === pm.key ? 'secondary' : 'default'"
                    class="min-w-0 px-2 text-xs uppercase tracking-wider shadow-brutal-sm"
                    @click="activePackageManager = pm.key"
                >
                    {{ pm.label }}
                </Button>
            </div>

            <TabsContent value="cli" class="mt-4">
                <InstallationCode :text="cliCommand" :copy-label="t('copyInstallCommand')" />
            </TabsContent>

            <TabsContent value="manual" class="mt-4 space-y-4 wrap-anywhere">
                <div v-if="resolvedDeps.length > 0">
                    <h4 class="text-sm font-bold mb-2">
                        1. {{ t('installDeps') }}
                    </h4>
                    <InstallationCode :text="installCommand" :copy-label="t('copyInstallCommand')" />
                </div>

                <div>
                    <h4 class="text-sm font-bold mb-2">
                        {{ resolvedDeps.length > 0 ? '2' : '1' }}. {{ t('copyFromGitHub') }}
                    </h4>
                    <a
                        :href="githubUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex max-w-full items-center gap-2 px-3 py-2 text-sm font-bold border-3 border-brutal bg-brutal-bg shadow-brutal hover:shadow-brutal-lg hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-y-[var(--brutal-pressed-offset,2px)] active:shadow-none transition-all"
                    >
                        <svg class="shrink-0" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>
                        {{ t('viewOnGitHub') }}
                    </a>
                </div>

                <div>
                    <h4 class="text-sm font-bold mb-2">
                        {{ resolvedDeps.length > 0 ? '3' : '2' }}. {{ t('saveToProject') }}
                    </h4>
                    <InstallationCode :text="`src/components/ui/${componentName}/`" :copy-label="t('copyInstallPath')" />
                </div>

                <div v-if="resolvedImports.length > 0">
                    <h4 class="text-sm font-bold mb-2">
                        {{ resolvedDeps.length > 0 ? '4' : '3' }}. {{ t('importAndUse') }}
                    </h4>
                    <CodeBlock :code="importStatement" language="ts" />
                </div>
            </TabsContent>
        </div>
    </Tabs>
</template>
