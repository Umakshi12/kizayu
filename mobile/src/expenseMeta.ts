import type { IconName } from "./components/ui";
import type { ExpenseCategory } from "./types";

export const EXPENSE_CATS: { id: ExpenseCategory; label: string; icon: IconName; color: string }[] = [
  { id: "food", label: "Food", icon: "fast-food", color: "#F2711C" },
  { id: "groceries", label: "Groceries", icon: "basket", color: "#18B26B" },
  { id: "transport", label: "Transport", icon: "car", color: "#2D6BFF" },
  { id: "fuel", label: "Fuel", icon: "speedometer", color: "#7A5AF8" },
  { id: "shopping", label: "Shopping", icon: "bag-handle", color: "#E0559A" },
  { id: "bills", label: "Bills", icon: "receipt", color: "#0088B8" },
  { id: "rent", label: "Rent", icon: "home", color: "#8A5A00" },
  { id: "health", label: "Health", icon: "medkit", color: "#EF4565" },
  { id: "education", label: "Education", icon: "school", color: "#6C63FF" },
  { id: "entertainment", label: "Fun", icon: "film", color: "#D9468F" },
  { id: "travel", label: "Travel", icon: "airplane", color: "#00A3A3" },
  { id: "personal", label: "Personal", icon: "cut", color: "#B26B00" },
  { id: "gifts", label: "Gifts", icon: "gift", color: "#C2410C" },
  { id: "other", label: "Other", icon: "ellipsis-horizontal-circle", color: "#5E6A78" },
];
export const catMeta = (id: string) => EXPENSE_CATS.find(c => c.id === id) ?? EXPENSE_CATS[EXPENSE_CATS.length - 1];

/** ₹1,23,456.50 in Indian digit grouping. */
export const inr = (n: number, decimals = true) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: decimals ? 2 : 0 })}`;

/** Today and yesterday in the phone's own timezone, as "YYYY-MM-DD". */
export const localDay = (offsetDays = 0) => { const d = new Date(Date.now() + offsetDays * 86400e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
