import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest";

import { startSimulator } from "../src/modules/cricket/simulator.js";

describe("simulator timing", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("starts immediately and counts write time toward 2.5 seconds", async () => {
    const tick = vi.fn(async () => {
      await new Promise<void>((resolve) =>
        setTimeout(resolve, 200)
      );

      return true;
    });

    const stop = startSimulator(tick);

    expect(tick).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2499);

    expect(tick).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);

    expect(tick).toHaveBeenCalledTimes(2);

    const stopping = stop();

    await vi.advanceTimersByTimeAsync(5000);

    await stopping;

    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("never starts another delivery while a write is pending", async () => {
    const tick = vi.fn(async () => {
      await new Promise<void>((resolve) =>
        setTimeout(resolve, 4000)
      );

      return true;
    });

    const stop = startSimulator(tick);

    await vi.advanceTimersByTimeAsync(3999);

    expect(tick).toHaveBeenCalledTimes(1);

    const stopping = stop();

    await vi.advanceTimersByTimeAsync(1);

    await stopping;

    expect(vi.getTimerCount()).toBe(0);
  });

  it("retries a failed tick and stops when the match ends", async () => {
    vi.spyOn(console, "error").mockImplementation(
      () => undefined
    );

    const tick = vi.fn<() => Promise<boolean>>()
      .mockRejectedValueOnce(new Error("Temporary failure"))
      .mockResolvedValueOnce(false);

    const stop = startSimulator(tick);

    await vi.advanceTimersByTimeAsync(10000);

    expect(tick).toHaveBeenCalledTimes(2);

    await stop();
  });
});