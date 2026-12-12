import type { Conversation } from "./operations";
export function unreadCount(
  thread: Conversation,
  userId: string,
  readCount: number,
) {
  return thread.messages
    .slice(Math.max(0, readCount))
    .filter((m) => m.sender !== userId).length;
}
