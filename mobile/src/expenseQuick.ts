import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { post } from "./api";
import type { Expense } from "./types";

// An always-on "Add an expense" notification with a text box (Android). Typing "250 food lunch" and pressing Save
// records the expense without opening the app. The notification lives on the phone; nothing is sent until Save.

export const QUICK_CATEGORY = "expense-quick";
const FOLLOW_CATEGORY = "expense-quick-2"; // "what was it for?" after just an amount
const NOTE_ID = "kz-expense-quick";
const ON_KEY = "kz_expense_quick_on";
const DONE_KEY = "kz_expense_quick_last";

export const quickAddSupported = Platform.OS === "android";

export async function isQuickAddOn() {
  try { return (await SecureStore.getItemAsync(ON_KEY)) === "1"; } catch { return false; }
}

/** Puts the notification in the notification bar (again). Returns false if notifications aren't allowed. */
export async function showQuickAdd(): Promise<boolean> {
  if (!quickAddSupported) return false;
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return false;
  await Notifications.setNotificationChannelAsync("quick-add", { name: "Quick add expense", importance: Notifications.AndroidImportance.LOW, sound: null, vibrationPattern: null, showBadge: false });
  // Follow-up prompts and confirmations drop down from the top of the screen (high importance), the resting one stays quiet.
  await Notifications.setNotificationChannelAsync("quick-add-alerts", { name: "Quick add prompts", importance: Notifications.AndroidImportance.HIGH, sound: null, showBadge: false });
  await Notifications.setNotificationCategoryAsync(QUICK_CATEGORY, [
    { identifier: "add", buttonTitle: "Add expense", textInput: { submitButtonTitle: "Save", placeholder: "250 food lunch" }, options: { opensAppToForeground: false } },
  ]);
  await Notifications.setNotificationCategoryAsync(FOLLOW_CATEGORY, [
    { identifier: "add", buttonTitle: "Answer", textInput: { submitButtonTitle: "Save", placeholder: "lunch, uber, groceries..." }, options: { opensAppToForeground: false } },
  ]);
  await Notifications.dismissNotificationAsync(NOTE_ID).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier: NOTE_ID,
    content: {
      title: "Add an expense", body: "Type the amount, category and name, like 250 food lunch",
      categoryIdentifier: QUICK_CATEGORY, sticky: true, autoDismiss: false, data: { screen: "/expense-add", quickAdd: "1" },
    },
    trigger: { channelId: "quick-add" },
  });
  return true;
}

export async function setQuickAdd(on: boolean): Promise<boolean> {
  if (!quickAddSupported) return false;
  if (on) {
    const ok = await showQuickAdd();
    if (ok) await SecureStore.setItemAsync(ON_KEY, "1");
    return ok;
  }
  await SecureStore.deleteItemAsync(ON_KEY).catch(() => undefined);
  await Notifications.dismissNotificationAsync(NOTE_ID).catch(() => undefined);
  return false;
}

/** Brings the notification back after a restart, if the user had it on. */
export async function restoreQuickAdd() {
  if (quickAddSupported && (await isQuickAddOn())) await showQuickAdd().catch(() => undefined);
}

export async function hideQuickAdd() {
  if (quickAddSupported) await Notifications.dismissNotificationAsync(NOTE_ID).catch(() => undefined);
}

const dataOf = (r: Notifications.NotificationResponse) => (r.notification.request.content.data ?? {}) as Record<string, unknown>;
const isQuickReply = (r: Notifications.NotificationResponse) =>
  r.actionIdentifier === "add" && ([QUICK_CATEGORY, FOLLOW_CATEGORY].includes(r.notification.request.content.categoryIdentifier ?? "") || dataOf(r).quickAdd === "1" || !!dataOf(r).pendingAmount);

/** Just a number, like "250" or "₹1,200": we ask what it was for, right there in the notification. */
const ONLY_AMOUNT = /^\s*(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?\s*$/i;

const pop = (title: string, body: string, extra: Partial<Notifications.NotificationContentInput> = {}) =>
  Notifications.scheduleNotificationAsync({ content: { title, body, data: { screen: "/expenses" }, ...extra }, trigger: { channelId: "quick-add-alerts" } }).catch(() => undefined);

/**
 * Saves the text typed into the notification. Returns true if this response was a quick-add reply (handled here).
 * The same reply is never saved twice, even if Android hands it over again when the app next opens.
 */
export async function handleQuickReply(r: Notifications.NotificationResponse): Promise<boolean> {
  if (!isQuickReply(r)) return false;
  const text = (r.userText ?? "").trim();
  const key = `${r.notification.date}:${text}`;
  try { if ((await SecureStore.getItemAsync(DONE_KEY)) === key) return true; await SecureStore.setItemAsync(DONE_KEY, key); } catch { /* best effort */ }
  const pending = typeof dataOf(r).pendingAmount === "string" ? (dataOf(r).pendingAmount as string) : null;
  await showQuickAdd().catch(() => undefined); // reset the resting text box

  if (!text) { await pop("Nothing saved", "Type the amount first, like 250 food lunch"); return true; }
  // Step 1 with only an amount: ask for the rest in a pop-down notification, still without opening the app.
  if (!pending && ONLY_AMOUNT.test(text)) {
    const amount = text.replace(/[^\d.]/g, "");
    await pop(`₹${Number(amount).toLocaleString("en-IN")}: what was it for?`, "Type the category or name, like lunch, uber or groceries", {
      categoryIdentifier: FOLLOW_CATEGORY, data: { pendingAmount: amount }, autoDismiss: true,
    });
    return true;
  }
  try {
    const e = await post<Expense>("/expenses/quick", { text: pending ? `${pending} ${text}` : text, source: "notification" });
    await pop(`Saved ₹${e.amount.toLocaleString("en-IN")}`, `${e.label}${e.note ? ` · ${e.note}` : ""}`);
  } catch (err) {
    await pop("Couldn't save that expense", err instanceof Error ? err.message : "Try again");
  }
  return true;
}
