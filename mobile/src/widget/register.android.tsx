import { registerWidgetTaskHandler, requestWidgetUpdate, type WidgetTaskHandlerProps } from "react-native-android-widget";
import { TodayWidget } from "./TodayWidget";
import { loadWidgetData } from "./widgetData";

export const WIDGET_NAME = "KizayuToday";

/** Android calls this when the widget is added, resized, due for a refresh, or tapped. */
async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  if (props.widgetInfo.widgetName !== WIDGET_NAME || props.widgetAction === "WIDGET_DELETED") return;
  if (props.widgetAction === "WIDGET_CLICK") return; // taps open the app or a screen by themselves
  props.renderWidget(<TodayWidget data={await loadWidgetData()} />);
}

export function registerWidget() {
  registerWidgetTaskHandler(widgetTaskHandler);
}

/** Redraw the widget with fresh data (called when the app opens and after changes). Does nothing if it isn't placed. */
export async function refreshWidget() {
  try {
    const data = await loadWidgetData();
    await requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => <TodayWidget data={data} /> });
  } catch { /* no widget on the home screen, or not supported */ }
}
