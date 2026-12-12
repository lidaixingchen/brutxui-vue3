<script setup lang="ts">
import { ref, useId } from 'vue'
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

const dialogOpen = ref(false)
const commandRef = ref<InstanceType<typeof Command> | null>(null)
const id = useId()
const basicHeadingId = `${id}-basic`
const dialogHeadingId = `${id}-dialog`
const filterHeadingId = `${id}-filter`

function handleSelect(_value: string) {
    // 处理选择事件
}

function setFilter(value: string) {
    if (commandRef.value) {
        commandRef.value.filterSearch = value
    }
}
</script>

<template>
    <div class="flex flex-col gap-8">
        <div>
            <h3 :id="basicHeadingId" class="mb-4 text-lg font-black">基础用法</h3>
            <Command class="w-full max-w-md border-3 border-brutal shadow-brutal">
                <CommandInput placeholder="输入命令或搜索..." />
                <CommandEmpty />
                <CommandList :aria-labelledby="basicHeadingId">
                    <CommandGroup title="建议">
                        <CommandItem value="calendar" @select="handleSelect">
                            日历
                        </CommandItem>
                        <CommandItem value="search-emoji" @select="handleSelect">
                            搜索表情
                        </CommandItem>
                        <CommandItem value="calculator" @select="handleSelect">
                            计算器
                        </CommandItem>
                    </CommandGroup>
                    <CommandSeparator />
                    <CommandGroup title="设置">
                        <CommandItem value="profile" @select="handleSelect">
                            个人资料
                            <CommandShortcut>⌘P</CommandShortcut>
                        </CommandItem>
                        <CommandItem value="billing" @select="handleSelect">
                            账单
                            <CommandShortcut>⌘B</CommandShortcut>
                        </CommandItem>
                        <CommandItem value="settings" @select="handleSelect">
                            设置
                            <CommandShortcut>⌘S</CommandShortcut>
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            </Command>
        </div>

        <div>
            <h3 :id="dialogHeadingId" class="mb-4 text-lg font-black">命令对话框</h3>
            <Button
                variant="primary"
                size="sm"
                @click="dialogOpen = true"
            >
                打开命令面板
            </Button>
            <CommandDialog v-model:open="dialogOpen">
                <CommandInput placeholder="输入命令..." />
                <CommandEmpty />
                <CommandList :aria-labelledby="dialogHeadingId">
                    <CommandGroup title="操作">
                        <CommandItem value="new-file" @select="handleSelect">
                            新建文件
                            <CommandShortcut>⌘N</CommandShortcut>
                        </CommandItem>
                        <CommandItem value="open-file" @select="handleSelect">
                            打开文件
                            <CommandShortcut>⌘O</CommandShortcut>
                        </CommandItem>
                        <CommandItem value="save-file" @select="handleSelect">
                            保存
                            <CommandShortcut>⌘S</CommandShortcut>
                        </CommandItem>
                    </CommandGroup>
                    <CommandSeparator />
                    <CommandGroup title="导航">
                        <CommandItem value="go-home" @select="handleSelect">
                            前往首页
                        </CommandItem>
                        <CommandItem value="go-settings" @select="handleSelect">
                            前往设置
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            </CommandDialog>
        </div>

        <div>
            <h3 :id="filterHeadingId" class="mb-4 text-lg font-black">程序化控制（filterSearch）</h3>
            <p class="mb-3 text-xs opacity-70 leading-relaxed">
                通过 ref 写入 <span class="font-mono font-black">filterSearch</span> 可在不操作输入框的情况下触发过滤。
            </p>
            <div class="mb-3 flex flex-wrap gap-2">
                <Button
                    variant="primary"
                    size="sm"
                    @click="setFilter('cal')"
                >
                    搜索 "cal"
                </Button>
                <Button
                    variant="primary"
                    size="sm"
                    @click="setFilter('设置')"
                >
                    搜索 "设置"
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    @click="setFilter('')"
                >
                    清除
                </Button>
            </div>
            <Command ref="commandRef" class="w-full max-w-md border-3 border-brutal shadow-brutal">
                <CommandInput placeholder="输入命令或搜索..." />
                <CommandEmpty />
                <CommandList :aria-labelledby="filterHeadingId">
                    <CommandGroup title="建议">
                        <CommandItem value="calendar" @select="handleSelect">
                            日历
                        </CommandItem>
                        <CommandItem value="search-emoji" @select="handleSelect">
                            搜索表情
                        </CommandItem>
                        <CommandItem value="calculator" @select="handleSelect">
                            计算器
                        </CommandItem>
                    </CommandGroup>
                    <CommandSeparator />
                    <CommandGroup title="设置">
                        <CommandItem value="profile" @select="handleSelect">
                            个人资料
                        </CommandItem>
                        <CommandItem value="settings" @select="handleSelect">
                            设置
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            </Command>
        </div>
    </div>
</template>
