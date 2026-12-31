# Exact finite adaptive quantum instruments

This is the sequential extension of the ideal-density observability model.
A POVM specifies outcome probabilities for one measurement; an **instrument**
also specifies the conditional state transformation. Two instruments can
therefore define the same immediate POVM but differ in their later observations.
The extension computes exact joint distributions of **recorded outcome paths**
on the same quantum system. It does not simulate or claim experimental data.

## Model and proof

For a finite-dimensional system, an outcome `j` at an instrument node has a
nonempty list of rational complex Kraus operators `K_{j,a}`. Its (unnormalized)
state operation and adjoint are

    I_j(rho) = sum_a K_{j,a} rho K_{j,a}†
    I_j*(E) = sum_a K_{j,a}† E K_{j,a}.

A physical instrument satisfies

    sum_j sum_a K_{j,a}† K_{j,a} = I.

This guarantees that the sum of the outcome operations is trace preserving;
each operation is completely positive by its Kraus form. A child instrument
may depend on the observed parent outcome, but not on the unobserved Kraus
index. The policy tree is deterministic and supplied by the caller. A missing
child means that the recorded path terminates. Histories are outcome arrays,
not concatenated strings.

Let the leaf effect of an empty continuation be identity. A terminal outcome
has effect `I_j*(I)`; a nonterminal outcome whose child path has effect
`E_child` has effect `I_j*(E_child)`. The effect of a path is thus the
composition of the corresponding adjoints in reverse chronological
state-propagation order. Its probability from initial state rho is
`Tr(rho E_path)`, by cyclicity of trace and induction on the path.

Each derived effect is PSD because adjoint Kraus operations preserve PSD.
Inductively, the effects of a child subtree sum to identity; summing the effects
of all paths rooted at the current node therefore gives
`sum_j I_j*(I)=I`. Thus each complete finite policy defines an ordinary POVM
on the **initial** state, with one effect per recorded path. The implementation
independently checks these properties using the exact density validator before
returning a policy catalog.

A finite catalog of policies evaluated on identically prepared initial states
therefore induces the combined linear probability map used by
`analyzePOVMObservability`. Its rank on traceless Hermitian differences
determines ideal informational completeness, and deficient rank constructs
distinct PSD trace-one initial states with identical probabilities for all
recorded paths in the **supplied policy catalog**.

## Disturbance, hidden Kraus indices, and limits

For the one-qubit initial state |0><0|, ideal Z then X projective measurement
gives path probabilities [1/2,1/2,0,0], whereas X then Z gives
[1/4,1/4,1/4,1/4], in each policy's supplied outcome order (Z outcomes
0,1; X outcomes plus,minus). This is an exact calculation of Lüders projective
instruments; the first measurement changes later outcome statistics. The
two policies each have rank 1 on traceless Hermitian differences; their
combined rank is 2, not 3.

The single-outcome identity and Pauli-X unitary instruments both have
immediate effect I. Their continuation by Z yields opposite certain outcomes
from |0><0|. Thus immediate POVM effects alone cannot specify sequential
observability. Multiple Kraus operators within the same recorded outcome are
summed, never exposed as additional observed information.

The model assumes known exact operators, a bounded supplied adaptive policy,
a closed finite-dimensional state space and ideal repetitions from identical
initial states when comparing distributions across policies. It does not
infer unknown instruments, synthesize an optimal adaptive quantum experiment,
model environment memory or detector noise, certify quantum hardware, or
guarantee distinguishing a state by one recorded path. It is not a claim of
universal channel coverage, tomography conditioning, finite-sample accuracy,
or quantum advantage.

## API

`quantum/instrument.mjs` exports:

- `compileInstrumentPolicies(d, policies)`: returns
  `{dimension,settings:[{paths,effects}],counts:{nodes,operators,leaves}}`.
- `analyzeInstrumentObservability(d,policies)`: returns the compilation plus
  `observability` from the density module, including either a full-rank result
  or the constructive initial-state witness pair.
- `instrumentProbabilities(rho,policies)`: returns, in policy order,
  `[{paths,probabilities}]` with exact reduced rational strings.
- `INSTRUMENT_LIMITS`: exact resource envelope.

Each policy is an object containing `outcomes`, an array of
`{id,kraus,next?}` records. Each Kraus operator is a square d×d matrix.
Entries are integers or rational/decimal strings; complex entries use
`[real,imaginary]`. IDs are unique per node and simple ASCII identifiers
(1–32 characters, beginning with a letter). Node and outcome fields are
strict. Cyclic trees, malformed data, incomplete instruments and resource
limit exhaustion throw errors; they never produce partial certificates.

Bounds: dimension 2–4; depth ≤3; 16 policy settings, 24 instrument nodes and
96 total Kraus operators; 4 outcomes/node, 4 operators/outcome; 32 leaves per
setting, 64 total leaves. Scalar components of Kraus entries are exact and
bounded by 1 in magnitude; scalar strings have at most 12 characters.
Derived effects must fit the existing density module's 24-character rational
scalar cap. Valid but larger exact effects are explicitly rejected
(`DERIVED_EFFECT_SCALAR_LIMIT`) rather than rounded or mislabeled.
The empty policy catalog is valid and has no observation signature.

Example:

```js
import {instrumentProbabilities} from './quantum/instrument.mjs';
const Z = {outcomes:[
  {id:'z0',kraus:[[[1,0],[0,0]]]},
  {id:'z1',kraus:[[[0,0],[0,1]]]}
]};
const X = [[0,1],[1,0]];
const flipThenZ = {outcomes:[{id:'flip',kraus:[X],next:Z}]};
console.log(instrumentProbabilities([[1,0],[0,0]],[flipThenZ]));
// [{paths:[['flip','z0'],['flip','z1']],probabilities:['0','1']}]
```

## Verification and foundations

`node --test tests/instrument.test.mjs` covers noncommutativity and
disturbance, identical immediate effects but different instruments,
multi-Kraus paths, asymmetric adaptive branches, rank/collision witnesses in
all supported dimensions, 90 deterministic generated adaptive policies
compared against an independent direct forward Gaussian-integer state
propagation oracle, and malformed/incomplete/cyclic/resource-limit inputs.
No samples, external quantum hardware or external data are used.

The mathematical model is standard quantum-instrument and POVM theory; the
construction explicitly connects it to the existing observation-fiber
criterion, and makes no claim of historical priority. See John Watrous,
*The Theory of Quantum Information*, Cambridge University Press (2018),
chapters 1–2, for Kraus representations, quantum channels and measurement
operators: https://cs.uwaterloo.ca/~watrous/TQI/
