import { useEffect, useState } from "react";
import type { Progress } from "../engine/types";
import { loadFromStorage, saveToStorage } from "../engine/storage";

export function useProgress() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setProgress(loadFromStorage(window.localStorage, new Date()));
  }, []);

  useEffect(() => {
    if (progress) saveToStorage(window.localStorage, progress);
  }, [progress]);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  useEffect(() => {
    if (progress) document.documentElement.dataset.theme = progress.theme;
  }, [progress]);

  return { progress, setProgress, now, ready: progress !== null };
}
