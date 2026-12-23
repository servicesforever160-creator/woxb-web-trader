import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { SubscribeToTradeEvents } from "@/src/services/api/trade/trade.types";
import { defaults, isProtectionClose, readPreferences, type Preferences } from "./preferences";

export function useTerminalSettings(accountId: string | undefined, notice: readonly unknown[], subscribe: SubscribeToTradeEvents) {
  const key = "woxb.settings.v1:" + (accountId ?? "guest");
  const [prefs, setPrefs] = useState(() => {
    try { return readPreferences(localStorage.getItem(key)); }
    catch { return defaults; }
  });
  const [unsaved, setUnsaved] = useState(false);
  const audio = useRef<AudioContext | null>(null);

  function update(patch: Partial<Preferences>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      localStorage.setItem(key, JSON.stringify({ ...next, oneClickEnabled: next.form === "One-click form" }));
      setUnsaved(false);
    } catch { setUnsaved(true); }
  }

  const enabled = prefs.alertSound || prefs.closeSound;
  useEffect(() => {
    if (!enabled) return;
    function unlock() {
      if (!window.AudioContext) return;
      audio.current ??= new AudioContext();
      if (audio.current.state === "suspended") void audio.current.resume().catch(() => {});
    }
    document.addEventListener("pointerdown", unlock);
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
      void audio.current?.close();
      audio.current = null;
    };
  }, [enabled]);

  function play(closing: boolean) {
    if (!window.AudioContext) return;
    const ctx = audio.current ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    tone.frequency.setValueAtTime(closing ? 740 : 554, now);
    tone.frequency.setValueAtTime(closing ? 494 : 830, now + 0.11);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.39);
    tone.connect(gain).connect(ctx.destination);
    tone.start(now);
    tone.stop(now + 0.4);
  }

  const lastNotice = useRef(notice);
  useEffect(() => {
    if (prefs.alertSound && notice.length && notice !== lastNotice.current) play(false);
    lastNotice.current = notice;
  }, [notice, prefs.alertSound]);

  useEffect(() => {
    if (!prefs.closeSound || !accountId) return;
    const heard = new Set<string>();
    return subscribe(event => {
      if (event.type !== "close" || event.trade?.account_id !== accountId) return;
      if (!isProtectionClose(event.trade) || heard.has(event.trade.id)) return;
      heard.add(event.trade.id);
      play(true);
    });
  }, [accountId, prefs.closeSound, subscribe]);

  return { prefs, update, unsaved, play };
}

export const SettingsContext = createContext<ReturnType<typeof useTerminalSettings> | null>(null);

export function usePreferences() {
  const settings = useContext(SettingsContext);
  if (!settings) throw new Error("Terminal settings provider missing.");
  return settings;
}
