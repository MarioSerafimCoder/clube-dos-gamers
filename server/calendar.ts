import { z } from "zod";
import { id } from "../shared/contracts";
import type { CalendarItem } from "../shared/calendar";
import { admin, body, fail, me, router, stmt } from "./core";

export const calendar = router();
const form = z.strictObject({
  title: z.string().trim().min(1).max(100), starts: id, ends: id,
  note: z.string().trim().max(600),
}).refine((event) => event.ends > event.starts && event.ends - event.starts <= 7 * 86400);
const calendarRange = z.object({
  year: z.coerce.number().int().min(1970).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});
function occurrence(year: number, month: number, day: string) {
  if (!/^\d{2}$/.test(day)) return null;
  const value = Date.UTC(year, month - 1, Number(day), 3) / 1000;
  return new Date(value * 1000).getUTCMonth() + 1 === month ? value : null;
}

calendar.get("/calendar", async (c) => {
  const { year, month } = calendarRange.parse(c.req.query());
  const key = year + "-" + String(month).padStart(2, "0");
  const from = Date.UTC(year, month - 1, 1, 3) / 1000;
  const to = Date.UTC(year, month, 1, 3) / 1000;
  const [timed, cycle, anniversaries] = await c.env.DB.batch([
    stmt(c, `SELECT 'meeting-'||id id,title,'meeting' kind,starts,NULL ends,'#/encontro/'||id href,NULL note
      FROM meetings WHERE starts>=?1 AND starts<?2 AND phase NOT IN ('cancelled','postponed')
      UNION ALL SELECT 'poll-start-'||id,'Início: '||title,'poll',opens,NULL,'#/jogos/votacoes',NULL
      FROM polls WHERE opens>=?1 AND opens<?2
      UNION ALL SELECT 'poll-end-'||id,'Prazo: '||title,'poll',closes,NULL,'#/jogos/votacoes',NULL
      FROM polls WHERE closes>=?1 AND closes<?2
      UNION ALL SELECT 'event-'||id,title,'special',starts,ends,NULL,note FROM calendar_events
      WHERE starts>=?1 AND starts<?2 ORDER BY starts LIMIT 140`, from, to),
    stmt(c, `SELECT 'cycle-'||c.id id,g.title FROM cycles c JOIN games g ON g.id=c.game WHERE c.month=?`, key),
    stmt(c, `SELECT 'birthday-'||m.id id,u.name title,'birthday' kind,substr(json_extract(m.profile,'$.birthday'),9,2) day,NULL href
      FROM calendar_birthdays b JOIN members m ON m.id=b.member AND m.status='active' JOIN user u ON u.id=m.id
      WHERE b.enabled=1 AND substr(json_extract(m.profile,'$.birthday'),6,2)=?1
      UNION ALL SELECT 'release-'||g.id,g.title,'release',substr(json_extract(g.details,'$.release'),9,2),'#/jogo/'||g.id
      FROM games g JOIN game_sources s ON s.game=g.id AND s.provider='igdb'
      WHERE json_extract(g.details,'$.release') GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
      AND substr(json_extract(g.details,'$.release'),6,2)=?1 ORDER BY day LIMIT 100`, key.slice(5)),
  ]);
  const cycles = (cycle.results as Pick<CalendarItem, "id" | "title">[]).map((item): CalendarItem => ({
    ...item, kind: "cycle", starts: from, allDay: key + "-01", href: "#/ciclo/" + item.id.slice(6),
  }));
  const yearly = (anniversaries.results as
    (Pick<CalendarItem, "id" | "title" | "href" | "kind"> & { day: string })[]).flatMap((item) => {
    const starts = occurrence(year, month, item.day);
    return starts === null ? [] : [{
      id: item.id + "-" + year, title: item.title, kind: item.kind, href: item.href,
      starts, allDay: key + "-" + item.day,
    } satisfies CalendarItem];
  });
  return c.json({ items: [...timed.results as CalendarItem[], ...cycles, ...yearly]
    .sort((a, b) => a.starts - b.starts || a.id.localeCompare(b.id)) });
});

calendar.get("/calendar/preferences", async (c) => {
  const enabled = await stmt(c, "SELECT enabled FROM calendar_birthdays WHERE member=?", me(c)).first<number>("enabled");
  return c.json({ birthday: enabled === 1 });
});
calendar.put("/calendar/preferences", async (c) => {
  const { birthday } = await body(c, z.strictObject({ birthday: z.boolean() }));
  await stmt(c, "INSERT INTO calendar_birthdays(member,enabled) VALUES(?,?) ON CONFLICT(member) DO UPDATE SET enabled=excluded.enabled",
    me(c), +birthday).run();
  return c.json({ birthday });
});
calendar.post("/admin/calendar", async (c) => {
  admin(c);
  const event = await body(c, form);
  const result = await stmt(c, "INSERT INTO calendar_events(title,starts,ends,note,owner) VALUES(?,?,?,?,?) RETURNING id",
    event.title, event.starts, event.ends, event.note, me(c)).first();
  return c.json(result, 201);
});
calendar.delete("/admin/calendar/:id", async (c) => {
  admin(c);
  const result = await stmt(c, "DELETE FROM calendar_events WHERE id=? RETURNING id", c.req.param("id")).first();
  if (!result) fail(404, "Evento ausente");
  return c.json(result);
});
