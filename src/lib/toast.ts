export interface Toast {
  id: number;
  text: string;
  error: boolean;
}

let current: Toast | null = null;
let timeout: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const set = (next: Toast | null) => {
  current = next;
  listeners.forEach((l) => l());
};

export function toast(text: string, error = false) {
  clearTimeout(timeout);
  set({ id: Date.now(), text, error });
  timeout = setTimeout(() => set(null), error ? 7000 : 3500);
}

export const toastStore = {
  get: () => current,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
