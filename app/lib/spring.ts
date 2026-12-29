/** Moves some numbers towards a goal, which can change at any moment. */
export function createSpring(rate: number) {
  let speed: number[] = [];
  const spring = {
    at: [] as number[],
    /** One step towards the goal, or right to it without `seconds`. */
    step(goal: readonly number[], seconds?: number) {
      if (!spring.at.length || seconds === undefined) {
        spring.at = [...goal];
        speed = goal.map(() => 0);
        return spring.at;
      }
      // Critically damped, and exact for steps of any length.
      const decay = Math.exp(-rate * seconds);
      spring.at = spring.at.map((value, i) => {
        const offset = value - goal[i];
        const push = speed[i] + rate * offset;
        speed[i] = (speed[i] - rate * push * seconds) * decay;
        return goal[i] + (offset + push * seconds) * decay;
      });
      return spring.at;
    },
  };
  return spring;
}
