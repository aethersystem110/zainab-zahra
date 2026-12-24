/** Runs a job for every item, only a few at a time, and gives the results in the order of the items. */
export async function inTurns<Item, Result>(
  items: readonly Item[],
  atOnce: number,
  job: (item: Item, position: number) => Promise<Result>,
): Promise<readonly Result[]> {
  const waiting = items.entries();
  const worker = async (): Promise<readonly (readonly [number, Result])[]> => {
    const done: (readonly [number, Result])[] = [];
    // All workers take from the same iterator, so every item is taken once.
    for (const [position, item] of waiting) done.push([position, await job(item, position)]);
    return done;
  };
  const shares = await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker));
  return shares.flat().toSorted(([one], [two]) => one - two).map(([, result]) => result);
}
