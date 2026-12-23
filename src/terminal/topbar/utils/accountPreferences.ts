const DATABASE_NAME = "paxivo-terminal";
const STORE_NAME = "preferences";
const HIDE_BALANCE_KEY = "hide-balance";

function openPreferences() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    let blocked = false;

    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Account preferences are blocked."));
    };
  });
}

async function accessBalancePreference(hidden?: boolean) {
  const database = await openPreferences();

  try {
    return await new Promise<boolean>((resolve, reject) => {
      const transaction = database.transaction(
        STORE_NAME,
        hidden === undefined ? "readonly" : "readwrite",
      );
      const store = transaction.objectStore(STORE_NAME);
      const request =
        hidden === undefined ? store.get(HIDE_BALANCE_KEY) : store.put(hidden, HIDE_BALANCE_KEY);

      transaction.oncomplete = () => resolve(hidden ?? request.result === true);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function readHideBalance() {
  return accessBalancePreference();
}

export function saveHideBalance(hidden: boolean) {
  return accessBalancePreference(hidden);
}
