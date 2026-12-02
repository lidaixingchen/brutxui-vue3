const RFC_3339_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d):([0-5]\d|60)(?:\.\d+)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/iu;

export function isRegistryBuildTimestamp(value: unknown): value is string {
    if (typeof value !== 'string') return false;
    const parts = RFC_3339_DATE_TIME.exec(value);
    if (parts?.[0] !== value) return false;

    const [, date, hour, minute, second, offset] = parts;
    const midnight = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, date.length) !== date) {
        return false;
    }

    if (second !== '60') return true;

    // 闰秒只能出现在 UTC 月末的最后一分钟。
    const priorSecond = new Date(`${date}T${hour}:${minute}:59${offset}`);
    const nextSecond = new Date(priorSecond.getTime() + 1000);
    return nextSecond.getUTCDate() === 1 && nextSecond.toISOString().endsWith('T00:00:00.000Z');
}

export function resolveRegistryBuildTimestamp(timestamp?: string | null): string | null {
    const value = timestamp === undefined ? (process.env.BRUTX_REGISTRY_BUILD_TIMESTAMP ?? null) : timestamp;
    if (value !== null && !isRegistryBuildTimestamp(value)) {
        throw new Error(`Registry build timestamp "${value}" must be an RFC 3339 date-time.`);
    }
    return value;
}
