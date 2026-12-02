// App entry. The Android widget needs its task handler registered before the app's screens load,
// so this file registers it and then hands over to Expo Router as usual.
import "expo-router/entry";
import { registerWidget } from "./src/widget/register";

registerWidget();
