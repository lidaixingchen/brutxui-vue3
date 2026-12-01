// prismjs 语言组件为纯副作用模块（导入即向全局 Prism 注册语言）。
// 这里显式声明本包实际使用的语言模块（见 components/code-block/prism-languages.ts），
// 使拼写错误或新增未声明语言在编译期暴露，而非延迟到运行时。
declare module 'prismjs/components/prism-markup.js' {}
declare module 'prismjs/components/prism-css.js' {}
declare module 'prismjs/components/prism-clike.js' {}
declare module 'prismjs/components/prism-javascript.js' {}
declare module 'prismjs/components/prism-typescript.js' {}
declare module 'prismjs/components/prism-jsx.js' {}
declare module 'prismjs/components/prism-tsx.js' {}
declare module 'prismjs/components/prism-json.js' {}
declare module 'prismjs/components/prism-bash.js' {}
declare module 'prismjs/components/prism-shell-session.js' {}
declare module 'prismjs/components/prism-python.js' {}
declare module 'prismjs/components/prism-sql.js' {}
declare module 'prismjs/components/prism-java.js' {}
declare module 'prismjs/components/prism-c.js' {}
declare module 'prismjs/components/prism-cpp.js' {}
declare module 'prismjs/components/prism-go.js' {}
declare module 'prismjs/components/prism-rust.js' {}
declare module 'prismjs/components/prism-scss.js' {}
declare module 'prismjs/components/prism-yaml.js' {}
declare module 'prismjs/components/prism-markdown.js' {}
