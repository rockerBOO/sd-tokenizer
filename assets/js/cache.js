const DB_NAME = "TokenizerCache";
const DB_VERSION = 3;
const STORE = "tokenizers";
const BY_AGE = "added-timestamp";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

/** The addresses of added repos to delete, keeping the most recent ones. */
export function addedToEvict(entries, keep = 3) {
	return entries
		.filter((e) => e.added)
		.sort((a, b) => b.timestamp - a.timestamp)
		.slice(keep)
		.map((e) => e.url);
}

const result = (request) =>
	new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});

const finished = (transaction) =>
	new Promise((resolve, reject) => {
		transaction.oncomplete = () => resolve();
		transaction.onabort = () => reject(transaction.error);
	});

function openDB() {
	const request = indexedDB.open(DB_NAME, DB_VERSION);
	request.onupgradeneeded = () => {
		const db = request.result;
		// Older versions could store error pages, so start again.
		if (db.objectStoreNames.contains(STORE)) db.deleteObjectStore(STORE);
		db.createObjectStore(STORE, { keyPath: "url" }).createIndex(BY_AGE, [
			"added",
			"timestamp",
		]);
	};
	return new Promise((resolve, reject) => {
		// Another tab may hold the old version open. Carry on without a cache.
		request.onblocked = () =>
			reject(new Error("The cache is in use by another tab"));
		result(request).then((db) => {
			db.onversionchange = () => db.close();
			resolve(db);
		}, reject);
	});
}

/** Lists entries from the index alone, so their (large) data isn't read. */
function listEntries(store) {
	return new Promise((resolve, reject) => {
		const entries = [];
		const request = store.index(BY_AGE).openKeyCursor();
		request.onerror = () => reject(request.error);
		request.onsuccess = () => {
			const cursor = request.result;
			if (!cursor) return resolve(entries);
			const [added, timestamp] = cursor.key;
			entries.push({ url: cursor.primaryKey, added: added === 1, timestamp });
			cursor.continue();
		};
	});
}

/** Keeps downloaded tokenizers between visits. Storage problems only cost a download. */
export class TokenizerCache {
	#db;

	#open() {
		this.#db ??= openDB();
		return this.#db;
	}

	async get(url) {
		try {
			const db = await this.#open();
			const entry = await result(
				db.transaction(STORE).objectStore(STORE).get(url),
			);
			return entry && Date.now() - entry.timestamp < MAX_AGE
				? entry.data
				: null;
		} catch (error) {
			console.warn("Couldn't read the tokenizer cache", error);
			return null;
		}
	}

	async put(url, bytes, { added }) {
		try {
			const db = await this.#open();
			const transaction = db.transaction(STORE, "readwrite");
			const done = finished(transaction);
			const store = transaction.objectStore(STORE);
			// Index keys can't be booleans.
			store.put({
				url,
				data: bytes,
				added: added ? 1 : 0,
				timestamp: Date.now(),
			});
			const entries = await listEntries(store);
			const expired = entries.filter(
				(e) => Date.now() - e.timestamp >= MAX_AGE,
			);
			for (const old of [
				...addedToEvict(entries),
				...expired.map((e) => e.url),
			])
				store.delete(old);
			await done;
		} catch (error) {
			console.warn("Couldn't save to the tokenizer cache", error);
		}
	}
}
