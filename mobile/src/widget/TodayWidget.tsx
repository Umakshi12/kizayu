import { FlexWidget, TextWidget } from "react-native-android-widget";

// The Android home screen widget: next things for today, the Brain Gym streak and this week's spending.
// Widgets are drawn from a simple description (no normal app screens), so only basic boxes and text are used here.

export type WidgetItem = { time: string; title: string; urgent: boolean; href: string };
export type WidgetData = { signedIn: boolean; items: WidgetItem[]; more: number; streak: number; weekSpend: string | null; error?: boolean };

const BG = "#0A0D12", CARD = "#141B24", CYAN = "#00D4FF", TEXT = "#E8EEF3", MUTED = "#8FA3B3", RED = "#FF6B86";

export function TodayWidget({ data }: { data: WidgetData }) {
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ height: "match_parent", width: "match_parent", backgroundColor: BG, borderRadius: 24, padding: 14, flexDirection: "column" }}>
      <FlexWidget style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", width: "match_parent" }}>
        <TextWidget text="Kizayu · Today" style={{ fontSize: 15, color: CYAN, fontWeight: "700" }} />
        {data.signedIn && data.streak > 0 ? <TextWidget text={`${data.streak} day streak`} style={{ fontSize: 12, color: MUTED }} /> : <TextWidget text="" style={{ fontSize: 1 }} />}
      </FlexWidget>

      <FlexWidget style={{ flexDirection: "column", width: "match_parent", marginTop: 8, flexGap: 6 }}>
        {!data.signedIn ? (
          <TextWidget text="Open Kizayu and sign in to see your day here." style={{ fontSize: 13, color: TEXT }} />
        ) : data.error ? (
          <TextWidget text="Couldn't update. Tap to open Kizayu." style={{ fontSize: 13, color: MUTED }} />
        ) : !data.items.length ? (
          <TextWidget text="Nothing scheduled today." style={{ fontSize: 13, color: TEXT }} />
        ) : (
          data.items.slice(0, 3).map((it, i) => (
            <FlexWidget key={i} clickAction="OPEN_URI" clickActionData={{ uri: `kizayu:/${it.href}` }}
              style={{ flexDirection: "row", alignItems: "center", width: "match_parent", backgroundColor: CARD, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7 }}>
              <TextWidget text={it.time} style={{ fontSize: 12, color: it.urgent ? RED : MUTED, fontWeight: "700" }} />
              <TextWidget text={`  ${it.title}`} truncate="END" maxLines={1} style={{ fontSize: 13, color: TEXT, fontWeight: "600" }} />
            </FlexWidget>
          ))
        )}
      </FlexWidget>

      {data.signedIn && (data.more > 0 || data.weekSpend) ? (
        <FlexWidget style={{ flexDirection: "row", justifyContent: "space-between", width: "match_parent", marginTop: 8 }}>
          <TextWidget text={data.more > 0 ? `+${data.more} more` : ""} style={{ fontSize: 12, color: MUTED }} />
          {data.weekSpend ? (
            <TextWidget text={`Spent this week ${data.weekSpend}`} clickAction="OPEN_URI" clickActionData={{ uri: "kizayu://expenses" }} style={{ fontSize: 12, color: CYAN }} />
          ) : <TextWidget text="" style={{ fontSize: 1 }} />}
        </FlexWidget>
      ) : <TextWidget text="" style={{ fontSize: 1 }} />}
    </FlexWidget>
  );
}
