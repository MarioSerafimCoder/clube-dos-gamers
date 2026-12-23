import { useEffect, useRef, useState } from "react";
import { exclusiveForeground } from "./foreground-refresh";
import { useSession } from "./context";
import type { MeetingSync } from "../shared/meeting-sync";
import { ApiError, api, invalidateQueries, membershipLost, type MeetingFull } from "./api";

export function refreshMeeting(meeting: Pick<MeetingFull, "id" | "cycle">) {
  const key = "/meetings/" + meeting.id;
  invalidateQueries(key, key + "/lobby", "/meetings", "/verdicts/" + meeting.id,
    "/cycles/" + meeting.cycle, "/club/month", "/cycles/open", "/hall", "/official/");
}

export function useMeetingSync(meeting: MeetingFull | undefined) {
  const { member } = useSession();
  const [connection, setConnection] = useState<{ status: string; last?: number }>({status: "Aguardando sincronização"});
  const latest = useRef(meeting);
  latest.current = meeting;
  const id = meeting?.id;
  const enabled = Boolean(meeting?.sync?.poll || meeting?.sync?.startIn);

  useEffect(() => {
    const initial = latest.current;
    if (!id || !enabled || !initial?.sync) return;
    const key = "/meetings/" + id;
    const cycle = initial.cycle;
    let current = initial.sync;
    let failures = 0;
    let stopped = false;
    let timer: number | undefined;
    let request: AbortController | undefined;
    let resume = false;
    const visible = () => !document.hidden && navigator.onLine;
    const interval = () => {
      if (current.poll === "live") return 12_000;
      return current.poll === "closed-in-person" ? 60_000 : 20_000;
    };
    const scheduledOpening = (value: MeetingSync) => value.startIn === null ? null : Date.now() + value.startIn * 1_000 + 250;
    let opening = scheduledOpening(current);
    const baseDelay = () => current.poll
      ? interval() + Math.random() * 1_000
      : opening === null ? null : Math.max(0, opening - Date.now());

    function schedule(delay: number | null) {
      window.clearTimeout(timer);
      if (delay !== null && !stopped && visible())
        timer = window.setTimeout(poll, Math.min(delay, 2_147_483_647));
    }

    async function poll() {
      if (stopped || !visible() || request) return;
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort("timeout"), 8_000);
      try {
        const next = await exclusiveForeground(member.id + ":" + key,
          () => api<MeetingSync>(key + "/sync", "GET", undefined, controller.signal));
        if (!next) return;
        if (stopped || controller.signal.aborted) return;
        const loaded = latest.current?.sync ?? current;
        const meetingChanged = loaded.phase !== next.phase || loaded.attendance !== next.attendance
          || loaded.scorePublished !== next.scorePublished || loaded.cyclePhase !== next.cyclePhase;
        const scoreChanged = current.scoreRevision !== next.scoreRevision || current.cyclePhase !== next.cyclePhase;
        const recovering = failures > 0;
        failures = 0;
        setConnection({status:"Conectado",last:Date.now()});
        if (meetingChanged || scoreChanged || recovering) {
          if (meetingChanged || recovering) invalidateQueries(key);
          invalidateQueries(key + "/lobby");
          if (current.scorePublished !== next.scorePublished || current.cyclePhase !== next.cyclePhase)
            invalidateQueries("/verdicts/" + id, "/hall", "/official/", "/club/month",
              "/cycles/open", "/cycles/" + cycle);
        }
        current = next;
        opening = scheduledOpening(next);
      } catch (error) {
        if (stopped || (controller.signal.aborted && controller.signal.reason !== "timeout")) return;
        if (membershipLost(error)) {
          stopped = true;
          return;
        }
        if (error instanceof ApiError && error.status === 404) {
          stopped = true;
          return;
        }
        failures += 1;
        setConnection(previous => ({...previous,status: error instanceof ApiError && error.status === 503 ? "Sincronização temporariamente indisponível" : "Reconectando…"}));
        if (error instanceof ApiError && error.status === 429) failures = Math.max(4, failures);
      } finally {
        window.clearTimeout(timeout);
        request = undefined;
        const delay = resume ? 0 : failures
          ? Math.min(120_000, interval() * 2 ** failures) + Math.random() * 1_000
          : baseDelay();
        resume = false;
        schedule(delay);
      }
    }

    function restore() {
      window.clearTimeout(timer);
      if (!visible()) {
        if (!navigator.onLine) setConnection(previous => ({...previous,status:"Sem conexão"}));
        request?.abort();
      } else if (request) {
        resume = request.signal.aborted;
      } else {
        schedule(current.poll ? 0 : baseDelay());
      }
    }

    // A newly opened page already has a snapshot. Add jitter for members on the same network.
    schedule(baseDelay());
    document.addEventListener("visibilitychange", restore);
    window.addEventListener("online", restore);
    window.addEventListener("offline", restore);
    return () => {
      stopped = true;
      request?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", restore);
      window.removeEventListener("online", restore);
      window.removeEventListener("offline", restore);
    };
  }, [id, enabled, meeting?.starts, member.id]);
  return enabled ? connection : {status:"Atualização manual disponível",last:connection.last};
}
