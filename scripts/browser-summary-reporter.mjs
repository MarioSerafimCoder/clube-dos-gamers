import { writeFileSync } from "node:fs";

export function browserCounts(tests) {
  const counts = { testes: tests.length, primeira: 0, aposReteste: 0, falhas: 0, ignorados: 0, tentativas: 0 };
  for (const test of tests) {
    const results = test.results ?? [];
    counts.tentativas += results.length;
    const outcome = test.outcome();
    if (outcome === "skipped") counts.ignorados++;
    else if (outcome === "flaky") counts.aposReteste++;
    else if (outcome === "expected") counts.primeira++;
    else counts.falhas++;
  }
  return counts;
}

export default class BrowserSummaryReporter {
  onBegin(_config, suite) { this.tests = suite.allTests(); }
  onEnd() {
    if (process.env.CLUB_BROWSER_SUMMARY && this.tests)
      writeFileSync(process.env.CLUB_BROWSER_SUMMARY, JSON.stringify(browserCounts(this.tests)) + "\n");
  }
}
