export type CalendarItem = {
  id: string; title: string; kind: "meeting" | "poll" | "cycle" | "birthday" | "release" | "special";
  starts: number; ends?: number | null; allDay?: string; href?: string; note?: string;
};
export type CalendarMonth = { items: CalendarItem[]; truncated: { timed: boolean; birthdays: boolean; releases: boolean } };
export const calendarLabels = {
  meeting: "Encontros", poll: "Votações", cycle: "Jogo do mês",
  birthday: "Aniversários de integrantes", release: "Aniversários de jogos", special: "Eventos especiais",
};
const escapeText = (text: string) => text.replace(/\\/g, "\\\\").replace(/\r?\n|\r/g, "\\n")
  .replace(/,/g, "\\,").replace(/;/g, "\\;");
const utc = (time: number) => new Date(Math.floor(time) * 1000).toISOString().replace(/[-:]|\.000/g, "");
export function calendarIcs(item: CalendarItem, now = Date.now() / 1000) {
  const startDate = item.allDay?.replace(/-/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clube dos Gamers//Agenda//PT-BR", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT", "UID:" + item.id.replace(/[^a-zA-Z0-9-]/g, "") + "@clubedosgamers",
    "DTSTAMP:" + utc(now), "SUMMARY:" + escapeText(item.title),
    startDate ? "DTSTART;VALUE=DATE:" + startDate : "DTSTART:" + utc(item.starts),
    ...(!startDate && item.ends ? ["DTEND:" + utc(item.ends)] : []), "END:VEVENT", "END:VCALENDAR",
  ];
  const encoder = new TextEncoder();
  return lines.flatMap((line) => {
    const result: string[] = [];
    let segment = "";
    let length = 0;
    for (const character of line) {
      const size = encoder.encode(character).length;
      if (length + size > 75) {
        result.push(segment); segment = " "; length = 1;
      }
      segment += character; length += size;
    }
    return [...result, segment];
  }).join("\r\n") + "\r\n";
}
