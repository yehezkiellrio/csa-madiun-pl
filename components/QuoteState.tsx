"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  calculateQuote,
  readCart,
  readProfile,
  type QuoteInput,
  type QuoteItem,
  type SalesProfile,
} from "../lib/quote";
import type { ProductWithTiers } from "../lib/types";
import { useClock } from "./shared";

const cartKey = "csa-quote-cart";
const profileKey = "csa-sales-profile";

function useLocalValue<T>(key: string, decode: (data: unknown) => T) {
  const [value, setValue] = useState(() => decode(null));
  useEffect(() => {
    try {
      setValue(decode(JSON.parse(localStorage.getItem(key) ?? "null")));
    } catch {}
    const sync = (event: StorageEvent) => {
      if (event.key !== key && event.key !== null) return;
      try {
        setValue(decode(JSON.parse(event.newValue ?? "null")));
      } catch {}
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key, decode]);
  const save = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
    },
    [key],
  );
  return [value, save] as const;
}

type QuoteState = ReturnType<typeof calculateQuote> & {
  count: number;
  profile: SalesProfile;
  setProfile: (value: SalesProfile) => void;
  add: (item: QuoteInput) => void;
  edit: (id: string, change: Partial<QuoteInput>) => void;
  remove: (id: string) => void;
  clear: () => void;
  open: () => void;
};

const Context = createContext<QuoteState | null>(null);
export function useQuote() {
  const quote = useContext(Context);
  if (!quote) throw new Error("QuoteProvider diperlukan.");
  return quote;
}

const emptyProducts: ProductWithTiers[] = [];
export function QuoteProvider({
  products = emptyProducts,
  initial,
  open,
  children,
}: {
  products?: ProductWithTiers[];
  initial: number;
  open: () => void;
  children: ReactNode;
}) {
  const [items, setItems] = useLocalValue(cartKey, readCart);
  const [profile, setProfile] = useLocalValue(profileKey, readProfile);
  const now = useClock(initial);
  const value = useMemo(() => {
    const totals = calculateQuote(items, products, now);
    return {
      ...totals,
      count: items.length,
      profile,
      setProfile,
      open,
      add(input: QuoteInput) {
        setItems([
          ...items,
          {
            ...input,
            id:
              crypto.randomUUID?.() ??
              Date.now() + "-" + Math.random().toString(36).slice(2),
          },
        ]);
      },
      edit(id: string, change: Partial<QuoteInput>) {
        setItems(
          items.map((item) => (item.id === id ? { ...item, ...change } : item)),
        );
      },
      remove(id: string) {
        setItems(items.filter((item) => item.id !== id));
      },
      clear() {
        setItems([]);
      },
    };
  }, [items, products, now, profile, setProfile, open, setItems]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function SalesProfileFields() {
  const { profile, setProfile } = useQuote();
  return (
    <div className="quote-fields">
      <label>
        Nama Sales
        <input
          autoComplete="name"
          maxLength={100}
          value={profile.name}
          onChange={(e) => setProfile({ ...profile, name: e.target.value })}
        />
      </label>
      <label>
        No. WA Sales
        <input
          autoComplete="tel"
          type="tel"
          maxLength={35}
          value={profile.phone}
          onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
        />
      </label>
    </div>
  );
}

export function AddToQuote({
  item,
  label,
}: {
  item: QuoteInput;
  label: string;
}) {
  const { add } = useQuote();
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(false), 1400);
    return () => clearTimeout(timer);
  }, [added]);
  return (
    <button
      className="secondary add-quote"
      type="button"
      aria-live="polite"
      disabled={added}
      onClick={() => {
        add(item);
        setAdded(true);
      }}
    >
      {added ? "Ditambahkan" : label}
    </button>
  );
}
