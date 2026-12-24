/** Random choices that are the same for the same seed. */
export function randomOf(seed) {
  let state = seed;
  const random = (count) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state >>> 8) % count;
  };
  return { random, pick: (list) => list[random(list.length)] };
}
