# EPG Inquiry Planner — finite target separation

**Status:** an executable research extension to Aria Fani's Epistemic Provenance Gap (EPG) v1.0, not a revision to the manuscript or an empirical efficacy result.

EPG §3 asks whether an observation determines a target on its compatible histories. Inquiry adds a constructive decision: given a finite collection of further deterministic questions, choose a minimum-cost experiment that would identify the target **within the declared candidate model**. This note specifies the finite optimization contract; it does not claim novelty over prior experimental-design, test-selection or decision-tree research.

## 1. Objects and assumptions

Let $H$ be a finite, nonempty set of distinct labeled histories. A target is a finite map $q:H\to V$, where $V$ is a set of scalar labels. Each available question $j\in J$ is a deterministic function $a_j:H\to A_j$ with a positive integer cost $c_j$.

A previously observed partial assignment $e$ restricts the candidate fiber to

$$
S_e=\{h\in H:\ a_j(h)=e(j)\ \text{for every observed }j\}.
$$

Already observed questions are removed from the available set $R=J\setminus\operatorname{dom}(e)$. Their acquisition cost is sunk and is not charged again.

The target answer set is $q(S_e)=\{q(h):h\in S_e\}$.

- If $S_e=\varnothing$, the observations are inconsistent with the supplied model. This is not an identified answer.
- If $S_e\ne\varnothing$ and $|q(S_e)|=1$, the target is already identified with additional cost zero.
- Otherwise the target is ambiguous. The planner searches for further questions that can identify it for every compatible history, or reports why it cannot do so.

Assumptions are deliberately narrow:

1. The supplied candidate histories are complete enough for the intended claim and their labels are credible. The engine does not establish completeness, calibrate the target or reconstruct omitted histories.
2. Each available question has a known answer at every candidate history. The chosen question returns that exact answer, truthfully and without noise, failure, refusal or other side effects.
3. Costs are positive, fixed, additive integers. For a particular adaptive execution, count only the questions actually asked on its branch. No probability distribution over histories is assumed.
4. Observations and target labels use exact scalar equality. Unknown and missing answers are not treated as new answer values.

These are model-relative structural guarantees. An incorrect answer matrix, a hidden common cause, a missing history, an untrustworthy label, or a deployed observation with unmodeled error may defeat a real-world interpretation.

## 2. Separation and identifiability

For a nonempty compatible set $S=S_e$, define the universe of conflicting pairs

$$
U(S)=\{\{h,h'\}\subseteq S:\ q(h)\ne q(h')\}.
$$

A question $j\in R$ separates the subset

$$
D_j=\{\{h,h'\}\in U(S):\ a_j(h)\ne a_j(h')\}.
$$

Given a selected set $Q\subseteq R$, write $a_Q(h)$ for its vector of answers. The possible target labels after observing this vector are exactly those in its nonempty answer fiber.

**Proposition (target separation).** The vector $a_Q$ determines the target on all histories in $S$ if and only if $\bigcup_{j\in Q}D_j=U(S)$.

*Proof.* If a conflicting pair is uncovered, both histories yield the same selected answer vector but have distinct targets. A function of that vector cannot return both targets. Conversely, if every conflicting pair is covered, equal answer vectors cannot have different targets. Hence every nonempty answer fiber is monochromatic in $q$, and its common target defines the required factorization. $\square$

This proposition is the finite question-selection counterpart of EPG Proposition 1. It does not verify that the chosen question can be physically or operationally realized.

## 3. Minimum-cost nonadaptive planning

A nonadaptive plan chooses all questions in advance; the same set is acquired for every compatible history. Its optimal additional cost is

$$
C_{\rm fixed}(S,R)=
\min_{Q\subseteq R}
\left\{\sum_{j\in Q}c_j:\ \bigcup_{j\in Q}D_j=U(S)\right\}.
$$

Thus the problem is a weighted set cover on cross-target pairs, rather than a requirement to separate every history from every other history. History pairs with the same target need not be distinguished.

The empty set covers an empty conflict universe, giving cost zero when an existing nonempty fiber already identifies the target. When no subset covers the universe, no fixed plan can identify the target. A complete exact search determines the optimum; a heuristic cover may be useful as an upper bound, but is not a certificate of minimum cost.

The implementation uses deterministic bounded exact optimization rather than introducing an approximation or statistical interpretation. Its result is a set of question IDs, not a next observed answer.

## 4. Minimum worst-case-cost adaptive planning

An adaptive plan is a decision tree. An internal node selects an available question. Its outgoing branches are indexed by the answers realized in the current compatible set. A leaf is valid only when its nonempty compatible set has one target label.

For a state $(S,R)$ and question $j$, let

$$
S_{j,v}=\{h\in S:\ a_j(h)=v\}.
$$

Only nonempty fibers $S_{j,v}$ are possible. Define $W(S,R)=0$ on nonempty monochromatic states, and $+\infty$ on ambiguous states in which no identifying tree exists. Otherwise

$$
W(S,R)=\min_{\substack{j\in R\\
|\{a_j(h):h\in S\}|\ge 2}}
 \left[c_j+\max_{v:\,S_{j,v}\ne\varnothing}
 W\!\left(S_{j,v},R\setminus\{j\}\right)\right].
$$

A question with constant answer on $S$ provides no information on this state; its positive cost cannot improve a plan and it can be skipped. Repeating a previously asked deterministic question cannot refine the corresponding fiber either.

**Optimality by induction.** Every identifying deterministic tree at an ambiguous state must start with a question that splits $S$, after deleting any unnecessary positive-cost nonsplitting steps. From the first question, an adversarially chosen compatible history induces one nonempty answer branch; the remaining worst-case cost is at least the optimal cost for that branch. The tree's total worst-case cost is therefore at least the right side. Conversely, take a minimizing question and recursively use optimal subtrees for all nonempty branches. Each compatible history follows a valid path to an identified leaf, with worst-case cost exactly the expression. The induction is well-founded because the available question set strictly shrinks.

An adaptive plan can ask different questions depending on earlier answers. A fixed plan is a special strategy that asks a preselected set; it may stop early if the target is already known. Hence, for resolvable instances, $W(S,R)\le C_{\rm fixed}(S,R)$.

**Worst case is not expectation.** If a prior $p(h)$ were externally justified, expected cost could be defined with conditional branch probabilities and a weighted average in place of the maximum. That is a different optimization objective. This planner supplies no prior and does not infer probabilities, information gain or expected utility.

## 5. Termination and impossibility

**Finite termination.** Each informative question on a tree branch removes itself from the available set and makes every realized descendant fiber a proper nonempty subset of its parent. Thus a nonredundant branch contains at most $\min(|R|,|S|-1)$ questions. All possible states and actions are finite. Exhaustive fixed-plan and adaptive minimax searches terminate mathematically, although their execution can be combinatorially expensive.

**Impossibility certificate.** On a nonempty ambiguous compatible set $S$, no fixed or adaptive identifying plan exists if and only if there are two histories $h,h'\in S$ such that

$$
q(h)\ne q(h'),\qquad
a_j(h)=a_j(h')\quad\text{for every }j\in R.
$$

*Proof.* Such a pair follows the same answers through every possible deterministic decision tree. It cannot reach a valid single-target leaf. No fixed set separates it either. Conversely, if no such pair exists, the full remaining answer vector separates every conflicting pair. By the separation proposition, acquiring all remaining questions identifies the target. This is both a valid fixed plan and a finite adaptive strategy. $\square$

An unresolvable result may therefore return the two history IDs as a machine-inspectable certificate. Check that both survive observed filtering, their targets differ, and every still-available question agrees on them.

**Resource exhaustion is different.** The implementation imposes bounded input and computation limits. A resource-capped search returns `budget_exhausted` without an optimum certificate. Exhaustion means that the computation was incomplete; it is not evidence that no identifying question set or decision tree exists. Never treat an unfinished search tree as an optimal policy.

## 6. Strict `epg-inquiry/1` input

~~~json
{
  "schema": "epg-inquiry/1",
  "histories": [
    { "id": "record-a", "target": "A", "answers": { "read": 0 } },
    { "id": "record-b", "target": "B", "answers": { "read": 1 } }
  ],
  "questions": [
    { "id": "read", "label": "Read the retained observation", "cost": 2 }
  ],
  "observed": {}
}
~~~

- Both history and question IDs must be unique within their own collections. Identifiers are restricted ASCII names (1–64 characters). A question has an ID, descriptive label and positive safe-integer cost.
- Every history declares one exact target and one answer for every question. The complete answer matrix cannot omit a cell or supply an unknown question key.
- Target and question answer values must be supported scalars: safe integers, strings or Booleans. Null, arrays, objects and other non-scalar values are invalid. Values have strict type-sensitive equality; the number `1`, the string `"1"` and the Boolean `true` are distinct.
- `observed` is optional, and if present maps known question IDs to exact answer values. A valid assignment whose compatible fiber is empty is inconsistent, not malformed.
- Unknown fields, duplicate identities, invalid costs and structurally malformed matrices are invalid. Missing knowledge should not be represented by inventing a scalar answer; first obtain a credible, complete candidate matrix or use a separate model that explicitly represents observation uncertainty.
- Concrete input caps: at most 60 histories and 20 questions; identifier lengths are at most 64 characters; labels and scalar strings are limited to 512 characters; individual costs are integers in 1…1,000,000; normalized input is limited to 96 KiB UTF-8. Both solvers accept `maxStates` as an integer in 0…1,000,000. Zero permits immediate terminal prechecks but returns `budget_exhausted` when actual search is needed.

## 7. Result semantics

The exact functions are `planNonadaptive(input, {maxStates: 100000})` from [`inquiry/nonadaptive.mjs`](../inquiry/nonadaptive.mjs) and `planAdaptive(input, {maxStates: 50000})` from [`inquiry/adaptive.mjs`](../inquiry/adaptive.mjs); omit the second argument to use these defaults. They return versioned envelopes with `schema: 'epg-inquiry-plan/1'`, `mode`, `status`, `remaining` history IDs, `targets`, `cost`, `questions`, and `states` counted by that solver. Optional `witnessPair` or `error` fields describe an applicable failure. For both modes, the returned candidate history IDs and target labels are conditional on the supplied observations.

| Status | Interpretation |
|:---|:---|
| `optimal` | Complete bounded search establishes the minimum for the selected objective. |
| `identified` | A nonempty initial compatible fiber has a single target; additional cost zero. |
| `inconsistent` | The valid observed assignment matches no supplied history; cost and answer are undefined. |
| `unresolvable` | A cross-target pair agrees on all available questions; the pair certifies structural impossibility. |
| `budget_exhausted` | The search did not complete under its state budget; no optimality or impossibility conclusion. |
| `invalid` | The supplied model or options violate the input contract. |

The fixed plan returns the sorted IDs in `questions` for an upfront set. The adaptive plan uses `questions` for the root question ID (an empty array for a terminal state) and `tree` for the complete strategy. A leaf is `{kind: 'leaf', target, histories: [...]}`. An internal node is `{kind: 'question', question: id, cost: stepCost, worstCost: subtreeCost, branches: [{answer, node}, ...]}`. Only realizable answer branches are present. Interpret the root cost as the maximum additive question cost on any possible branch, not the sum of every question in the complete tree.

A terminal identified result has zero additional cost; adaptive mode includes its terminal leaf. Invalid, inconsistent, unresolvable or incomplete outcomes use `cost: null` and `questions: []`, with no optimal plan asserted. An unresolvable result returns `witnessPair: [historyId, historyId]`. An incomplete search does not return a partial incumbent as a certified optimum.

When multiple plans have the same optimum, fixed plans use lexicographic order of their sorted ID arrays; adaptive nodes prefer the lexically smaller question ID on a cost tie. Adaptive branch answers use deterministic Boolean–number–string ordering. Distinct optimal plans remain mathematically legitimate. `states` is an implementation diagnostic, not a machine-independent measure of complexity.

## 8. Executable fixtures and exact expected results

The [fixture directory](../fixtures/inquiry/) contains synthetic cases designed to expose the distinct logical and optimization states.

| Fixture | Fixed optimum | Adaptive minimax optimum | Expected semantic status |
|:---|---:|---:|:---|
| [binary.json](../fixtures/inquiry/binary.json) | 2 | 2 | optimal |
| [xor.json](../fixtures/inquiry/xor.json) | 2 | 2 | optimal |
| [adaptive.json](../fixtures/inquiry/adaptive.json) | 3 | 2 | optimal |
| [impossible.json](../fixtures/inquiry/impossible.json) | — | — | unresolvable |
| [inconsistent.json](../fixtures/inquiry/inconsistent.json) | — | — | inconsistent |

### Complementary questions: XOR

The four histories contain two bits and the target is their XOR. Every answer to either single question is compatible with both target values. Neither question alone entails the target, but the pair separates every cross-target pair. Unit costs give fixed and worst-case adaptive optima of 2. No one-question tree can have only monochromatic leaves. This is a set-separation example of complementary observations, not a claim about mutual information under a particular distribution.

### Adaptive advantage: branch-specific questions

Let all three questions cost one.

| History / target | gate | left | right |
|:---|:---|---:|---:|
| A | left | 0 | 0 |
| B | left | 1 | 0 |
| C | right | 0 | 0 |
| D | right | 0 | 1 |

The conflicting pair A/C can only be separated by `gate`, A/B only by `left`, and C/D only by `right`. Every fixed cover therefore needs all three questions; cost 3.

An adaptive tree asks `gate`, then asks `left` or `right` according to that result. Every realized branch identifies its target after two unit-cost questions. No single question separates all four target labels (each has a non-monochromatic answer fiber), so no tree with worst-case cost 1 exists. Hence the adaptive minimax optimum is exactly 2.

~~~text
gate
├── "left"  → left
│   ├── 0 → A
│   └── 1 → B
└── "right" → right
    ├── 0 → C
    └── 1 → D
~~~

The distinction depends on the goal: target identification in the worst case, not identifying every hidden attribute or maximizing expected information.

### Failure cases

- `impossible.json` contains a conflicting pair with identical answers over every available question. A machine can check the impossibility without relying on a solver's reported status.
- `inconsistent.json` observes a value absent from the supplied question's candidate answers. No compatible history survives. The correct result is inconsistent, rather than choosing a target by elimination.

## 9. Verification strategy and scientific limits

Use independent finite enumeration for small instances: enumerate every question subset for fixed-set cost, and recursively enumerate admissible decision trees for worst-case adaptive cost. For each returned tree, trace every compatible history against the answer matrix; it must reach a leaf carrying that history's target. Sum costs only along each traversed path and verify that the largest equals the reported cost. For impossibility certificates, inspect the returned history pair itself. For resource-capped runs, ensure no partial result is upgraded to an optimality assertion.

The result certifies a minimum **in a finite supplied deterministic model** if the exact search completes. It cannot guarantee real observations, source independence, faithful measurement, causal identification, complete world coverage, empirical superiority over other inquiry strategies, or the presence of a true target in an incorrect model. A question that mathematically separates histories could be unavailable, untrustworthy, costly in unmodeled ways, or incapable of measuring what its declared answer table assumes.

For the underlying EPG scope and empirical limits, see [EPG v1.0](../paper/EPG_v1.0_Aria_Fani.pdf), [scientific traceability](TRACE.md) and [research limitations](LIMITS.md). The Inquiry Planner expands the finite observation model into a reproducible optimization tool. It does not erase the provenance gap that motivates it.

## Bridge to the v1.0 twin-world construction

The [twin-calibration fixture](../fixtures/inquiry/twin-calibration.json) restricts the model to World I and World II of the manuscript, with the target being the sign of the matched-coverage screening gain. Both worlds have identical observable report laws and pairwise joint error probability 1/25. In H, the first-three joint error probability is 1/30 in World I and 1/40 in World II, as independently checked against the unchanged exact `twin` implementation.

The synthetic catalog assigns unitless costs: repeated pair calibration 1, exact triple calibration 5, direct oracle 9. The exact fixed and adaptive planners both select triple calibration with cost 5. If triple calibration and the direct oracle are removed, the two worlds are an explicit impossibility witness.

This is a *conditional* answer to which observation distinguishes these two specified laws. It assumes exact and trustworthy third-order calibration. Estimating the rate from finite samples would require a separately modeled statistical design with error bounds, uncertainty, availability and costs. No conclusion about arbitrary worlds or higher-order calibration sufficiency follows.

## Replay and observation updates

The SDK exposes `createInquiryReceipt(input,{mode,maxStates})`, `verifyInquiryReceipt(receipt,expectedSha256?)`, and `applyInquiryObservation(input,questionId,answer)`. The former bind the normalized input, explicit solver mode and budget, result, and SHA-256 in `epg-inquiry-receipt/1`; replay checks exact deterministic computation, not external truth. A new observation filters the finite model; a conflicting repeat is rejected rather than overwriting history. A novel answer outside the modeled possibilities yields an empty compatible set and the inconsistent status. Preserve old receipts and validate acquisition provenance externally.
