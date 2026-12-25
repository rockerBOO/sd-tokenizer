const KEEP = 3;
const KEEP_MB = 30;

/**
 * The tokenizers in memory. Adding one makes room by freeing those used longest ago;
 * they load again from the cache. Memory grows with file size, so that is limited too.
 */
export class Loaded {
	#entries = new Map(); // key -> { mb, entry }, the one used last at the end

	use(key) {
		const found = this.#entries.get(key);
		if (!found) return undefined;
		this.#entries.delete(key);
		this.#entries.set(key, found);
		return found.entry;
	}

	/** `entry.promise` resolves to something with a `tokenizer` to free. */
	add(key, mb, entry) {
		let total = mb;
		for (const kept of this.#entries.values()) total += kept.mb;
		for (const [old, kept] of this.#entries) {
			if (this.#entries.size < KEEP && total <= KEEP_MB) break;
			this.#entries.delete(old);
			total -= kept.mb;
			kept.entry.promise
				.then(({ tokenizer }) => tokenizer.free())
				.catch(() => {});
		}
		this.#entries.set(key, { mb, entry });
	}

	remove(key, entry) {
		if (this.#entries.get(key)?.entry === entry) this.#entries.delete(key);
	}
}
