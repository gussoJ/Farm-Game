// Every gameplay and networking number lives here. Starting values, meant to be tuned.

// --- Simulation ---
/** Server simulation steps per second. Snapshots go out at the same rate. */
export const TICK_HZ = 20;

// --- Players ---
/** Two players share a farm. The slot also decides the outfit color. */
export const PLAYER_SLOTS = [0, 1] as const;
/** Walking speed in meters per second. */
export const PLAYER_SPEED = 4.5;
/** Where each slot appears on joining, in meters left or right of the farm center. */
export const SPAWN_X = [-1.5, 1.5] as const;

// --- Farm ---
/** Distance in meters from the farm center to each edge. */
export const FARM_HALF_SIZE = 12;

// --- Network ---
/** Milliseconds between heartbeats. Incoming messages count against the free plan, so never below 5000. */
export const HEARTBEAT_MS = 5000;
/** First wait before reconnecting, in milliseconds. Doubles on each failure. */
export const RECONNECT_MIN_MS = 500;
/** Longest wait between reconnect attempts, in milliseconds. */
export const RECONNECT_MAX_MS = 30_000;
/** How long a connection must last, in milliseconds, before the reconnect wait starts over. */
export const STABLE_CONNECTION_MS = 10_000;
/** Milliseconds without any message before a player counts as gone. Browsers slow hidden tabs to one timer a minute, so stay above 60000. */
export const SILENT_LIMIT_MS = 75_000;
/** Milliseconds without moving before a player is disconnected. One open farm uses most of the free plan's daily running time, so a forgotten tab must not hold it open. */
export const IDLE_LIMIT_MS = 10 * 60_000;
/** Messages per second before a connection is cut off. Normal play stays well under this. */
export const MAX_MESSAGES_PER_SECOND = 40;
/** Longest client message the server will parse, in characters. */
export const MAX_MESSAGE_LENGTH = 256;
