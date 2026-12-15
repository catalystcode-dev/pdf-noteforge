/** The app's name on this computer. It answers under no other one. */
export const APP_HOST = "127.0.0.1";

/** "localhost:3100" as "localhost". */
export const hostName = (host: string | null) => host?.replace(/:\d+$/, "").toLowerCase() ?? "";
