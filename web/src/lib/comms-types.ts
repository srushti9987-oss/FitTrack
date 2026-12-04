export interface Conversation { id: number; other: { id: number; name: string }; unreadCount: number; canSend: boolean; lastMessage: { body: string; at: string; mine: boolean } | null }
export interface Message { id: number; senderId: number; body: string; createdAt: string; read: boolean; pending?: boolean; failed?: boolean }
export interface SessionView {
  id: number; title: string; startsAt: string; durationMin: number; status: "SCHEDULED" | "COMPLETED" | "CANCELLED"; agenda: string; videoProvider: string;
  trainer: { id: number; name: string }; client: { id: number; name: string }; canJoin: boolean; joinUrl: string | null; isTrainer: boolean;
}
export interface Notification { id: number; type: string; title: string; body: string; link: string | null; read: boolean; createdAt: string }
export const timeAgo = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? "now" : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
