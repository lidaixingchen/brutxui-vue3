import { AsyncLocalStorage } from 'node:async_hooks';

const offlineScope = new AsyncLocalStorage<true>();

export function isOfflineMode(): boolean {
    return offlineScope.getStore() === true || process.env.BRUTX_OFFLINE === '1';
}

export function withOfflineScope<T>(offline: boolean, action: () => T): T {
    return offline ? offlineScope.run(true, action) : action();
}
