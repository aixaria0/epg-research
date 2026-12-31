# Executable finite inquiry certificate checker (Lean 4.12)

`formal/Certificate.lean` is a dependency-free Lean implementation of a small
deterministic certificate checker. Unlike the abstract factorization and
support theorems, both checker functions compute Boolean answers on explicit
finite data.

## Contract

All IDs are natural numbers. A caller must intern canonical typed target and
answer labels injectively and order question IDs consistently before forming
the table. The checker does not infer or check that external encoding.

```lean
import formal.Certificate
open EPG.Certificate

def rows : List Row := [
  ⟨0, [0,0]⟩, ⟨0, [1,1]⟩, ⟨1, [0,1]⟩, ⟨1, [1,0]⟩
]
#eval checkSelected 2 rows [0,1] -- true
#eval checkSelected 2 rows [0]   -- false

def plan : Tree :=
  .ask 0 [
    (0, .ask 1 [(0, .leaf 0), (1, .leaf 1)]),
    (1, .ask 1 [(0, .leaf 1), (1, .leaf 0)])
  ]
#eval checkTree 2 3 rows plan  -- true
#eval checkTree 2 2 rows plan  -- false (insufficient fuel)
```

- `Row` has fields `target : Nat`, `answers : List Nat`. Empty row tables
  are rejected; each answer list must have exactly the supplied width.
- `checkSelected (width : Nat) (rows : List Row) (selected : List Nat) : Bool`
  checks that selected indices are in range and every pair of different targets
  has distinct selected answer signatures. Repeated selected indices are legal
  but do not add information. An empty selection may pass on a nonempty
  single-target table. The signature is a list of optional answers; valid
  width/index checks ensure that selected entries exist.
- `Tree.leaf (label : Nat)` and
  `Tree.ask (coordinate : Nat) (branches : List (Nat × Tree))` represent an
  adaptive plan.
- `checkTree (width fuel : Nat) (rows : List Row) (tree : Tree) : Bool`
  evaluates the tree separately on every row. Fuel counts visited nodes,
  including the leaf; width + 1 suffices for a valid nonrepeating tree within
  the full catalog. Every visited ask must use an in-range coordinate, must not
  repeat a previously asked coordinate on that path, must have unique outgoing
  answer keys, and must include a branch for the row's actual selected answer.
  Wrong leaves, missing branches, duplicate answer keys, repeated questions,
  out-of-range coordinates and exhausted fuel reject affected rows. Unreachable
  subtrees need not be validated, as they do not participate in the finite
  model's guarantee. This checker does not certify the stated resource cost of
  a plan or optimality. It also does not acquire observations.

## Formal claims

| Theorem | Checked conclusion |
| --- | --- |
| `all_true_iff` | Boolean list quantification agrees with membership quantification. |
| `check_pair_iff` | Pair check is true iff unequal targets imply unequal signatures. |
| `check_selected_iff` | Acceptance iff shape checks pass and all cross-target pairs have different signatures. |
| `check_selected_target_constant` | Accepted signatures determine targets on the supplied table. |
| `check_tree_iff` | Acceptance iff shape check passes and the actual interpreter returns the correct label for every supplied row. |
| `check_tree_sound` | Any supplied row has a correct interpreted leaf when accepted. |
| `fixture_checks` | Two positive and seven negative finite outcomes by ordinary Lean decision procedure. |

No completeness beyond the supplied finite observations is implied: a missing
history, a faulty typed-value encoding, incorrect costs or an inadmissible
measurement can invalidate an external certificate. The tree theorem is
correctness of evaluation, not minimum-cost planning. Neither theorem proves
the JavaScript implementation refines these Lean functions; any bridge
comparison is separately scoped to actually tested inputs.

## Reproduction and exact evidence

```sh
lean --version
lean formal/Certificate.lean
```

To consume the checker as a compiled module in a temporary checkout, compile
`lean -o formal/Certificate.olean formal/Certificate.lean` from the checkout
root, then set `LEAN_PATH` to that checkout root when checking a driver whose
first line is `import formal.Certificate`. Alternatively concatenate the
checker and a generated driver using only safe numeric literals and fixed
constructor names, and invoke `lean --stdin`; the checker itself prints nine
fixture booleans and the axiom inventory.

Direct machine check used the official Lean 4.12.0 Linux x86_64 release
(commit dc2533473114), with official release archive SHA-256
`2659fc3bfb3955c118e727346c4d894799c69cfbbc2238f6d625fd4f5ad2d929`.
The exact compiler stdin and Termux source have SHA-256
`3dcecc672f9cfaed7ab692994731bd101d9e96d10345bb77bd71c77b3d299522`.

Exit code 0; observed fixture output (in source order):

```text
true
false
false
false
true
false
false
false
false
```

Axiom output contains only standard Lean foundations:

| Theorem | Dependencies |
| --- | --- |
| all_true_iff | propext, Quot.sound |
| check_pair_iff | propext |
| check_selected_iff | propext, Quot.sound |
| check_selected_target_constant | propext, Quot.sound |
| check_tree_iff | propext, Quot.sound |
| check_tree_sound | propext, Quot.sound |
| fixture_checks | none |

No custom axioms or admitted proofs. No hosted result is implied by this
direct invocation; qualification at any integrated release revision must be
reported separately.
