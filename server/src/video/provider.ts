import crypto from "node:crypto";

/**
 * Video calling is delegated to an external provider. Jitsi Meet (public, link-based, no API key) is the real default.
 * Rooms are public-by-URL: anyone holding the link can join, so links are only shown to participants.
 * To add Zoom/Google Meet/Daily, implement VideoProvider and register it below.
 */
export interface VideoProvider { id: string; createMeeting(): Promise<{ joinUrl: string }>; }

export const jitsiProvider: VideoProvider = {
  id: "jitsi",
  async createMeeting() { return { joinUrl: `https://meet.jit.si/FitTrack-${crypto.randomBytes(9).toString("base64url")}` }; },
};
export const providers: Record<string, VideoProvider> = { jitsi: jitsiProvider };
