// Integration tests for RedisSessionStore against a real Redis.
// Start one with `docker compose up -d`. Uses REDIS_URL from the environment or .env;
// if no Redis answers, these tests are skipped (so `npm test` still works without Docker).
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { Redis } from "ioredis";
import { afterAll, describe, expect, it } from "vitest";
import { Engine } from "../src/bot/engine.js";
import { newSession, type Outgoing } from "../src/bot/types.js";
import { MemoryCvRepository } from "../src/store/memory-repository.js";
import { RedisSessionStore } from "../src/store/session-store.js";
import type { MessageSender } from "../src/whatsapp/client.js";

if (!process.env.REDIS_URL && existsSync(".env")) process.loadEnvFile(".env");
const url = process.env.REDIS_URL ?? "redis://localhost:6379";

const redis = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1, retryStrategy: () => null });
const available = await redis
  .connect()
  .then(() => redis.ping())
  .then(() => true)
  .catch(() => false);
if (!available) console.warn(`Redis not reachable at ${url}: skipping Redis session store tests (run: docker compose up -d)`);

/** Every test uses fresh ids so runs never clash, and everything they create is removed afterwards. */
const run = randomUUID().slice(0, 8);
const id = (name: string) => `test-${run}-${name}`;

afterAll(async () => {
  if (!available) return;
  const keys = await redis.keys(`*test-${run}-*`);
  if (keys.length) await redis.del(...keys);
  redis.disconnect();
});

describe.skipIf(!available)("RedisSessionStore (real Redis)", () => {
  const store = new RedisSessionStore(redis);

  it("saves a session and reads back exactly the same data", async () => {
    const s = newSession(id("save"));
    s.state = "EDU_SCHOOL";
    s.lang = "zu";
    s.userId = randomUUID();
    s.draft.details = { firstName: "Thabo", surname: "Mokoena", area: "Soweto", email: null };
    s.draft.skills = ["Teamwork", "Cash handling"];
    s.scratch = { refName: "Sipho" };
    await store.save(s);
    expect(await store.get(s.waId)).toEqual(s);
  });

  it("expires a session after 30 days without activity", async () => {
    const s = newSession(id("ttl"));
    await store.save(s);
    const ttl = await redis.ttl(`sess:${s.waId}`);
    expect(ttl).toBeGreaterThan(60 * 60 * 24 * 30 - 60);
    expect(ttl).toBeLessThanOrEqual(60 * 60 * 24 * 30);
  });

  it("returns null for an unknown user and after delete", async () => {
    expect(await store.get(id("nobody"))).toBeNull();
    const s = newSession(id("delete"));
    await store.save(s);
    await store.delete(s.waId);
    expect(await store.get(s.waId)).toBeNull();
  });

  it("markSeen is true only the first time, and remembers for a day", async () => {
    const msgId = id("wamid");
    expect(await store.markSeen(msgId)).toBe(true);
    expect(await store.markSeen(msgId)).toBe(false);
    expect(await redis.ttl(`seen:${msgId}`)).toBeGreaterThan(60 * 60 * 24 - 60);
  });

  it("markSeen lets exactly one of many simultaneous duplicates through", async () => {
    const msgId = id("race");
    const results = await Promise.all(Array.from({ length: 20 }, () => store.markSeen(msgId)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("withLock runs one user's work one at a time, in order", async () => {
    const waId = id("lock");
    const events: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const job = (n: number) =>
      store.withLock(waId, async () => {
        running++;
        maxRunning = Math.max(maxRunning, running);
        events.push(`start ${n}`);
        await new Promise((r) => setTimeout(r, 150));
        events.push(`end ${n}`);
        running--;
        return n;
      });
    const first = job(1);
    await new Promise((r) => setTimeout(r, 20)); // make sure job 1 holds the lock first
    const results = await Promise.all([first, job(2), job(3)]);
    expect(results).toEqual([1, 2, 3]);
    expect(maxRunning).toBe(1);
    expect(events.slice(0, 2)).toEqual(["start 1", "end 1"]);
  });

  it("withLock does not block different users", async () => {
    const started = Date.now();
    await Promise.all(
      ["a", "b", "c"].map((u) => store.withLock(id(`user-${u}`), () => new Promise((r) => setTimeout(r, 300)))),
    );
    expect(Date.now() - started).toBeLessThan(800);
  });

  it("withLock releases the lock when the work throws", async () => {
    const waId = id("throw");
    await expect(store.withLock(waId, async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(await redis.exists(`lock:${waId}`)).toBe(0);
    expect(await store.withLock(waId, async () => "next message ok")).toBe("next message ok");
  });

  it("withLock never deletes a lock that now belongs to someone else", async () => {
    const waId = id("stolen");
    await store.withLock(waId, async () => {
      // Simulate our lock expiring and another message taking it.
      await redis.set(`lock:${waId}`, "someone-else", "PX", 5_000);
    });
    expect(await redis.get(`lock:${waId}`)).toBe("someone-else");
  });

  it("drives the real bot engine: conversation is kept in Redis and duplicates are ignored", async () => {
    const waId = id("engine");
    const sent: Outgoing[] = [];
    const sender: MessageSender = { async send(_to, m) { sent.push(m); }, async markRead() {} };
    const engine = new Engine({ sessions: store, repo: new MemoryCvRepository(), sender, consentVersion: "test" });
    let n = 0;
    const msg = (input: Parameters<Engine["handle"]>[0]["input"]) => ({ id: id(`m${++n}`), from: waId, timestamp: 0, input });

    await engine.handle(msg({ kind: "text", text: "Hi" }));
    await engine.handle(msg({ kind: "list", id: "lang:en", title: "English" }));
    await engine.handle(msg({ kind: "button", id: "consent:yes", title: "Yes" }));
    const name = msg({ kind: "text", text: "Thabo" });
    await engine.handle(name);
    expect((await store.get(waId))?.state).toBe("DETAILS_SURNAME");
    expect((await store.get(waId))?.draft.details.firstName).toBe("Thabo");

    const before = sent.length;
    await engine.handle(name); // Meta re-delivers the same message
    expect(sent.length).toBe(before);
    expect((await store.get(waId))?.state).toBe("DETAILS_SURNAME");
  });
});
