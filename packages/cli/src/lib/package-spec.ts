// 依赖范围作为单独的包参数传递，作用域、包名和版本号必须组成完整的依赖声明。
const CARET_PACKAGE_SPEC = /^(?:@[\w.-]+\/)?[a-zA-Z0-9_][\w.-]*@\^\d+\.\d+\.\d+$/;

export function isCaretPackageSpec(value: string): boolean {
    return CARET_PACKAGE_SPEC.test(value);
}
