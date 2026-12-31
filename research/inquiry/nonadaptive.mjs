import {prepareInquiry, indistinguishablePair} from './model.mjs'

export const PLAN_SCHEMA = 'epg-inquiry-plan/1'
const DEFAULT_STATES = 100000

function stateLimit(options) {
  if (options === null || typeof options !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(options)) ||
      Reflect.ownKeys(options).some(key => key !== 'maxStates')) {
    throw new Error('INVALID_OPTIONS')
  }
  if (!Object.hasOwn(options,'maxStates')) return DEFAULT_STATES
  const descriptor = Object.getOwnPropertyDescriptor(options,'maxStates')
  if (!Object.hasOwn(descriptor,'value') ||
      !Number.isSafeInteger(descriptor.value) || descriptor.value < 0 || descriptor.value > 1000000) {
    throw new Error('INVALID_MAX_STATES')
  }
  return descriptor.value
}

// Compare sorted question ID lists using code-point/ASCII order. Positive
// costs ensure a strictly longer superset never ties its proper subset.
function lexLess(a, b) {
  for (let i = 0; i < Math.min(a.length,b.length); i++) {
    if (a[i] !== b[i]) return a[i] < b[i]
  }
  return a.length < b.length
}

function popcount(bits) {
  let count = 0
  while (bits) {
    bits &= bits - 1n
    count++
  }
  return count
}

// A nonadaptive plan identifies the target iff every pair of compatible
// histories with differing targets is separated by at least one selected
// question. Equal-target pairs are intentionally not obligations.
//
// We enumerate finite subsets with cost, suffix-coverage and best-known
// upper-bound pruning. An initial deterministic greedy cover only provides
// a bound; it never certifies optimality. State-budget exhaustion discards
// the incumbent and never returns an optimal status.
export function planNonadaptive(input, options = {}) {
  const base = {
    schema:PLAN_SCHEMA, mode:'nonadaptive', status:'invalid',
    remaining:[], targets:[], cost:null, questions:[], states:0,
  }
  try {
    const maxStates = stateLimit(options)
    const {remaining,available,targets} = prepareInquiry(input)
    base.remaining = remaining.map(history => history.id)
    base.targets = targets
    if (remaining.length === 0) return {...base,status:'inconsistent'}
    if (targets.length === 1) return {...base,status:'identified',cost:0}

    const witnessPair = indistinguishablePair(remaining,available)
    if (witnessPair) return {...base,status:'unresolvable',witnessPair}

    const differentPairs = []
    for (let i = 0; i < remaining.length; i++) {
      for (let j = i+1; j < remaining.length; j++) {
        if (remaining[i].target !== remaining[j].target) {
          differentPairs.push([remaining[i],remaining[j]])
        }
      }
    }
    // At most 1770 bits, one bit per cross-target pair.
    const universe = (1n << BigInt(differentPairs.length)) - 1n
    const catalog = available.map(question => {
      let cover = 0n
      differentPairs.forEach(([a,b],index) => {
        if (a.answers[question.id] !== b.answers[question.id]) {
          cover |= 1n << BigInt(index)
        }
      })
      return {...question,cover}
    }).filter(question => question.cover !== 0n)
    // Every pair is coverable, as shown by the absence of a witness pair.
    // This greedy upper bound is deterministic and does not use floating
    // point ratios: compare marginal pair count per cost by cross product.
    let uncovered = universe
    let bestCost = 0, best = []
    while (uncovered) {
      let choice, score = 0
      for (const q of catalog) {
        const count = popcount(q.cover & uncovered)
        if (!count) continue
        if (!choice || count*choice.cost > score*q.cost) {
          choice = q
          score = count
        }
      }
      // Defensive invariant; unreachable after the model impossibility test.
      if (!choice) throw new Error('INCOMPLETE_COVER')
      best.push(choice.id)
      bestCost += choice.cost
      uncovered &= ~choice.cover
    }
    best.sort()

    const suffix = new Array(catalog.length+1).fill(0n)
    for (let i = catalog.length-1; i >= 0; i--) {
      suffix[i] = catalog[i].cover | suffix[i+1]
    }

    let states = 0, exhausted = false
    const selected = []
    const visit = (index, covered, cost) => {
      if (exhausted) return
      if (states === maxStates) {
        exhausted = true
        return
      }
      states++
      if (cost > bestCost) return
      if (covered === universe) {
        if (cost < bestCost || (cost === bestCost && lexLess(selected,best))) {
          bestCost = cost
          best = selected.slice()
        }
        return
      }
      if (index === catalog.length || cost >= bestCost ||
          (covered | suffix[index]) !== universe) return

      const missing = universe & ~covered
      const q = catalog[index]
      // Adding a question that contributes no new pair here cannot help;
      // future questions can only reduce the set of uncovered pairs.
      if ((q.cover & missing) !== 0n) {
        selected.push(q.id)
        visit(index+1,covered | q.cover,cost+q.cost)
        selected.pop()
      }
      visit(index+1,covered,cost)
    }
    visit(0,0n,0)
    if (exhausted) return {...base,status:'budget_exhausted',states}
    return {...base,status:'optimal',cost:bestCost,questions:best,states}
  } catch (error) {
    return {...base,status:'invalid',error:error instanceof Error ? error.message : 'INVALID_INPUT'}
  }
}
