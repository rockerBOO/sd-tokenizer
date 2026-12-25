/**
 * Whether to ask before downloading. Only Chromium browsers share this; elsewhere it is
 * false. Their "3g" and below means a connection under about 0.7 Mbps, or a slow response.
 */
export function shouldSaveData(connection = globalThis.navigator?.connection) {
	return Boolean(
		connection?.saveData ||
			["slow-2g", "2g", "3g"].includes(connection?.effectiveType),
	);
}
