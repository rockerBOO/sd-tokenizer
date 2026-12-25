// Browsers can refuse localStorage. Losing a saved choice is fine; an error isn't.
export function readSaved(key) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

export function save(key, value) {
	try {
		localStorage.setItem(key, value);
	} catch {}
}
