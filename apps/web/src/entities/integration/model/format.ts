/** Numbers of a report; a dash where there is nothing to count. */
export const formatCount = (value: number | null) => (value === null ? "–" : value.toLocaleString("ru"));

export const formatSeconds = (ms: number | null) => (ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`);
