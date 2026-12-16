import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INACTIVITY_TIMEOUT_MS, InactivityTimer, WARNING_MS } from "./inactivity.svelte";

describe("InactivityTimer", () => {
  const onTimeout = vi.fn();
  let timer: InactivityTimer;

  beforeEach(() => {
    vi.useFakeTimers();
    onTimeout.mockClear();
    timer = new InactivityTimer(onTimeout);
  });

  afterEach(() => {
    timer.stop();
    vi.useRealTimers();
  });

  it("counts down, then fires once", () => {
    timer.start();
    vi.advanceTimersByTime(INACTIVITY_TIMEOUT_MS - WARNING_MS - 1);
    expect(timer.secondsLeft).toBeNull();
    vi.advanceTimersByTime(1);
    expect(timer.secondsLeft).toBe(60);
    vi.advanceTimersByTime(WARNING_MS - 1000);
    expect(timer.secondsLeft).toBe(1);
    expect(onTimeout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(INACTIVITY_TIMEOUT_MS);
    expect(onTimeout).toHaveBeenCalledOnce();
    expect(timer.secondsLeft).toBeNull();
  });

  it("starts over on user activity", () => {
    timer.start();
    vi.advanceTimersByTime(INACTIVITY_TIMEOUT_MS - WARNING_MS / 2);
    expect(timer.secondsLeft).toBe(30);
    timer.touch();
    expect(timer.secondsLeft).toBeNull();
    vi.advanceTimersByTime(INACTIVITY_TIMEOUT_MS - 1000);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("ignores activity while stopped", () => {
    timer.touch();
    vi.advanceTimersByTime(INACTIVITY_TIMEOUT_MS * 2);
    expect(onTimeout).not.toHaveBeenCalled();
  });
});
