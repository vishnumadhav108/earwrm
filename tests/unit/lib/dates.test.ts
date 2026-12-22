import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localDate } from "@/lib/dates";
import { demoData } from "@/lib/demo";

describe("localDate", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("keeps an 11pm log in Chicago on the same day, though UTC is already tomorrow", () => {
    vi.stubEnv("TZ", "America/Chicago");
    vi.setSystemTime(new Date("2026-12-23T05:00:00Z"));
    expect(new Date().toISOString().slice(0, 10)).toBe("2026-12-23");
    expect(localDate()).toBe("2026-12-22");
  });

  it("uses the next day in a zone ahead of UTC, across a year end", () => {
    vi.stubEnv("TZ", "Pacific/Auckland");
    expect(localDate(new Date("2026-12-31T12:00:00Z"))).toBe("2027-01-01");
  });

  it("dates the demo diary the same way, so a new demo entry sorts first", () => {
    vi.stubEnv("TZ", "America/Chicago");
    vi.setSystemTime(new Date("2026-12-23T05:00:00Z"));
    expect(demoData().entries[0].date).toBe("2026-12-22");
  });
});
