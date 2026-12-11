export const VND_MAX_PAYOUT = 150_000_000;
export const VND_MIN_PAYOUT = 10_000;
export const VND_MAX_LEGS = 100;
export const VND_MAX_TOTAL = VND_MAX_PAYOUT * VND_MAX_LEGS;

export function splitVndAmount(total: number): number[] {
  if (!Number.isInteger(total) || total < VND_MIN_PAYOUT) {
    throw new Error("Amount is below the minimum payout of 10,000 VND.");
  }
  if (total > VND_MAX_TOTAL) {
    throw new Error(`Amount is above the ${VND_MAX_TOTAL.toLocaleString("en-AU")} VND desk limit.`);
  }

  const legs: number[] = [];
  let remaining = total;

  while (remaining > 0) {
    if (remaining <= VND_MAX_PAYOUT) {
      legs.push(remaining);
      break;
    }

    const leftover = remaining - VND_MAX_PAYOUT;
    if (leftover < VND_MIN_PAYOUT) {
      legs.push(remaining - VND_MIN_PAYOUT);
      legs.push(VND_MIN_PAYOUT);
      break;
    }

    legs.push(VND_MAX_PAYOUT);
    remaining = leftover;
  }

  assertLegs(total, legs);
  return legs;
}

export function assertLegs(total: number, legs: number[]): void {
  if (legs.length === 0 || legs.length > VND_MAX_LEGS) {
    throw new Error("This amount does not fit into a single batch.");
  }
  let sum = 0;
  for (const leg of legs) {
    if (!Number.isInteger(leg) || leg < VND_MIN_PAYOUT || leg > VND_MAX_PAYOUT) {
      throw new Error(`A leg falls outside the ${VND_MAX_PAYOUT.toLocaleString("en-AU")} VND cap.`);
    }
    sum += leg;
  }
  if (sum !== total) {
    throw new Error("Legs do not add up to the payout amount.");
  }
}
