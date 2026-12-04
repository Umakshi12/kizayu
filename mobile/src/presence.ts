import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { get } from "./api";
import { getSocket } from "./realtime";

/** Who in your circles is online right now. Starts from the server's list, then follows live changes. */
export function usePresence(): Set<string> {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["presence"], queryFn: () => get<{ online: string[] }>("/presence"), refetchInterval: 60_000 });
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const on = (p: { userId: string; online: boolean }) => qc.setQueryData<{ online: string[] }>(["presence"], old => {
      const set = new Set(old?.online ?? []);
      if (p.online) set.add(p.userId); else set.delete(p.userId);
      return { online: [...set] };
    });
    socket.on("presence", on);
    return () => { socket.off("presence", on); };
  }, [qc]);
  return new Set(q.data?.online ?? []);
}
