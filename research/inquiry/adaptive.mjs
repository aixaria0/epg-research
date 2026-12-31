/**
 * Exact minimax-cost adaptive inquiry over a finite deterministic model.
 *
 * State = surviving histories. Every question already asked is constant on
 * that state, so the set of previously asked questions is unnecessary:
 * a non-splitting question contributes positive cost and cannot improve a
 * minimax strategy. Dynamic programming only considers genuine splits.
 *
 * Exhaustion never returns an incumbent as if it were an optimum.
 */
import { prepareInquiry, indistinguishablePair } from "./model.mjs";

const SCHEMA = "epg-inquiry-plan/1";
const EXHAUSTED = Symbol("adaptive-budget-exhausted");
const rank = { boolean: 0, number: 1, string: 2 };
const compareAnswer = (a, b) =>
  rank[typeof a] - rank[typeof b] || (a < b ? -1 : a > b ? 1 : 0);
const compareQuestion = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function result(status, remaining = [], targets = [], fields = {}) {
  return {
    schema: SCHEMA,
    mode: "adaptive",
    status,
    remaining,
    targets,
    cost: null,
    questions: [],
    states: 0,
    ...fields,
  };
}

/**
 * Return a complete optimal decision tree, or a typed non-optimal outcome.
 * Cost is worst-case total cost on a root-to-leaf branch, not the sum of
 * question costs across alternative branches.
 *
 * maxStates counts newly visited DP states, including terminal subsets.
 * Initial inconsistent/identified/unresolvable prechecks do not consume DP
 * states. A zero budget therefore rules out DP but not these prechecks.
 */
export function planAdaptive(input, options = {}) {
  if (!options || typeof options !== "object" ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(options)) ||
      !Reflect.ownKeys(options).every(key => {
        const d = Object.getOwnPropertyDescriptor(options, key);
        return key === "maxStates" && d.enumerable && Object.hasOwn(d, "value");
      }))
    return result("invalid", [], [], { error: "INVALID_OPTIONS" });
  const maxStates = Object.hasOwn(options, "maxStates") && options.maxStates !== undefined
    ? options.maxStates : 50000;
  if (!Number.isSafeInteger(maxStates) || maxStates < 0 || maxStates > 1000000)
    return result("invalid", [], [], { error: "INVALID_MAX_STATES" });

  let model;
  try {
    model = prepareInquiry(input);
  } catch (error) {
    return result("invalid", [], [], { error: String(error?.message || error) });
  }

  const { remaining: histories, available, targets } = model;
  const ids = histories.map(h => h.id);
  if (!histories.length) return result("inconsistent", ids, targets);
  if (targets.length === 1) {
    return result("identified", ids, targets, {
      cost: 0,
      tree: { kind: "leaf", target: targets[0], histories: ids.slice() },
    });
  }
  const witnessPair = indistinguishablePair(histories, available);
  if (witnessPair)
    return result("unresolvable", ids, targets, { witnessPair });

  // BigInt preserves all 60 possible history bits without 32-bit truncation.
  const bits = histories.map((_, i) => 1n << BigInt(i));
  const full = (1n << BigInt(histories.length)) - 1n;
  const targetByBit = new Map(), targetMasks = new Map();
  histories.forEach((h, i) => {
    targetByBit.set(bits[i], h.target);
    targetMasks.set(h.target, (targetMasks.get(h.target) ?? 0n) | bits[i]);
  });

  // Partition masks are calculated once. Map keys preserve scalar types
  // (e.g. 1, "1", true are different deterministic answers).
  const partitions = [...available].sort(compareQuestion).map(q => {
    const masks = new Map();
    histories.forEach((h, i) => {
      const a = h.answers[q.id];
      masks.set(a, (masks.get(a) ?? 0n) | bits[i]);
    });
    return {
      question: q,
      groups: [...masks].sort(([a], [b]) => compareAnswer(a, b)),
    };
  });

  const memo = new Map();
  let states = 0;

  function solve(subset) {
    const cached = memo.get(subset);
    if (cached) return cached;
    if (states >= maxStates) throw EXHAUSTED;
    states++;

    const target = targetByBit.get(subset & -subset);
    if ((subset & targetMasks.get(target)) === subset) {
      const terminal = { cost: 0, target };
      memo.set(subset, terminal);
      return terminal;
    }

    let best = null;

    // Sorted question IDs define deterministic ties. For every surviving
    // question evaluate its worst conditional continuation; any incomplete
    // competitor is discarded only if its known lower bound cannot improve
    // the existing (already exact) best cost.
    for (const { question, groups } of partitions) {
      if (best && question.cost >= best.cost) continue;
      const children = [];
      for (const [answer, mask] of groups) {
        const child = subset & mask;
        if (child !== 0n) children.push({ answer, mask: child });
      }
      if (children.length < 2) continue;

      let worst = 0, cannotImprove = false;
      for (const child of children) {
        worst = Math.max(worst, solve(child.mask).cost);
        if (best && question.cost + worst >= best.cost) {
          cannotImprove = true;
          break;
        }
      }
      if (cannotImprove) continue;

      best = { cost: question.cost + worst, question, children };
    }
    // The root indistinguishability precheck proves every ambiguous
    // subset has a splitting question. Positive costs and strict splits
    // make recursion finite; an absent best indicates an internal bug.
    if (!best) throw Error("INTERNAL_ADAPTIVE_NO_SPLIT");
    memo.set(subset, best);
    return best;
  }

  function treeFor(subset) {
    const decision = memo.get(subset);
    if (!decision.question) {
      return {
        kind: "leaf",
        target: decision.target,
        histories: histories.filter((_, i) => (subset & bits[i]) !== 0n).map(h => h.id),
      };
    }
    return {
      kind: "question",
      question: decision.question.id,
      cost: decision.question.cost,
      worstCost: decision.cost,
      branches: decision.children.map(({ answer, mask }) => ({
        answer,
        node: treeFor(mask),
      })),
    };
  }

  let optimum;
  try {
    optimum = solve(full);
  } catch (error) {
    if (error === EXHAUSTED)
      return result("budget_exhausted", ids, targets, { states });
    throw error;
  }

  return result("optimal", ids, targets, {
    cost: optimum.cost,
    questions: [optimum.question.id],
    states,
    tree: treeFor(full),
  });
}
