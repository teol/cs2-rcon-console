export const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
export const WARNING_MS = 60 * 1000;
const ACTIVITY_THROTTLE_MS = 500;

/** Ends the session after a period without user activity, with a countdown first. */
export class InactivityTimer {
  /** Seconds left before the timeout, or `null` while no warning is shown. */
  secondsLeft = $state<number | null>(null);

  #onTimeout: () => void;
  #running = false;
  #lastRestart = 0;
  #warningTimer: ReturnType<typeof setTimeout> | undefined;
  #timeoutTimer: ReturnType<typeof setTimeout> | undefined;
  #countdown: ReturnType<typeof setInterval> | undefined;

  constructor(onTimeout: () => void) {
    this.#onTimeout = onTimeout;
  }

  /** Start or restart the timer, hiding the warning if it was shown. */
  start(): void {
    this.stop();
    this.#running = true;
    this.#lastRestart = Date.now();
    this.#warningTimer = setTimeout(() => this.#warn(), INACTIVITY_TIMEOUT_MS - WARNING_MS);
  }

  stop(): void {
    clearTimeout(this.#warningTimer);
    clearTimeout(this.#timeoutTimer);
    clearInterval(this.#countdown);
    this.#running = false;
    this.secondsLeft = null;
  }

  /** Report user activity. Cheap enough to be called on every mouse move. */
  touch = (): void => {
    if (this.#running && Date.now() - this.#lastRestart >= ACTIVITY_THROTTLE_MS) this.start();
  };

  #warn(): void {
    const deadline = Date.now() + WARNING_MS;
    this.secondsLeft = WARNING_MS / 1000;

    // Display only: browsers may run it as rarely as once per minute in hidden
    // tabs, so it must not decide when the session ends.
    this.#countdown = setInterval(() => {
      this.secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    }, 1000);

    this.#timeoutTimer = setTimeout(() => {
      this.stop();
      this.#onTimeout();
    }, WARNING_MS);
  }
}
