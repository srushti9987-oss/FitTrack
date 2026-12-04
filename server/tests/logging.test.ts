import { describe, expect, it } from "vitest";
import { logSerializers } from "../src/app";
import { config } from "../src/config";

describe("request logging never records secrets", () => {
  it("drops cookies, Authorization and query strings", () => {
    const out = JSON.stringify(logSerializers.req({ id: "1", method: "GET", url: "/api/auth/google/callback?code=SECRETCODE&state=SECRETSTATE", headers: { cookie: "ft_token=SECRETJWT", authorization: "Bearer SECRET" } } as never));
    for (const s of ["SECRETCODE", "SECRETSTATE", "SECRETJWT", "SECRET", "cookie", "authorization"]) expect(out).not.toContain(s);
    expect(JSON.parse(out)).toMatchObject({ method: "GET", url: "/api/auth/google/callback" });
  });
  it("logs only the status of responses (no Set-Cookie)", () => {
    expect(logSerializers.res({ statusCode: 200, headers: { "set-cookie": "ft_token=SECRETJWT" } } as never)).toEqual({ statusCode: 200 });
  });
});

describe("config defaults", () => {
  it("trusts exactly one proxy hop unless told otherwise", () => expect(config.trustProxy).toBe(1));
});
