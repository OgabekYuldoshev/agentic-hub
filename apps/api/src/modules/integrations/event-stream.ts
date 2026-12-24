/** Local models may think for minutes, and proxies close a silent connection */
const PING_MS = 15_000;

const PING = Symbol("ping");

/**
 * Server-sent events for whoever reads them. A reader who leaves calls `onLeave`; the source still runs to its end, so
 * that it can say how it ended.
 */
export function eventStream(
  source: AsyncIterable<{ event: string; data: unknown }>,
  onLeave: () => void
): ReadableStream<Uint8Array> {
  const events = source[Symbol.asyncIterator]();
  const encoder = new TextEncoder();
  let next: ReturnType<typeof events.next> | null = null;

  return new ReadableStream({
    async pull(controller) {
      next ??= events.next();
      let timer: NodeJS.Timeout | undefined;
      const silence = new Promise<typeof PING>((resolve) => {
        timer = setTimeout(() => resolve(PING), PING_MS);
      });
      const result = await Promise.race([next, silence]).finally(() => clearTimeout(timer));
      if (result === PING) return controller.enqueue(encoder.encode(": ping\n\n"));
      next = null;
      if (result.done) return controller.close();
      const { event, data } = result.value;
      controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
    },
    async cancel() {
      onLeave();
      await next?.catch(() => undefined);
      while (!(await events.next()).done);
    }
  });
}
