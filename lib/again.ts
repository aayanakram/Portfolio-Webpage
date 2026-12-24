const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/*
 * Does what may fail for a passing reason, such as a download: after a failure it waits and tries again, once for each of the waits
 * (in milliseconds). When those are used up, or nobody wants the answer any more, the last failure is the answer.
 */
export async function again<T>(make: () => Promise<T>, waits: number[], sleep = pause, unwanted = () => false): Promise<T> {
  for (const wait of waits) {
    try {
      return await make();
    } catch (error) {
      if (unwanted()) throw error;
      await sleep(wait);
    }
  }
  return make();
}
