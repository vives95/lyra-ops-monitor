import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";
import speakeasy from "speakeasy";
import { createApp } from "../server.js";
import { _resetAuthStateForTests } from "../src/services/apiRoutes.js";
import { resolveSafeScriptPath } from "../src/services/scriptsService.js";

const TEST_SECRET = "JBSWY3DPEHPK3PXP";

describe("Lyra System Monitor API security & routing", () => {
  beforeEach(() => {
    process.env.NODE_ENV = "test";
    process.env.LYRA_MFA_SECRET = TEST_SECRET;
    _resetAuthStateForTests();
  });

  it("exposes /api/health without authentication", async () => {
    const app = await createApp();
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("rejects unauthenticated access to protected endpoints", async () => {
    const app = await createApp();
    const res = await request(app).get("/api/status");
    expect(res.status).toBe(401);
  });

  it("issues cryptographically random session tokens on valid TOTP and rate-limits failures", async () => {
    const app = await createApp();
    const validCode = speakeasy.totp({ secret: TEST_SECRET, encoding: "base32" });

    const ok = await request(app).post("/api/auth/verify").send({ code: validCode });
    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.token).toMatch(/^[a-f0-9]{64}$/);

    for (let i = 0; i < 5; i++) {
      const bad = await request(app).post("/api/auth/verify").send({ code: "000000" });
      expect(bad.status).toBe(401);
    }
    const locked = await request(app).post("/api/auth/verify").send({ code: "000000" });
    expect(locked.status).toBe(429);
  });

  it("blocks shell injection and non-allowlisted scripts in /api/maintain", async () => {
    const app = await createApp();
    const validCode = speakeasy.totp({ secret: TEST_SECRET, encoding: "base32" });
    const auth = await request(app).post("/api/auth/verify").send({ code: validCode });

    const injected = await request(app)
      .post("/api/maintain")
      .set("Authorization", auth.body.token)
      .send({ script: "monitor; cat /etc/passwd" });
    expect(injected.status).toBe(400);
  });

  it("rejects path traversal in script management", () => {
    expect(() => resolveSafeScriptPath("../../etc/passwd")).toThrow();
    expect(() => resolveSafeScriptPath("foo;rm -rf /")).toThrow();
    expect(resolveSafeScriptPath("monitor.sh")).toMatch(/scripts\/monitor\.sh$/);
  });
});
