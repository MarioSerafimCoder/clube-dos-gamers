export type MeetingPhase = "historical" | "planning" | "scheduled" | "in_progress" | "completed" | "postponed" | "cancelled";
export type CyclePhase = "playing" | "awaiting_meeting" | "meeting" | "verdict" | "awaiting_close" | "closed";

export type MeetingSync = {
  phase: MeetingPhase;
  cyclePhase: CyclePhase | null;
  attendance: number;
  scoreRevision: number | null;
  scorePublished: number | null;
  poll: "waiting" | "live" | "closed-in-person" | null;
  startIn: number | null;
};
