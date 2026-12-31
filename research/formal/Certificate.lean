import Std

/-!
A dependency-free, executable certificate checker for deterministic finite
inquiry. Naturals are interned IDs; the bridge must preserve typed equality.
This file checks certificates against the supplied rows, not the adequacy of
those rows or optimality of a plan.
-/

namespace EPG.Certificate

structure Row where
  target : Nat
  answers : List Nat
deriving Repr, DecidableEq

/-- The serialized catalog has a fixed width and at least one compatible row. -/
def rowShape (width : Nat) (rows : List Row) : Bool :=
  !rows.isEmpty && rows.all (fun r => r.answers.length == width)

/-- The selected sequence has only in-range coordinate indices.
    Repeated indices are permitted here; they add no distinguishing power. -/
def selectionShape (width : Nat) (selected : List Nat) : Bool :=
  selected.all (fun j => decide (j < width))

def signature (selected : List Nat) (r : Row) : List (Option Nat) :=
  selected.map (fun j => r.answers.get? j)

/-- A pair is admissible iff different target IDs have different signatures. -/
def checkPair (selected : List Nat) (r s : Row) : Bool :=
  decide (r.target ≠ s.target → signature selected r ≠ signature selected s)

def checkSelected (width : Nat) (rows : List Row) (selected : List Nat) : Bool :=
  rowShape width rows &&
    (selectionShape width selected &&
      rows.all (fun r => rows.all (fun s => checkPair selected r s)))

/-- Executable list quantification agrees with membership quantification. -/
theorem all_true_iff {α : Type} (xs : List α) (p : α → Bool) :
    xs.all p = true ↔ ∀ x ∈ xs, p x = true := by
  induction xs with
  | nil => simp
  | cons a as ih =>
    simp only [List.all_cons, Bool.and_eq_true, ih, List.mem_cons]
    constructor
    · intro h x hx
      rcases hx with rfl | hm
      · exact h.1
      · exact h.2 x hm
    · intro h
      exact ⟨h a (Or.inl rfl), fun x hm => h x (Or.inr hm)⟩

theorem check_pair_iff (selected : List Nat) (r s : Row) :
    checkPair selected r s = true ↔
      (r.target ≠ s.target → signature selected r ≠ signature selected s) := by
  simp [checkPair]
  constructor
  · intro h hn
    rcases h with he | hs
    · exact False.elim (hn he)
    · exact hs
  · intro h
    by_cases he : r.target = s.target
    · exact Or.inl he
    · exact Or.inr (h he)

/-- Completeness and soundness relative to the supplied finite table.
    Acceptance is exactly well-shaped input and no cross-target collision. -/
theorem check_selected_iff (width : Nat) (rows : List Row) (selected : List Nat) :
    checkSelected width rows selected = true ↔
      rowShape width rows = true ∧ selectionShape width selected = true ∧
        ∀ r ∈ rows, ∀ s ∈ rows,
          r.target ≠ s.target → signature selected r ≠ signature selected s := by
  simp only [checkSelected, Bool.and_eq_true, all_true_iff, check_pair_iff]

/-- The accepted signature determines the target for any supplied row pair. -/
theorem check_selected_target_constant
    (width : Nat) (rows : List Row) (selected : List Nat)
    (r s : Row) (hr : r ∈ rows) (hs : s ∈ rows)
    (accepted : checkSelected width rows selected = true)
    (same : signature selected r = signature selected s) :
    r.target = s.target := by
  have h := (check_selected_iff width rows selected).mp accepted
  by_cases sameTarget : r.target = s.target
  · exact sameTarget
  · exact False.elim (h.2.2 r hr s hs sameTarget same)

/-- Adaptive certificate in interned coordinate and answer IDs.
    Only reachable paths need certify outcomes of supplied rows. -/
inductive Tree where
  | leaf (label : Nat)
  | ask (coordinate : Nat) (branches : List (Nat × Tree))

/-- Distinct outgoing answer keys prevent ambiguous lookup. -/
def uniqueBranchKeys (branches : List (Nat × Tree)) : Bool :=
  let keys := branches.map Prod.fst
  keys.eraseDups.length == keys.length

/-- Fuel is consumed for every walked node, including the leaf.
    Repetitions of a coordinate are invalid along each visited path. -/
def walkTree (width : Nat) : Nat → List Nat → Row → Tree → Option Nat
  | 0, _, _, _ => none
  | _ + 1, _, _, .leaf label => some label
  | fuel + 1, used, r, .ask j branches =>
    if j < width then
      if used.contains j || !(uniqueBranchKeys branches) then none
      else
        match r.answers.get? j with
        | none => none
        | some answer =>
          match branches.find? (fun branch => branch.1 == answer) with
          | none => none
          | some branch => walkTree width fuel (j :: used) r branch.2
    else none

def evaluateTree (width fuel : Nat) (r : Row) (tree : Tree) : Option Nat :=
  walkTree width fuel [] r tree

def checkTree (width fuel : Nat) (rows : List Row) (tree : Tree) : Bool :=
  rowShape width rows &&
    rows.all (fun r => decide (evaluateTree width fuel r tree = some r.target))

/-- Adaptive acceptance iff all supplied rows reach matching leaves within
    fuel, via unambiguous, in-range, nonrepeating visited branches.
    This does not prove minimum cost or safety beyond the supplied table. -/
theorem check_tree_iff (width fuel : Nat) (rows : List Row) (tree : Tree) :
    checkTree width fuel rows tree = true ↔
      rowShape width rows = true ∧
        ∀ r ∈ rows, evaluateTree width fuel r tree = some r.target := by
  simp [checkTree, all_true_iff]

theorem check_tree_sound
    (width fuel : Nat) (rows : List Row) (tree : Tree)
    (accepted : checkTree width fuel rows tree = true) (r : Row)
    (hr : r ∈ rows) : evaluateTree width fuel r tree = some r.target :=
  ((check_tree_iff width fuel rows tree).mp accepted).2 r hr

/-- Finite fixtures, encoded as natural IDs for already-interned values. -/
def parityRows : List Row := [
  ⟨0, [0,0]⟩, ⟨0, [1,1]⟩, ⟨1, [0,1]⟩, ⟨1, [1,0]⟩
]

def parityTree : Tree :=
  .ask 0 [
    (0, .ask 1 [(0, .leaf 0), (1, .leaf 1)]),
    (1, .ask 1 [(0, .leaf 1), (1, .leaf 0)])
  ]

#eval checkSelected 2 parityRows [0,1]
#eval checkSelected 2 parityRows [0]
#eval checkSelected 2 parityRows [2]
#eval checkSelected 2 [] [0,1]
#eval checkTree 2 3 parityRows parityTree
#eval checkTree 2 2 parityRows parityTree
#eval checkTree 2 3 parityRows (.leaf 0)
#eval checkTree 2 3 parityRows (.ask 0 [(0, .leaf 0), (0, .leaf 1)])
#eval checkTree 2 3 parityRows (.ask 0 [(0, .ask 0 [(0, .leaf 0)]), (1, .leaf 1)])

theorem fixture_checks :
    checkSelected 2 parityRows [0,1] = true ∧
    checkSelected 2 parityRows [0] = false ∧
    checkSelected 2 parityRows [2] = false ∧
    checkSelected 2 [] [0,1] = false ∧
    checkTree 2 3 parityRows parityTree = true ∧
    checkTree 2 2 parityRows parityTree = false ∧
    checkTree 2 3 parityRows (.leaf 0) = false ∧
    checkTree 2 3 parityRows (.ask 0 [(0, .leaf 0), (0, .leaf 1)]) = false ∧
    checkTree 2 3 parityRows (.ask 0 [(0, .ask 0 [(0, .leaf 0)]), (1, .leaf 1)]) = false := by
  decide

end EPG.Certificate

#print axioms EPG.Certificate.all_true_iff
#print axioms EPG.Certificate.check_pair_iff
#print axioms EPG.Certificate.check_selected_iff
#print axioms EPG.Certificate.check_selected_target_constant
#print axioms EPG.Certificate.check_tree_iff
#print axioms EPG.Certificate.check_tree_sound
#print axioms EPG.Certificate.fixture_checks
