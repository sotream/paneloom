export type Slot = { ok: true; release: () => void } | { ok: false; by: "actor" | "source" };

/**
 * Widget runs in flight, per actor and per source (in memory, so per replica). `acquire` takes one slot of each or
 * none; the caller releases it when the run ends. A cap of 0 is off.
 */
export class RunSlots {
  private actors = new Map<string, number>();
  private sources = new Map<string, number>();

  constructor(
    private readonly perActor: number,
    private readonly perSource: number,
  ) {}

  acquire(actor: string, source: string): Slot {
    if (this.perActor > 0 && (this.actors.get(actor) ?? 0) >= this.perActor) return { ok: false, by: "actor" };
    if (this.perSource > 0 && (this.sources.get(source) ?? 0) >= this.perSource) return { ok: false, by: "source" };
    const bump = (m: Map<string, number>, k: string, d: number) => {
      const n = (m.get(k) ?? 0) + d;
      if (n > 0) m.set(k, n);
      else m.delete(k);
    };
    bump(this.actors, actor, 1);
    bump(this.sources, source, 1);
    let released = false;
    return {
      ok: true,
      release: () => {
        if (released) return;
        released = true;
        bump(this.actors, actor, -1);
        bump(this.sources, source, -1);
      },
    };
  }
}
