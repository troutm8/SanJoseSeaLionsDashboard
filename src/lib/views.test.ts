import { describe, expect, it } from "vitest";
import { broadcastNames } from "./views";

const b = (name: string, kind: string) => ({ name, kind, url: null, logoUrl: null });

describe("broadcastNames", () => {
  it("lists each network once and marks French-only ones", () => {
    expect(broadcastNames([b("TSN", "home_video"), b("RDS", "home_video_fr")])).toEqual(["TSN", "RDS (French)"]);
    expect(broadcastNames([b("Ion", "home_video"), b("Ion", "home_video_fr"), b("Ion", "home_webcast")])).toEqual(["Ion"]);
    expect(broadcastNames([])).toEqual([]);
    expect(broadcastNames(null)).toEqual([]);
  });
});
