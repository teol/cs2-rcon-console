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
    clearInterval(this.#countdown);
    this.#running = false;
    this.secondsLeft = null;
  }

  /** Report user activity. Cheap enough to be called on every mouse move. */
  touch = (): void => {
    if (this.#running && Date.now() - this.#lastRestart >= ACTIVITY_THROTTLE_MS) this.start();
  };

  #warn(): void {
    let left = WARNING_MS / 1000;
    this.secondsLeft = left;
    this.#countdown = setInterval(() => {
      left -= 1;
      if (left > 0) {
        this.secondsLeft = left;
      } else {
        this.stop();
        this.#onTimeout();
      }
    }, 1000);
  }
}
