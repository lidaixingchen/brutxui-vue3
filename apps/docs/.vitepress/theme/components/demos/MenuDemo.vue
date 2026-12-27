<script setup lang="ts">
import { useI18n } from '@/theme/lib/i18n'
import { ref } from 'vue'
import { Menu, MenuItem, SubMenu, Button } from 'brutx-ui-vue'
import { Home, Settings, Users, Shield, Compass } from '@lucide/vue'

const { text } = useI18n()

const active = ref('home')
const mode = ref<'vertical' | 'horizontal'>('vertical')

function toggleMode() {
    mode.value = mode.value === 'vertical' ? 'horizontal' : 'vertical'
}

function handleSelect(index: string) {
    active.value = index
}
</script>

<template>
    <div class="flex flex-col gap-4 w-full max-w-xl mx-auto p-4 bg-brutal-bg border-3 border-brutal rounded-brutal shadow-brutal">
        <div class="flex flex-wrap gap-2 justify-between items-center pb-2 border-b-3 border-brutal">
            <span class="min-w-0 wrap-anywhere font-black text-sm uppercase tracking-wider flex items-center gap-1.5 text-brutal-fg">
                <Compass class="w-4 h-4 stroke-3" aria-hidden="true" />
                {{ text('Menu 导航菜单', 'Navigation') }}
            </span>
            <Button size="sm" variant="outline" class="h-auto max-w-full py-1 text-xs whitespace-normal wrap-anywhere" @click="toggleMode">
                {{ mode === 'vertical' ? text('切到水平布局', 'Use horizontal layout') : text('切到垂直布局', 'Use vertical layout') }}
            </Button>
        </div>

        <div class="flex justify-center items-center py-6 min-h-56 min-w-0">
            <Menu :mode="mode" :default-active="active" class="max-w-full transition-all duration-300 motion-reduce:transition-none" @select="handleSelect">
                <MenuItem index="home">
                    <Home class="w-4 h-4 stroke-3" aria-hidden="true" />
                    <span>{{ text('首页', 'Home') }}</span>
                </MenuItem>

                <SubMenu index="admin">
                    <template #title>
                        <Shield class="w-4 h-4 stroke-3" aria-hidden="true" />
                        <span>{{ text('管理面板', 'Admin') }}</span>
                    </template>
                    <MenuItem index="admin-users">
                        <Users class="w-4 h-4 stroke-3" aria-hidden="true" />
                        <span>{{ text('用户管理', 'Users') }}</span>
                    </MenuItem>
                    <MenuItem index="admin-settings">
                        <Settings class="w-4 h-4 stroke-3" aria-hidden="true" />
                        <span>{{ text('系统设置', 'Settings') }}</span>
                    </MenuItem>
                </SubMenu>

                <MenuItem index="about" inset>
                    <span>{{ text('关于我们', 'About') }}</span>
                </MenuItem>

                <MenuItem index="disabled-item" inset disabled>
                    <span>{{ text('禁用项目', 'Disabled') }}</span>
                </MenuItem>
            </Menu>
        </div>
    </div>
</template>
