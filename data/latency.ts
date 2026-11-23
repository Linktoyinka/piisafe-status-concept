import { seeded } from "@/lib/random";
import type { RegionId } from "@/lib/types";
import { AS_OF } from "./incidents";

export type Operation = "tokenize" | "detokenize";

export interface LatencySeries {
  region: RegionId;
  op: Operation;
  /** Epoch ms of each point, every 15 minutes over the last 24 hours. */
  t: number[];
  p50: number[];
  p95: number[];
}

/** Typical medians and tails in ms; detokenize adds a policy decision. */
const BASE: Record<RegionId, { tz: number; tok: [number, number]; detok: [number, number] }> = {
  us: { tz: -5, tok: [11, 34], detok: [17, 46] },
  eu: { tz: 1, tok: [13, 39], detok: [19, 48] },
  uk: { tz: 0, tok: [13, 41], detok: [20, 51] },
  canada: { tz: -5, tok: [12, 37], detok: [18, 47] },
  apac: { tz: 10, tok: [15, 47], detok: [22, 58] },
};

const STEP = 15 * 60_000;
const POINTS = 97; // 24 h inclusive

function build(region: RegionId, op: Operation, seed: number): LatencySeries {
  const rand = seeded(seed);
  const end = Math.floor(Date.parse(AS_OF) / STEP) * STEP;
  const [b50, b95] = op === "tokenize" ? BASE[region].tok : BASE[region].detok;
  const t: number[] = [];
  const p50: number[] = [];
  const p95: number[] = [];
  for (let i = POINTS - 1; i >= 0; i--) {
    const ts = end - i * STEP;
    const localHour = (new Date(ts).getUTCHours() + new Date(ts).getUTCMinutes() / 60 + BASE[region].tz + 24) % 24;
    // Busier in local business hours, quieter overnight.
    const load = 0.5 + 0.5 * Math.sin(((localHour - 8) / 24) * 2 * Math.PI);
    const n1 = rand() - 0.5;
    const n2 = rand() - 0.5;
    const spike = rand() > 0.965 ? 1 + rand() * 0.6 : 1;
    t.push(ts);
    p50.push(Math.round((b50 * (0.9 + 0.22 * load) + n1 * 1.6) * 10) / 10);
    p95.push(Math.round(b95 * (0.86 + 0.34 * load) * spike + n2 * 5));
  }
  return { region, op, t, p50, p95 };
}

const ORDER: RegionId[] = ["us", "eu", "uk", "canada", "apac"];

export const LATENCY: LatencySeries[] = ORDER.flatMap((r, i) => [
  build(r, "tokenize", 1103 + i * 17),
  build(r, "detokenize", 2207 + i * 31),
]);

export function latencyFor(region: RegionId, op: Operation): LatencySeries {
  return LATENCY.find((s) => s.region === region && s.op === op)!;
}
