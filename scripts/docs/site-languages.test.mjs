import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

async function previewBuiltSite() {
    const docsPackage = new URL('../../apps/docs/package.json', import.meta.url)
    const require = createRequire(docsPackage)
    const { resolveConfig } = await import(pathToFileURL(require.resolve('vitepress')).href)
    const { preview } = await import(pathToFileURL(require.resolve('vite')).href)
    const root = fileURLToPath(new URL('.', docsPackage))
    const config = await resolveConfig(root, 'serve', 'production')
    assert.ok(existsSync(join(config.outDir, 'index.html')), '请先运行 pnpm build:docs 生成站点产物')
    const server = await preview({
        root,
        configFile: false,
        appType: 'mpa',
        base: config.site.base,
        build: { outDir: config.outDir },
        preview: { host: '127.0.0.1', port: 0 },
    })
    after(() => server.close())
    return { site: server.resolvedUrls.local[0], cleanUrls: config.site.cleanUrls }
}

const { site, cleanUrls } = process.env.DOCS_SITE_URL
    ? { site: process.env.DOCS_SITE_URL, cleanUrls: process.env.DOCS_CLEAN_URLS === '1' }
    : await previewBuiltSite()
const extension = cleanUrls ? '' : '.html'
const component = (locale, name) => `${locale}components/${name}${extension}`
const paginationAnchor = '#api-component_3Apagination_2FPagination-props'
const changelogGuide = `en/guide/changelog${extension}`
const archiveVersion = `changelog/v0.11.1${extension}`
const archives = ['changelog/', archiveVersion]
const examples = [
    { page: 'pagination', zh: '转到下一页', en: 'Go to next page' },
    { page: 'carousel', zh: '旅行海报', en: 'Travel posters' },
]
const homeShowcases = {
    'zh-CN': {
        title: '用像素践行粗野设计哲学',
        description: '以极具视觉冲击力的 3px 厚重黑边框',
        action: '开始使用',
        button: '主要',
    },
    en: {
        title: 'Neo-brutalism, pixel by pixel',
        description: 'bold 3px black borders, 4px hard shadows',
        action: 'Get Started',
        button: 'Primary',
    },
}

function url(path) {
    return new URL(path, `${site.replace(/\/$/, '')}/`)
}

test('双语页面的服务端渲染使用真实译本和对应语言包', async () => {
    for (const [prefix, lang] of [['', 'zh-CN'], ['en/', 'en']]) {
        const home = await fetch(url(prefix))
        assert.equal(home.status, 200)
        const homeHtml = await home.text()
        assert.ok(homeHtml.includes(`<html lang="${lang}"`))
        const showcase = homeHtml.split('class="home-showcase"')[1]
        assert.ok(showcase)
        const gettingStarted = url(`${prefix}guide/getting-started${extension}`)
        assert.ok(showcase.includes(`href="${gettingStarted.pathname}"`))
        for (const label of Object.values(homeShowcases[lang])) assert.ok(showcase.includes(label))
        const otherLocale = lang === 'en' ? 'zh-CN' : 'en'
        for (const label of Object.values(homeShowcases[otherLocale])) assert.ok(!showcase.includes(label))
        assert.equal((await fetch(gettingStarted)).status, 200)

        for (const { page, zh, en } of examples) {
            const response = await fetch(url(component(prefix, page)))
            assert.equal(response.status, 200)
            const html = await response.text()
            assert.ok(html.includes(`<html lang="${lang}"`))
            const [expected, other] = lang === 'en' ? [en, zh] : [zh, en]
            assert.ok(html.includes(`aria-label="${expected}"`))
            assert.ok(!html.includes(`aria-label="${other}"`))
            const head = html.split('</head>', 1)[0]
            for (const alternate of ['zh-CN', 'en', 'x-default']) {
                assert.ok(head.includes(`hreflang="${alternate}"`))
            }
            if (page === 'carousel') {
                const [role, otherRole] = lang === 'en' ? ['carousel', '轮播'] : ['轮播', 'carousel']
                assert.ok(html.includes(`aria-roledescription="${role}"`))
                assert.ok(!html.includes(`aria-roledescription="${otherRole}"`))
            }
            if (page === 'pagination') {
                assert.doesNotMatch(html, /id="(?:props|events|slots|exposes)"/u)
            }
        }
    }

    for (const archive of archives) {
        const response = await fetch(url(archive))
        assert.equal(response.status, 200)
        const [head, body] = (await response.text()).split('</head>')
        assert.ok(!head.includes('hreflang="en"'))
        assert.ok(body.includes(`href="${url(changelogGuide).pathname}"`))
    }
    assert.equal((await fetch(url(changelogGuide))).status, 200)
})

test('中英文指南正文的站内链接和标题指向构建后的页面', async t => {
    const pages = new Map()
    async function readPage(target, source) {
        const path = target.pathname
        if (!pages.has(path)) {
            const response = await fetch(new URL(path, site))
            assert.equal(response.status, 200, `${source} → ${path}`)
            pages.set(path, await response.text())
        }
        return pages.get(path)
    }

    let checked = 0
    for (const prefix of ['', 'en/']) {
        const guide = `${prefix}guide/`
        const directory = new URL(`../../apps/docs/${guide}`, import.meta.url)
        for (const name of readdirSync(directory, { recursive: true, encoding: 'utf8' })) {
            if (!name.endsWith('.md') || name === 'changelog.md') continue
            const source = url(guide + name.replaceAll('\\', '/').replace(/\.md$/, extension))
            const html = await readPage(source, name)
            const body = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]
            assert.ok(body, source.href)
            for (const [, href] of body.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
                const target = new URL(href.replaceAll('&amp;', '&'), source)
                if (target.origin !== source.origin) continue
                const content = await readPage(target, source.pathname)
                if (target.hash) {
                    const id = decodeURIComponent(target.hash.slice(1))
                    assert.ok(content.includes(`id="${id}"`), `${source.pathname} → ${href}`)
                }
                checked++
            }
        }
    }
    assert.ok(checked > 0)
    t.diagnostic(`核对 ${checked} 个站内链接与标题`)
})

function launchSiteBrowser() {
    const require = createRequire(new URL('../../packages/ui/package.json', import.meta.url))
    const { chromium } = require('playwright')
    const executablePath = process.env.DOCS_CHROME_PATH || process.env.BRUTX_CHROMIUM_EXECUTABLE
    return chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
}

async function createSitePage(browser, viewport, { hasTouch = false } = {}) {
    const page = await browser.newPage({ viewport, hasTouch })
    await page.route('**/*', (route) => new URL(route.request().url()).origin === url('').origin
        ? route.continue()
        : route.abort())
    return page
}

test('桌面组件页的页头只显示一条底边，侧栏在下方独立滚动', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser)
    assert.equal((await page.goto(url(component('', 'button')).href)).status(), 200)
    await page.locator('.VPSidebar').waitFor()

    const layout = await page.evaluate(() => {
        const header = document.querySelector('.VPNav')
        const title = header.querySelector('.VPNavBarTitle .title')
        const sidebar = document.querySelector('.VPSidebar')
        sidebar.scrollTo({ top: sidebar.clientHeight, behavior: 'instant' })
        return {
            headerBottom: header.getBoundingClientRect().bottom,
            headerBorder: getComputedStyle(header).borderBottomWidth,
            titleBorder: getComputedStyle(title).borderBottomWidth,
            sidebarTop: sidebar.getBoundingClientRect().top,
            sidebarScroll: sidebar.scrollTop,
        }
    })
    assert.ok(parseFloat(layout.headerBorder) > 0, '页头保留通栏底边')
    assert.equal(layout.titleBorder, '0px', '品牌标题与页头共用底边')
    assert.equal(await page.locator('.VPNavBar .divider-line').isVisible(), false, '导航栏共用页头底边')
    assert.equal(layout.sidebarTop, layout.headerBottom, '侧栏滚动区域紧接页头底边')
    assert.ok(layout.sidebarScroll > 0, '侧栏可独立滚动')
})

test('文档预览中的日期范围按可用空间收放日历图标', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const phone = { width: 320, height: 800 }
    const desktop = { width: 1280, height: 800 }
    const page = await createSitePage(browser, phone)
    assert.equal((await page.goto(url(component('en/', 'date-picker')).href)).status(), 200)
    const range = page.locator('[data-brutx-preview]').getByRole('combobox', { name: 'Date range' })
    await range.waitFor()
    const calendar = range.locator('svg').first()
    const arrow = range.locator('svg').last()
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '150%', 'important'))
    assert.equal(await calendar.isVisible(), false)
    assert.ok(await arrow.isVisible())
    const separator = range.getByText('to', { exact: true })
    const lines = await separator.evaluate(el => {
        const text = document.createRange()
        text.selectNodeContents(el)
        return text.getClientRects().length
    })
    assert.equal(lines, 1)
    await page.evaluate(() => document.documentElement.style.removeProperty('font-size'))
    await page.setViewportSize(desktop)
    await calendar.waitFor({ state: 'visible' })
})

test('表格预览在窄栏合并状态，宽栏恢复独立列', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const phone = { width: 320, height: 800 }
    const desktop = { width: 1280, height: 800 }
    const page = await createSitePage(browser, phone)
    for (const [locale, status] of [['', '待处理'], ['en/', 'Pending']]) {
        await page.setViewportSize(phone)
        await page.goto(url(component(locale, 'table')).href)
        const table = page.locator('[data-brutx-preview] table').first()
        await table.waitFor()
        const row = table.getByRole('row').filter({ hasText: 'INV002' })
        for (const size of ['150%', '200%']) {
            await page.evaluate(value => document.documentElement.style.setProperty('font-size', value, 'important'), size)
            const overflow = await table.evaluate(async node => {
                const preview = node.closest('[data-brutx-preview]')
                await document.fonts.ready
                await Promise.all(preview.getAnimations().map(animation => animation.finished))
                return [...preview.querySelectorAll('table')].map(({ parentElement }) => parentElement.scrollWidth - parentElement.clientWidth)
            })
            assert.equal(await table.getByRole('columnheader').count(), 2)
            assert.ok(await row.getByRole('rowheader').getByText(status).isVisible())
            for (const excess of overflow) assert.equal(excess, 0, `${status} · ${size} · 表格横向溢出 ${excess}px`)
        }

        await page.evaluate(() => document.documentElement.style.removeProperty('font-size'))
        await page.setViewportSize(desktop)
        assert.equal(await table.getByRole('columnheader').count(), 3)
        assert.ok(await row.getByRole('cell', { name: status, exact: true }).isVisible())
        assert.equal(await row.getByRole('rowheader').getByText(status).isVisible(), false)
    }
})

test('对比图在文档预览中填满边框内的内容区域', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser)
    assert.equal((await page.goto(url(component('', 'before-after')).href)).status(), 200)
    const images = page.locator('[data-brutx-preview] img')
    await images.first().waitFor()
    const sizes = await images.evaluateAll(async nodes => {
        await Promise.all(nodes.map(img => img.decode()))
        return nodes.map(img => ({
            image: img.clientHeight,
            frame: img.offsetParent.clientHeight,
        }))
    })
    for (const { image, frame } of sizes) {
        assert.ok(frame > 0)
        assert.equal(image, frame)
    }
})

test('海报轮播在测量后提供本地化的翻页按钮和缩略图', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 }, { hasTouch: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [locale, name, previous, last, second] of [
        ['', '旅行海报', '上一张幻灯片', '山湖营地', '海角灯塔'],
        ['en/', 'Travel posters', 'Previous slide', 'Lakeside camp', 'On the headland'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'carousel')).href)).status(), 200)
        const preview = page.locator('[data-brutx-preview]')
        const carousel = preview.getByRole('group', { name, exact: true })
        const button = label => carousel.getByRole('button', { name: label, exact: true })
        const expectCurrent = async label => {
            await preview.getByRole('heading', { name: label, exact: true }).waitFor()
            assert.equal(await button(label).getAttribute('aria-current'), 'true')
            assert.equal(await carousel.locator('button[aria-current=true]').count(), 1)
        }
        await button(previous).tap()
        await expectCurrent(last)
        await button(second).tap()
        await expectCurrent(second)
        const poster = carousel.getByRole('img', { name: /灯塔|lighthouse/ })
        await poster.waitFor()
        assert.equal(await carousel.getByRole('img').count(), 1)
    }
})

test('标签示例关联必填控件，邮箱格式提示跟随输入修正', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 })
    for (const [locale, username, email, message] of [
        ['', '用户名', '邮箱', '请输入有效的邮箱地址'],
        ['en/', 'Username', 'Email', 'Enter a valid email address'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'label')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const field = name => preview.getByRole('textbox', { name, exact: true })
        for (const name of [username, email]) {
            await preview.locator('label[for]').filter({ hasText: name }).click()
            assert.equal(await field(name).evaluate(input => input === document.activeElement && input.validity.valueMissing), true)
        }
        await field(email).fill('invalid')
        await field(email).blur()
        await preview.getByText(message, { exact: true }).waitFor()
        assert.equal(await field(email).evaluate(input => document.getElementById(input.getAttribute('aria-describedby'))?.textContent.trim()), message)
        await field(email).fill('ada@example.com')
        await preview.getByText(message, { exact: true }).waitFor({ state: 'hidden' })
        assert.equal(await field(email).evaluate(input => input.validity.valid && !input.hasAttribute('aria-describedby')), true)
    }
})

async function createDemoPage(browser, viewport) {
    const page = await createSitePage(browser, viewport)
    const preview = page.locator('[data-brutx-preview]')
    async function openDemo(locale, name) {
        const response = await page.goto(url(component(locale, name)).href)
        assert.equal(response.status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        return response
    }
    return { page, preview, openDemo }
}

test('演示单选组按页面语言命名，切换选项后更新对应内容', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const narrowScreen = { width: 320, height: 824 }
    const { preview, openDemo } = await createDemoPage(browser, narrowScreen)
    for (const locale of ['', 'en/']) {
        const text = (zh, en) => locale === 'en/' ? en : zh
        async function select(groupName, option) {
            const group = preview.getByRole('radiogroup', { name: groupName, exact: true })
            await group.getByRole('radio', { name: option, exact: true }).click()
            await group.getByRole('radio', { name: option, exact: true, checked: true }).waitFor()
            assert.ok(await group.evaluate(node => node.scrollWidth <= node.clientWidth), groupName)
        }
        await openDemo(locale, 'chat-bubble')
        await select(text('配色', 'Color'), text('主色', 'Primary'))
        await select(text('尺寸', 'Size'), text('大号', 'Large'))
        await openDemo(locale, 'code-block')
        await select(text('编程语言', 'Language'), 'Python')
        await preview.getByText('print.py', { exact: true }).waitFor()
        await openDemo(locale, 'statistic')
        await select(text('印刷周报', 'Weekly print report'), text('上周', 'Last week'))
        await preview.getByText(text('上周的数据用作比较基准。', 'Last week is the baseline for comparison.'), { exact: true }).waitFor()
        await openDemo(locale, 'timeline')
        await select(text('排列方式', 'Layout'), text('横排', 'Horizontal'))
        await preview.getByText(text('横向滑动', 'Swipe sideways')).waitFor()
    }
})

test('双语预览支持数字清空、文本标签往返和局部加载播报', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const { preview, openDemo } = await createDemoPage(browser)
    for (const locale of ['', 'en/']) {
        const text = (zh, en) => locale === 'en/' ? en : zh

        await openDemo(locale, 'number-input')
        const field = preview.getByRole('spinbutton', { name: text('两侧按钮', 'Buttons on both sides') })
        await field.fill('')
        await field.press('Tab')
        assert.equal(await field.inputValue(), '')
        await field.fill('12')
        await field.press('Enter')
        assert.equal(await field.inputValue(), '12')

        await openDemo(locale, 'tags-input')
        const tags = preview.getByRole('group', { name: text('默认标签', 'Default tags') })
        const input = tags.getByRole('textbox')
        await input.fill('typography')
        await input.press('Enter')
        await tags.getByRole('button', { name: /typography/ }).click()
        await tags.getByText('typography', { exact: true }).waitFor({ state: 'detached' })

        const response = await openDemo(locale, 'loading')
        assert.ok((await response.text()).includes(text('当前在线', 'Online now')))
        const toggle = preview.getByRole('button', { name: text('读取流量', 'Load traffic'), exact: true })
        const status = preview.getByRole('status', { name: text('正在读取流量…', 'Loading traffic…') })
        await toggle.click()
        await status.waitFor()
        await toggle.click()
        await status.waitFor({ state: 'hidden' })
        assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
    }
})

test('日期与格式示例区分单选、范围和多选的回写结果', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const { page, preview, openDemo } = await createDemoPage(browser)
    for (const locale of ['', 'en/']) {
        const text = (zh, en) => locale === 'en/' ? en : zh
        await openDemo(locale, 'calendar')
        const section = name => preview.locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) })
        const single = section(text('选择日期', 'Single date'))
        const range = section(text('选择日期范围', 'Date range'))
        const choose = (group, day) => group.locator(`.vc-day.in-month.day-${day} .vc-day-content`).click()
        const singleStatus = single.getByRole('status')
        const rangeStatus = range.getByRole('status')
        await choose(single, 12)
        assert.match(await singleStatus.innerText(), /\d/)
        const selectedDate = await singleStatus.innerText()
        await choose(range, 11)
        await choose(range, 13)
        assert.match(await rangeStatus.innerText(), /\d.+—.+\d/)
        assert.equal(await singleStatus.innerText(), selectedDate)

        await openDemo(locale, 'toggle-group')
        const align = preview.getByRole('group', { name: text('段落对齐', 'Paragraph alignment') })
        const format = preview.getByRole('group', { name: text('文本格式', 'Text formatting'), exact: true })
        await align.getByRole('button', { name: text('居中对齐', 'Align center') }).click()
        for (const name of [text('加粗', 'Bold'), text('斜体', 'Italic')]) await format.getByRole('button', { name }).click()
        assert.equal(await align.getByRole('button', { pressed: true }).count(), 1)
        assert.equal(await format.getByRole('button', { pressed: true }).count(), 2)
    }
})

test('级联示例按语言显示路径，单选、多选和任意层级可独立操作', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 })
    for (const [locale, single, multi, strict, parent, leaf, paths, clear] of [
        ['', '单选路径', '多选路径', '选择任意一级', '指南', '一致性', '已选路径', '清除'],
        ['en/', 'Single selection', 'Multiple selection', 'Any level', 'Guide', 'Consistency', 'Selected paths', 'Clear'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'cascader')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const field = name => preview.getByRole('combobox', { name, exact: true })
        const list = name => page.getByRole('listbox', { name, exact: true })
        const close = () => page.getByRole('dialog').waitFor({ state: 'hidden' })
        await preview.locator('label[for]').filter({ hasText: single }).click()
        await list(single).getByText(parent, { exact: true }).waitFor()
        for (const key of ['Home', 'ArrowRight', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
        await close()
        const chosen = await field(single).innerText()
        assert.ok(chosen.endsWith(leaf))
        await field(multi).click()
        await list(multi).getByText(parent, { exact: true }).click()
        await page.keyboard.press('Escape')
        await close()
        const selected = preview.getByRole('list', { name: paths, exact: true })
        await selected.waitFor()
        assert.deepEqual(await selected.getByRole('listitem').allTextContents(), [
            'guide / design / consistent',
            'guide / design / feedback',
            'guide / design / efficiency',
            'guide / navigation / side',
            'guide / navigation / top',
        ])
        assert.ok(await preview.evaluate(node => node.scrollWidth <= node.clientWidth))
        await preview.getByRole('button', { name: clear, exact: true }).last().click()
        await selected.waitFor({ state: 'hidden' })
        assert.ok(await field(multi).evaluate(node => document.activeElement === node))
        await field(strict).click()
        await list(strict).getByText(parent, { exact: true }).click()
        await page.keyboard.press('Escape')
        await close()
        assert.equal(await field(strict).innerText(), parent)
        assert.equal(await field(single).innerText(), chosen)
    }
})

test('树选择器示例按语言命名文件树，单选与多选可独立搜索和清空', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 })
    for (const [locale, single, multi, disabled, source, clear] of [
        ['', '单选文件', '多选文件', '已禁用', '源码', '清除'],
        ['en/', 'Single file', 'Multiple files', 'Disabled', 'Source', 'Clear'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'tree-select')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const field = name => preview.getByRole('combobox', { name, exact: true })
        assert.equal(await field(single).count(), 1)
        assert.ok(await field(disabled).isDisabled())
        const original = await field(multi).innerText()
        const tree = name => page.getByRole('tree', { name, exact: true })
        const search = name => page.getByRole('dialog', { name, exact: true }).getByRole('textbox')
        await preview.locator('label[for]').filter({ hasText: single }).click()
        await tree(single).getByText(source, { exact: true }).waitFor()
        await search(single).fill('Button')
        await search(single).press('ArrowDown')
        await page.keyboard.press('Enter')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
        assert.equal(await field(single).innerText(), 'Button.vue')
        await field(multi).click()
        await search(multi).fill('.vue')
        for (const name of ['Button.vue', 'Input.vue']) {
            await tree(multi).getByText(name, { exact: true }).click()
        }
        assert.equal(await tree(multi).getByRole('treeitem', { selected: true }).count(), 2)
        await page.keyboard.press('Escape')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
        await preview.getByRole('button', { name: clear, exact: true }).last().click()
        assert.equal(await field(multi).innerText(), original)
        assert.equal(await field(single).innerText(), 'Button.vue')
        assert.ok(await field(multi).evaluate(node => node === document.activeElement))
    }
})

test('组合框示例按语言标注独立选项，模拟加载与连续创建均可操作', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [locale, first, second, simulate, single, multi] of [
        ['', '选择框架', '加载选项', '模拟加载', '创建一项', '创建多项'],
        ['en/', 'Framework', 'Loading options', 'Try loading', 'Create one', 'Create multiple'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'combobox')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const field = name => preview.getByRole('combobox', { name, exact: true })
        for (const label of [first, second, single, multi]) assert.equal(await field(label).count(), 1)
        const original = await field(first).innerText()
        const truncated = await preview.getByRole('combobox').evaluateAll(nodes => nodes.some(node => {
            const label = node.querySelector('span')
            return label.scrollWidth > label.clientWidth
        }))
        assert.equal(truncated, false)
        await preview.getByRole('button', { name: simulate }).click()
        const list = page.getByRole('listbox', { name: second })
        await list.waitFor()
        assert.equal(await list.getAttribute('aria-busy'), 'true')
        await list.getByRole('option', { name: 'Vue', exact: true }).click()
        await list.waitFor({ state: 'hidden' })
        assert.equal(await field(second).innerText(), 'Vue')
        assert.equal(await field(first).innerText(), original)
        const input = page.getByRole('dialog').getByRole('searchbox')
        for (const [label, names] of [[single, ['Nova']], [multi, ['Alpine', 'Solid']]]) {
            await field(label).click()
            for (const name of names) {
                await input.fill(name)
                await page.getByRole('option', { name: new RegExp(name) }).click()
                if (label === multi) assert.equal(await input.inputValue(), '')
            }
            if (label === multi) await page.keyboard.press('Escape')
            await input.waitFor({ state: 'hidden' })
            for (const name of names) assert.ok((await field(label).innerText()).includes(name))
        }
    }
})

test('下拉菜单示例提供双语文件操作并在还原后保留原有状态', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [locale, label, star, archive, trash, restore, archived, removed] of [
        ['', '文件操作', '标星', '归档', '移至回收站', '还原', '已归档', '回收站'],
        ['en/', 'File actions', 'Starred', 'Archive', 'Move to trash', 'Restore', 'Archived', 'Trash'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'dropdown-menu')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const trigger = preview.getByRole('button', { name: label, exact: true })
        const status = preview.getByRole('status')
        const checkbox = page.getByRole('menuitemcheckbox', { name: star, exact: true })
        assert.equal(await trigger.count(), 1)
        for (const [action, result] of [[star, star], [archive, archived], [trash, removed], [restore, archived]]) {
            await trigger.click()
            const item = action === star ? checkbox : page.getByRole('menuitem', { name: action, exact: true })
            if (action === restore) assert.ok(await checkbox.isDisabled())
            await item.click()
            await item.waitFor({ state: 'hidden' })
            assert.ok((await status.innerText()).includes(result))
            assert.ok(await trigger.evaluate(node => node === document.activeElement))
        }
        await trigger.click()
        assert.equal(await checkbox.getAttribute('aria-checked'), 'true')
        await page.keyboard.press('Escape')
    }
})

test('手机上的日期示例按语言显示快捷项，外部开关保持可见', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [locale, date, shortcut, label, open, close] of [
        ['', '单日选择', '一周后', '外部控制的日期', '打开', '关闭'],
        ['en/', 'Single date', 'In a week', 'Date with external controls', 'Open', 'Close'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'date-picker')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        await page.evaluate(() => document.documentElement.style.setProperty('font-size', '150%', 'important'))
        const preview = page.locator('[data-brutx-preview]')
        const picker = preview.getByRole('combobox', { name: label, exact: true })
        const opener = preview.getByRole('button', { name: open, exact: true })
        const closer = preview.getByRole('button', { name: close, exact: true })
        const panel = page.getByRole('dialog').filter({ has: page.locator('.vc-title') })
        await picker.waitFor()
        await page.evaluate(() => document.fonts.ready)
        const clipped = await preview.locator('[role="combobox"] .font-mono').evaluateAll(nodes =>
            nodes.filter(node => node.scrollWidth > node.clientWidth).map(node => node.innerText))
        assert.deepEqual(clipped, [])
        assert.ok(await closer.isDisabled())
        await opener.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await opener.click()
        await panel.waitFor()
        assert.equal(await picker.getAttribute('aria-expanded'), 'true')
        assert.ok(await opener.isDisabled())
        assert.ok(await closer.evaluate(button => {
            const { left, top, width, height } = button.getBoundingClientRect()
            return button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
        }), '关闭按钮应在面板旁直接可点')
        await closer.click()
        await panel.waitFor({ state: 'hidden' })
        assert.ok(await closer.isDisabled())
        assert.ok(await opener.isEnabled())

        const single = preview.getByRole('combobox', { name: date, exact: true })
        await single.click()
        await panel.getByRole('option', { name: shortcut, exact: true }).waitFor()
        await page.keyboard.press('Escape')
        await panel.waitFor({ state: 'hidden' })
    }
})

test('手机上可从颜色选择器外部开关面板并保留原色值', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 390, height: 844 })
    for (const [locale, label, open, close] of [
        ['', '外部按钮控制', '打开', '关闭'],
        ['en/', 'External controls', 'Open', 'Close'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'color-picker')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const picker = preview.getByRole('combobox', { name: label, exact: true })
        const opener = preview.getByRole('button', { name: open, exact: true })
        const closer = preview.getByRole('button', { name: close, exact: true })
        const panel = page.getByRole('dialog').filter({ has: page.getByRole('slider') })
        const color = await picker.innerText()
        assert.ok(await closer.isDisabled())
        await opener.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await opener.click()
        await panel.waitFor()
        assert.ok(await opener.isDisabled())
        await closer.click()
        await panel.waitFor({ state: 'hidden' })
        assert.ok(await closer.isDisabled())
        assert.equal(await picker.innerText(), color)
    }
})

test('弹出层示例按语言展示键盘帮助与对齐选项，关闭后返回触发器', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [locale, help, done, start, center, end] of [
        ['', '键盘操作', '知道了', '起始', '居中', '结束'],
        ['en/', 'Keyboard help', 'Got it', 'Start', 'Center', 'End'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'popover')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        for (const [name, align] of [[help], [start, 'start'], [center, 'center'], [end, 'end']]) {
            const trigger = preview.getByRole('button', { name, exact: true })
            assert.equal(await trigger.count(), 1)
            await trigger.click()
            const panel = page.getByRole('dialog', { name, exact: true })
            await panel.waitFor()
            assert.equal(await trigger.getAttribute('aria-controls'), await panel.getAttribute('id'))
            if (align) {
                assert.ok((await panel.innerText()).includes(`align="${align}"`))
                await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'dialog')
                await page.keyboard.press('Escape')
            } else {
                await panel.getByRole('button', { name: done, exact: true }).click()
            }
            await panel.waitFor({ state: 'hidden' })
            assert.ok(await trigger.evaluate(node => node === document.activeElement))
        }
    }
})

test('抽屉四个方向共享已保存的通知设置，取消和关闭保留原值', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 720 }, { hasTouch: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [locale, sides, cancel, save, close, label] of [
        ['', ['右侧抽屉', '左侧抽屉', '顶部抽屉', '底部抽屉'], '取消', '保存', '关闭', '每周摘要'],
        ['en/', ['Right sheet', 'Left sheet', 'Top sheet', 'Bottom sheet'], 'Cancel', 'Save', 'Close', 'Weekly digest'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'sheet')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const panel = page.getByRole('dialog')
        const toggle = panel.getByRole('switch', { name: label, exact: true })
        const status = preview.getByRole('status')
        const initial = await status.innerText()
        let checked = true
        for (const [index, action] of [save, cancel, close, save].entries()) {
            const trigger = preview.getByRole('button', { name: sides[index], exact: true })
            await trigger.tap()
            await panel.waitFor()
            assert.equal(await toggle.getAttribute('aria-checked'), String(checked))
            assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth))
            await panel.locator('label').tap()
            assert.equal(await toggle.getAttribute('aria-checked'), String(!checked))
            await panel.getByRole('button', { name: action, exact: true }).tap()
            await panel.waitFor({ state: 'hidden' })
            if (action === save) checked = !checked
            assert.equal(await status.innerText() === initial, checked)
            await page.waitForFunction(el => el === document.activeElement, await trigger.elementHandle())
        }
    }
})

test('双语对话框可保存昵称、拖动标题和缩放面板，关闭后焦点回到入口', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 1120, height: 760 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const name = 'Paper Cat'
    for (const [locale, edit, move, done] of [
        ['', '编辑昵称', '移动与缩放', '完成'],
        ['en/', 'Edit name', 'Move and resize', 'Done'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'dialog')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const panel = page.getByRole('dialog')
        await preview.getByRole('button', { name: edit, exact: true }).click()
        await panel.getByRole('textbox').fill(name)
        await panel.getByRole('textbox').press('Enter')
        await panel.waitFor({ state: 'hidden' })
        assert.ok((await preview.getByRole('status').innerText()).includes(name))

        const trigger = preview.getByRole('button', { name: move, exact: true })
        assert.equal(await trigger.count(), 1)
        await trigger.click()
        assert.ok((await panel.innerText()).includes(name))
        const drag = async (target, dx, dy) => {
            const box = await target.boundingBox()
            const x = box.x + box.width / 2
            const y = box.y + box.height / 2
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.mouse.move(x + dx, y + dy)
            await page.mouse.up()
        }
        const before = await panel.boundingBox()
        const step = Math.round(before.width / 8)
        await drag(panel.getByRole('heading'), step, 0)
        assert.equal(Math.round((await panel.boundingBox()).x - before.x), step)
        await drag(panel.locator('.cursor-se-resize'), step, 0)
        assert.equal(Math.round((await panel.boundingBox()).width - before.width), step)
        await panel.getByRole('button', { name: done, exact: true }).click()
        await panel.waitFor({ state: 'hidden' })
        assert.ok(await trigger.evaluate(node => node === document.activeElement))
    }
})

test('气泡确认示例支持取消、确认和还原，危险操作先聚焦说明', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [locale, labels, results] of [
        ['', ['收藏项目', '提交申请', '删除草稿'], ['已收藏', '已提交', '已移入回收站']],
        ['en/', ['Star project', 'Submit request', 'Delete draft'], ['Starred', 'Submitted', 'In trash']],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'popconfirm')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const triggers = preview.locator('[aria-haspopup="dialog"]')
        const statuses = preview.getByRole('status')
        const panel = page.getByRole('alertdialog')
        const controls = panel.getByRole('button')
        const initial = await statuses.allTextContents()
        assert.equal(initial.length, labels.length)
        assert.deepEqual(await triggers.allInnerTexts(), labels)
        for (const [index, result] of results.entries()) {
            const trigger = triggers.nth(index)
            await trigger.click()
            await panel.waitFor()
            assert.equal(await trigger.getAttribute('aria-controls'), await panel.getAttribute('id'))
            if (await controls.count() === 1) {
                await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'alertdialog')
                await page.keyboard.press('Enter')
                assert.ok(await panel.isVisible())
                await page.keyboard.press('Escape')
            } else {
                await controls.first().click()
            }
            await panel.waitFor({ state: 'hidden' })
            assert.deepEqual(await statuses.allTextContents(), initial)
            for (const expected of [initial.with(index, result), initial]) {
                await trigger.click()
                await controls.last().click()
                await panel.waitFor({ state: 'hidden' })
                assert.deepEqual(await statuses.allTextContents(), expected)
                assert.ok(await trigger.evaluate(node => node === document.activeElement))
            }
        }
    }
})

test('工具提示示例可点按开关，键盘关闭后保留焦点和本地化说明', async t => {
    const browser = await launchSiteBrowser()
    t.after(() => browser.close())
    const page = await createSitePage(browser, { width: 320, height: 824 }, { hasTouch: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [locale, instant, standard, slow, hint] of [
        ['', '立即显示', '默认延迟', '长延迟', '悬停延迟'],
        ['en/', 'Instant', 'Default', 'Slow', 'Hover delay'],
    ]) {
        assert.equal((await page.goto(url(component(locale, 'tooltip')).href)).status(), 200)
        await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
        const preview = page.locator('[data-brutx-preview]')
        const button = name => preview.getByRole('button', { name, exact: true })
        const tip = page.getByRole('tooltip', { includeHidden: true })
        for (const [name, delay] of [[instant, 0], [standard, 400], [slow, 1500]]) {
            const trigger = button(name)
            await trigger.tap()
            await tip.waitFor()
            assert.equal((await tip.textContent()).trim(), `${hint} ${delay} ms`)
            assert.equal(await trigger.getAttribute('aria-describedby'), await tip.getAttribute('id'))
            assert.equal(await trigger.getAttribute('aria-pressed'), 'true')
            await trigger.tap()
            await tip.waitFor({ state: 'hidden' })
            assert.equal(await trigger.getAttribute('aria-pressed'), 'false')
        }
        const trigger = button(standard)
        await trigger.focus()
        await tip.waitFor()
        await page.keyboard.press('Escape')
        await tip.waitFor({ state: 'hidden' })
        assert.equal(await trigger.getAttribute('aria-describedby'), null)
        assert.ok(await trigger.evaluate(node => node === document.activeElement))
    }
})

test('桌面、窄屏和移动端的换语言菜单在水合后可用', { timeout: 60_000 }, async () => {
    const browser = await launchSiteBrowser()
    try {
        for (const [width, selector, mobile] of [
            [1440, '.VPNavBarTranslations', false],
            [1024, '.VPNavBarExtra', false],
            [390, '.VPNavScreenTranslations', true],
        ]) {
            const page = await createSitePage(browser, { width, height: 900 })
            const pageErrors = []
            page.on('pageerror', (error) => pageErrors.push(error.message))

            async function visit(path) {
                assert.equal((await page.goto(url(path).href)).status(), 200)
                await page.waitForFunction(() => Boolean(document.querySelector('#app')?.__vue_app__))
            }

            async function switchLanguage(name, path) {
                if (mobile) await page.getByRole('button', { name: 'mobile navigation' }).click()
                const menu = page.locator(selector)
                const trigger = menu.getByRole('button').first()
                if (mobile) {
                    await trigger.click()
                } else {
                    await trigger.hover()
                }
                const link = menu.getByRole('link', { name, exact: true })
                const target = url(path)
                assert.equal(new URL(await link.getAttribute('href'), target.origin).href, target.href)
                await link.click()
                await page.waitForURL(target.href)
            }

            await visit(`${component('', 'pagination')}${paginationAnchor}`)
            await page.locator(paginationAnchor).waitFor({ state: 'attached' })
            await page.evaluate(() => { window.docsLanguageTest = true })
            await switchLanguage('English', `${component('en/', 'pagination')}${paginationAnchor}`)
            await page.waitForFunction(() => document.documentElement.lang === 'en')
            await page.locator(paginationAnchor).waitFor({ state: 'attached' })
            const preview = page.locator('[data-brutx-preview]')
            await preview.getByRole('button', { name: 'Go to next page', exact: true }).first().waitFor()
            assert.equal(await preview.getByRole('button', { name: '转到下一页', exact: true }).count(), 0)
            assert.equal(await page.evaluate(() => window.docsLanguageTest), true)
            await switchLanguage('简体中文', `${component('', 'pagination')}${paginationAnchor}`)
            await page.waitForFunction(() => document.documentElement.lang === 'zh-CN')
            await page.locator(paginationAnchor).waitFor({ state: 'attached' })
            await preview.getByRole('button', { name: '转到下一页', exact: true }).first().waitFor()

            await visit(`${archiveVersion}#changelog`)
            await switchLanguage('English', changelogGuide)
            await page.waitForFunction(() => document.documentElement.lang === 'en')

            if (selector === '.VPNavBarTranslations') {
                const query = '?from=docs'
                await visit(`${component('', 'pagination')}${query}#props`)
                await switchLanguage('English', `${component('en/', 'pagination')}${query}`)
                await page.waitForFunction(() => document.documentElement.lang === 'en')

                for (const [name, zh, en] of [
                    ['carousel', '上一张幻灯片', 'Previous slide'],
                    ['sketchy-chart', '查看数据表', 'View data table'],
                ]) {
                    await visit(component('en/', name))
                    await preview.getByRole('button', { name: en, exact: true }).first().waitFor()
                    assert.equal(await preview.getByRole('button', { name: zh, exact: true }).count(), 0)
                }
            }
            assert.deepEqual(pageErrors, [])
            await page.close()
        }
    } finally {
        await browser.close()
    }
})
