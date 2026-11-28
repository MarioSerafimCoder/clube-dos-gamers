import assert from "node:assert/strict";
import test from "node:test";
import { calendarIcs } from "../shared/calendar.ts";

test("Arquivo de calendário escapa texto, usa dia civil e exclui detalhes privados", () => {
  const result = calendarIcs({ id: "meeting-1", title: "Clube, domingo;\nEdição",
    kind: "meeting", starts: 1780000000, allDay: "2026-11-29", note: "Endereço particular",
  }, 1780000000.123);
  assert.match(result, /SUMMARY:Clube\\, domingo\\;\\nEdição\r\n/);
  assert.match(result, /DTSTART;VALUE=DATE:20261129/);
  assert.match(result, /DTSTAMP:\d{8}T\d{6}Z/);
  assert.doesNotMatch(result, /Endereço particular|\d\.123Z/);
});
