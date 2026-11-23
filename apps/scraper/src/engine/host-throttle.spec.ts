import { HostThrottle } from './host-throttle.js';
import { FakeClock } from './testing.js';

// random() = 0.5 makes the jitter factor exactly 1
const setup = (random = () => 0.5) => {
  const clock = new FakeClock();
  const throttle = new HostThrottle(clock, random);
  const request = async (host: string, latencyMs: number, ok = true) => {
    const release = await throttle.acquire(host);
    clock.time += latencyMs;
    release({ latencyMs, ok });
  };
  return { clock, throttle, request };
};

describe('HostThrottle', () => {
  it('lets the first request go at once and pauses the minimum after it', async () => {
    const { clock, request } = setup();
    await request('a.org', 200);
    expect(clock.slept).toBe(0);
    await request('a.org', 200);
    expect(clock.sleeps).toEqual([1000]);
  });

  it('keeps hosts independent', async () => {
    const { clock, request } = setup();
    await request('a.org', 200);
    await request('b.org', 200);
    expect(clock.slept).toBe(0);
  });

  it('moves the pause halfway towards the response time of a slow site', async () => {
    const { throttle, request } = setup();
    await request('a.org', 5000);
    expect(throttle.delayOf('a.org')).toBe(3000);
    await request('a.org', 5000);
    expect(throttle.delayOf('a.org')).toBe(4000);
  });

  it('never shortens the pause after an error, recovers after successes', async () => {
    const { throttle, request } = setup();
    await request('a.org', 5000);
    await request('a.org', 100, false);
    expect(throttle.delayOf('a.org')).toBe(3000);
    await request('a.org', 100);
    expect(throttle.delayOf('a.org')).toBe(1550);
  });

  it('caps the adaptive pause at 30 s', async () => {
    const { throttle, request } = setup();
    await request('a.org', 120_000);
    expect(throttle.delayOf('a.org')).toBe(30_000);
  });

  it('jitters the wait by 0.5 to 1.5, but never below Crawl-delay', async () => {
    const low = setup(() => 0);
    await low.request('a.org', 100);
    await low.request('a.org', 100);
    expect(low.clock.sleeps).toEqual([500]);

    const polite = setup(() => 0);
    polite.throttle.setCrawlDelay('edx.org', 10);
    await polite.request('edx.org', 100);
    await polite.request('edx.org', 100);
    expect(polite.clock.sleeps).toEqual([10_000]);
    expect(polite.throttle.delayOf('edx.org')).toBe(10_000);
  });

  it('honours a Crawl-delay above the adaptive maximum', async () => {
    const { clock, throttle, request } = setup();
    throttle.setCrawlDelay('slow.org', 45);
    await request('slow.org', 100);
    await request('slow.org', 100);
    expect(clock.sleeps).toEqual([45_000]);
  });

  it('backs off: waits as asked and doubles the pause', async () => {
    const { clock, throttle, request } = setup();
    await request('a.org', 100);
    throttle.backOff('a.org', 60_000);
    expect(throttle.delayOf('a.org')).toBe(2000);
    await request('a.org', 100);
    expect(clock.sleeps).toEqual([60_000]);
  });

  it('allows one request in flight per host', async () => {
    const { throttle } = setup();
    const first = await throttle.acquire('a.org');
    let secondStarted = false;
    const second = throttle.acquire('a.org').then((release) => {
      secondStarted = true;
      return release;
    });
    await Promise.resolve();
    expect(secondStarted).toBe(false);
    first({ latencyMs: 10, ok: true });
    (await second)({ latencyMs: 10, ok: true });
    expect(secondStarted).toBe(true);
  });
});
