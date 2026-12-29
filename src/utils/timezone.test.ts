import { describe, it, expect } from "vitest";
import { localDays } from "./timezone";

describe("localDays", () => {
  it("picks the day it is in the viewer's timezone", () => {
    const date = Date.UTC(2026, 0, 15, 20);
    const [laDate] = localDays(date, 1, { timeZone: "America/Los_Angeles" });
    const [tokyoDate] = localDays(date, 1, { timeZone: "Asia/Tokyo" });
    expect(laDate.dateLabel).toBe("January 15");
    expect(laDate.name).toBe("Thursday");
    expect(laDate.start).toBe(
      Math.floor(new Date("2026-01-15T00:00:00-08:00").getTime() / 1000),
    );
    expect(laDate.end).toBe(
      Math.floor(new Date("2026-01-16T00:00:00-08:00").getTime() / 1000),
    );
    expect(tokyoDate.dateLabel).toBe("January 16");
    expect(tokyoDate.name).toBe("Friday");
    expect(tokyoDate.start).toBe(
      Math.floor(new Date("2026-01-16T00:00:00+09:00").getTime() / 1000),
    );
    expect(tokyoDate.end).toBe(
      Math.floor(new Date("2026-01-17T00:00:00+09:00").getTime() / 1000),
    );
  });

  it("makes the day 23 hours when clocks go forward", () => {
    const date = Date.UTC(2026, 2, 8, 20);
    const [laDate] = localDays(date, 1, { timeZone: "America/Los_Angeles" });
    expect(laDate.end - laDate.start).toBe(60 * 60 * 23);
  });

  it("makes the day 25 hours when clocks go back", () => {
    const date = Date.UTC(2026, 10, 1, 20);
    const [laDate] = localDays(date, 1, { timeZone: "America/Los_Angeles" });
    expect(laDate.end - laDate.start).toBe(60 * 60 * 25);
  });
});
