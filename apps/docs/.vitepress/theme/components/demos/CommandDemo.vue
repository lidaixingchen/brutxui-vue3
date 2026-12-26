<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue'
import {
    Button,
    Command,
    CommandInput,
    CommandList,
    CommandEmpty,
    CommandGroup,
    CommandItem,
    CommandSeparator,
    CommandShortcut,
    CommandDialog,
} from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'
import { focusDemoTrigger } from '@/theme/lib/utils'

const { isEn } = useI18n()
const dialogOpen = ref(false)
const filterPanel = useTemplateRef('filterPanel')
const id = useId()
const basicHeadingId = `${id}-basic`
const dialogHeadingId = `${id}-dialog`
const filterHeadingId = `${id}-filter`

const labels = computed(() => isEn.value ? {
    calendar: 'Calendar', emoji: 'Search emoji', calculator: 'Calculator',
    profile: 'Profile', billing: 'Billing', settings: 'Settings',
    create: 'New file', open: 'Open file', save: 'Save file',
    home: 'Go home', preferences: 'Go to settings',
} : {
    calendar: '日历', emoji: '搜索表情', calculator: '计算器',
    profile: '个人资料', billing: '账单', settings: '设置',
    create: '新建文件', open: '打开文件', save: '保存文件',
    home: '前往首页', preferences: '前往设置',
})

type CommandKey = keyof typeof labels.value
const suggestions = ['calendar', 'emoji', 'calculator'] as const
const settings = ['profile', 'billing', 'settings'] as const
const actions = ['create', 'open', 'save'] as const
const navigation = ['home', 'preferences'] as const
const shortcuts = { profile: '⌘P', billing: '⌘B', settings: '⌘S', create: '⌘N', open: '⌘O', save: '⌘S' }
const selected = ref<CommandKey>()
const dialogSelection = ref<CommandKey>()
const filterSelection = ref<CommandKey>()

function selectDialogItem(item: CommandKey) {
    dialogSelection.value = item
    dialogOpen.value = false
}

function setFilter(value: string) {
    if (filterPanel.value) filterPanel.value.filterSearch = value
}

function result(item?: CommandKey) {
    if (!item) return isEn.value ? 'Choose a command to see the result.' : '选择命令后，这里会显示结果。'
    return isEn.value ? `Selected ${labels.value[item]}` : `已选择“${labels.value[item]}”`
}
</script>

<template>
    <div class="flex flex-col gap-8">
        <div>
            <h3 :id="basicHeadingId" class="mb-4 text-lg font-black">{{ isEn ? 'Basic usage' : '基础用法' }}</h3>
            <Command class="w-full max-w-md border-3 border-brutal shadow-brutal">
                <CommandInput :placeholder="isEn ? 'Search commands…' : '输入命令或搜索…'" />
                <CommandEmpty />
                <CommandList :aria-labelledby="basicHeadingId" class="max-h-none">
                    <CommandGroup :title="isEn ? 'Suggestions' : '建议'">
                        <CommandItem v-for="item in suggestions" :key="item" :value="item" @select="selected = item">
                            {{ labels[item] }}
                        </CommandItem>
                    </CommandGroup>
                    <CommandSeparator />
                    <CommandGroup :title="labels.settings">
                        <CommandItem v-for="item in settings" :key="item" :value="item" @select="selected = item">
                            {{ labels[item] }}
                            <CommandShortcut>{{ shortcuts[item] }}</CommandShortcut>
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            </Command>
            <p role="status" class="mt-3 text-sm font-bold text-brutal-muted-foreground">{{ result(selected) }}</p>
        </div>

        <div>
            <h3 :id="dialogHeadingId" class="mb-4 text-lg font-black">{{ isEn ? 'Command dialog' : '命令对话框' }}</h3>
            <Button variant="primary" size="sm" @click.capture="focusDemoTrigger" @click="dialogOpen = true">
                {{ isEn ? 'Open command panel' : '打开命令面板' }}
            </Button>
            <CommandDialog v-model:open="dialogOpen">
                <CommandInput :placeholder="isEn ? 'Type a command…' : '输入命令…'" />
                <CommandEmpty />
                <CommandList :aria-labelledby="dialogHeadingId">
                    <CommandGroup :title="isEn ? 'Actions' : '操作'">
                        <CommandItem v-for="item in actions" :key="item" :value="item" @select="selectDialogItem(item)">
                            {{ labels[item] }}
                            <CommandShortcut>{{ shortcuts[item] }}</CommandShortcut>
                        </CommandItem>
                    </CommandGroup>
                    <CommandSeparator />
                    <CommandGroup :title="isEn ? 'Navigation' : '导航'">
                        <CommandItem v-for="item in navigation" :key="item" :value="item" @select="selectDialogItem(item)">
                            {{ labels[item] }}
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            </CommandDialog>
            <p role="status" class="mt-3 text-sm font-bold text-brutal-muted-foreground">{{ result(dialogSelection) }}</p>
        </div>

        <div>
            <h3 :id="filterHeadingId" class="mb-4 text-lg font-black">
                {{ isEn ? 'Programmatic filtering' : '程序化筛选' }}
            </h3>
            <p class="mb-3 text-sm text-brutal-muted-foreground leading-relaxed">
                {{ isEn ? 'The buttons set filterSearch to filter the list.' : '点击按钮设置 filterSearch，按命令名称筛选列表。' }}
            </p>
            <div class="mb-3 flex flex-wrap gap-2">
                <Button
                    v-for="term in [labels.calendar, labels.settings]"
                    :key="term"
                    variant="primary"
                    size="sm"
                    @click="setFilter(term)"
                >
                    {{ isEn ? 'Find ' + term : '搜索“' + term + '”' }}
                </Button>
                <Button variant="outline" size="sm" @click="setFilter('')">
                    {{ isEn ? 'Clear' : '清除' }}
                </Button>
            </div>
            <Command ref="filterPanel" class="w-full max-w-md border-3 border-brutal shadow-brutal">
                <CommandInput :placeholder="isEn ? 'Search commands…' : '输入命令或搜索…'" />
                <CommandEmpty />
                <CommandList :aria-labelledby="filterHeadingId" class="max-h-none">
                    <CommandGroup :title="isEn ? 'Suggestions' : '建议'">
                        <CommandItem v-for="item in suggestions" :key="item" :value="item" @select="filterSelection = item">
                            {{ labels[item] }}
                        </CommandItem>
                    </CommandGroup>
                    <CommandSeparator />
                    <CommandGroup :title="labels.settings">
                        <CommandItem v-for="item in settings" :key="item" :value="item" @select="filterSelection = item">
                            {{ labels[item] }}
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            </Command>
            <p role="status" class="mt-3 text-sm font-bold text-brutal-muted-foreground">{{ result(filterSelection) }}</p>
        </div>
    </div>
</template>
