import { useEffect, useState } from "react";
import { readHideBalance, saveHideBalance } from "../utils/accountPreferences";

export function useBalancePrivacy() {
  const [hideBalance, setHideBalance] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    let active = true;

    void readHideBalance().then(
      (hidden) => {
        if (active) setHideBalance(hidden);
      },
      () => {
        if (!active) return;

        setHideBalance(true);
        setStorageError("Could not load your privacy preference.");
      },
    );

    return () => {
      active = false;
    };
  }, []);

  async function changeBalanceVisibility(hidden: boolean) {
    setHideBalance(hidden);
    setSaving(true);
    setStorageError("");

    try {
      await saveHideBalance(hidden);
    } catch {
      setStorageError("Could not save this preference for your next visit.");
    } finally {
      setSaving(false);
    }
  }

  return { hideBalance, saving, storageError, changeBalanceVisibility };
}

export type BalancePrivacy = ReturnType<typeof useBalancePrivacy>;
