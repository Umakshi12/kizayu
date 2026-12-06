import { Linking } from "react-native";
import { showAlert } from "./alert";
import * as ImagePicker from "expo-image-picker";
import { post, UPLOAD_TIMEOUT_MS } from "./api";

// Phone cameras now take 12 to 200 megapixel photos. Sent as they are, they go over the server's 8 MB limit or run the phone out
// of memory. Every photo is shrunk on the phone first: longest side at most 1600 px, JPEG at 75%, usually 200 to 600 KB.
const MAX_SIDE = 1600;
type Manip = typeof import("expo-image-manipulator");
// The resizer is a native module, so app builds made before it was added don't have it. Those builds fall back to the
// picker's own compression (lower quality) instead of crashing.
const manip: Manip | null = (() => { try { return require("expo-image-manipulator") as Manip; } catch { return null; } })();

type Picked = { uri: string; width: number; height: number; base64?: string | null };

async function shrink(a: Picked): Promise<string | null> {
  if (manip) {
    try {
      const long = Math.max(a.width || 0, a.height || 0);
      const ctx = manip.ImageManipulator.manipulate(a.uri);
      if (long > MAX_SIDE) ctx.resize(a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
      const img = await ctx.renderAsync();
      const out = await img.saveAsync({ compress: 0.75, format: manip.SaveFormat.JPEG, base64: true });
      if (out.base64) return out.base64;
    } catch { /* fall back to the picker's copy below */ }
  }
  return a.base64 ?? null;
}

async function launch(source: "camera" | "library", allowsEditing: boolean) {
  // With the resizer we don't ask the picker for base64 (a full-size base64 copy is what runs phones out of memory).
  const opts = { quality: manip ? 0.9 : 0.5, base64: !manip, allowsEditing };
  const res = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  return res.canceled ? null : res.assets[0] ?? null;
}

const TOO_BIG = 7.5 * 1024 * 1024; // base64 length the server still accepts (8 MB of image)

/** Capture or pick an image, upload it, and return its public URL (or null if cancelled). */
export async function pickAndUpload(source: "camera" | "library"): Promise<string | null> {
  const perm = source === "camera"
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    showAlert(
      source === "camera" ? "Camera access needed" : "Photo access needed",
      "Please allow access in Settings to continue.",
      [{ text: "Cancel", style: "cancel" }, { text: "Open Settings", onPress: () => Linking.openSettings() }],
    );
    return null;
  }
  const a = await launch(source, false);
  if (!a) return null;
  const data = await shrink(a);
  if (!data) throw new Error("Couldn't read that photo. Try another one.");
  if (data.length > TOO_BIG * 4 / 3) throw new Error("That photo is too large to send. Try another one, or update the app.");
  const r = await post<{ url: string }>("/uploads", { data, ext: "jpg" }, UPLOAD_TIMEOUT_MS);
  return r.url;
}

/** Take or pick a photo and return it as base64 without uploading it (used to read a bill). */
export async function pickPhotoBase64(source: "camera" | "library"): Promise<string | null> {
  const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    showAlert(source === "camera" ? "Camera access needed" : "Photo access needed", "Please allow access in Settings to continue.",
      [{ text: "Cancel", style: "cancel" }, { text: "Open Settings", onPress: () => Linking.openSettings() }]);
    return null;
  }
  const a = await launch(source, true);
  return a ? shrink(a) : null;
}
