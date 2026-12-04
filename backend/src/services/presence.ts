const connections = new Map<string, number>();

/** Is this person connected to the app right now (on any device)? */
export const isOnline = (userId: string) => (connections.get(userId) ?? 0) > 0;
/** A device connected. True if it was their first, so they just came online. */
export const connected = (userId: string) => { const n = (connections.get(userId) ?? 0) + 1; connections.set(userId, n); return n === 1; };
/** A device left. True if it was their last, so they just went offline. */
export const disconnected = (userId: string) => { const n = (connections.get(userId) ?? 1) - 1; if (n <= 0) { connections.delete(userId); return true; } connections.set(userId, n); return false; };
