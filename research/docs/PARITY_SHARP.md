# Sharp odd-parity identification

This is an exact research extension of the frozen EPG v1.0 §§6–8 and the symmetric construction in [HIGHER_ORDER.md](HIGHER_ORDER.md), not a manuscript revision, empirical finding, or novelty claim.

## Model and complete calibration characterization

Fix odd $n\ge3$, $0<p\le1/2$, and independent fair binary truth $Z$. Set $E\in\{0,1\}^n$ to be the error vector, $R_i=Z\oplus E_i$ the report vector, and $P_0(e)=p^{|e|}(1-p)^{n-|e|}$. Assume every proper-subset error marginal equals the corresponding independent Bernoulli-$p$ marginal. As in the original odd-parity construction, this calibration is conditional on either truth because the error law is independent of truth.

**Characterization.** Every compatible distribution is
$
P_c(e)=P_0(e)+c(-1)^{|e|},\qquad
-p^{n-1}(1-p)\le c\le p^n.
$

*Proof.* Let $f=P-P_0$. Each $(n-1)$-coordinate marginal equality gives $f(e\oplus e_i)=-f(e)$, with $e_i$ the $i$th unit vector. Applying this identity successively to the one-bits of $e$ gives $f(e)=f(0)(-1)^{|e|}$. Conversely, all proper marginals cancel by summing one omitted bit; normalization cancels by the same pairing. Among even-parity cells, the least product mass for odd $n$ is $p^{n-1}(1-p)$, and among odd cells it is $p^n$. Their lower-bound constraints are necessary and sufficient for nonnegativity. Since $n$ is odd, complementation reverses parity and therefore the observed report law $P(R=r)=\{P_c(r)+P_c(\mathbf1-r)\}/2$ is invariant in $c$. □

Conditional unanimity coverage is $\kappa=(1-p)^n+p^n$, and false unanimity $u=P_c(\mathbf1)=p^n-c$ ranges sharply over $[0,U]$, where $U=p^{n-1}$.

## Sharp screen contrast

Use equal-weight declared groups H and L, baseline unanimity $B$, and screen $T=B\,\mathbf1_H$. Then $b=\kappa,t=\kappa/2$. For conditional false-unanimity masses $u_H,u_L$, pooled false acceptance is $m=E[BY]=(u_H+u_L)/2$. Matched thinning accepts false cases with mass $m/2$, while screening accepts false cases with mass $u_H/2$, giving
$
\Delta=(u_L-u_H)/4=(m-u_H)/2.
$

**Without an extra pooled false-mass constraint**, the two groups independently choose their parity coefficients in the characterized interval. Thus the sharp gain interval is $[-U/4,+U/4]$: assign opposite extrema to H and L, swap them for the opposite endpoint, then mix to reach all intermediate values. The two endpoint populations have the same pooled false mass $U/2$, even though that scalar was not externally constrained.

**With additional truth-labelled pooled false mass $m$**, feasibility requires $0\le m\le U$ and $u_H\in[\max(0,2m-U),\min(U,2m)]$, with $u_L=2m-u_H$. Substitution gives the sharp range
$
[-\min(m,U-m)/2,\;+\min(m,U-m)/2].
$
The endpoints are attained by the extreme admissible choices for $u_H$. Convex mixtures preserve the extra constraint and attain intermediate values. If $m=p^n$, then $p\le1/2$ ensures $m\le U/2$, so this recovers the symmetric construction's maximal interval $[-p^n/2,+p^n/2]$. In particular, the unrestricted and original symmetric maxima coincide at $p=1/2$, but unrestricted is strictly larger when $p<1/2$. The extra scalar is truth-labelled; it is not identifiable merely from unlabelled observations.

| n | p | Unrestricted contrast | Original symmetric maximum contrast |
|---:|---:|---:|---:|
| 3 | 1/5 | ±1/100 | ±1/250 |
| 5 | 1/5 | ±1/2500 | ±1/6250 |
| 7 | 1/5 | ±1/62500 | ±1/156250 |
| 9 | 1/5 | ±1/1562500 | ±1/3906250 |

Magnitude still decreases with dimension at fixed p. The result identifies a precise model ambiguity and does not allege a material real-world effect.

## Executable reference

The module [research/parity-sharp.mjs](../research/parity-sharp.mjs) accepts odd n in {3,5,7,9}, exact p strings or safe integers, and an optional exact pooled baseline false mass (null leaves it unrestricted). Rational strings are integers, fractions or ordinary decimals bounded at 64 characters. Fractional Number inputs and exponents are rejected.

```js
import { oddParitySharp } from '../research/parity-sharp.mjs';
oddParitySharp(3,'1/5').contrastRange
// {min:'-1/100', max:'1/100'}
oddParitySharp(3,'1/5','1/125').contrastRange
// {min:'-1/250', max:'1/250'}
```

The result contains canonical mask order, full observable report probabilities, exact extrema of the single-group parity coefficient and false masses, plus two attainable world witnesses for the requested contrast interval. A fixed pooled constraint restricts world witnesses, while the reported single-group extrema and unrestricted single-group range still describe the original calibrated family. The code checks every constructed law's normalization, nonnegative masses, complete report law, unanimity coverage, and every proper-subset marginal through exact integer common-denominator arithmetic. Both endpoint-world gains are then recomputed from their pooled and screened false masses. At most four distinct laws need checking per call. The all-proper-subset cell count is 3^n − 2^n.

Independent tests enumerate admissible parity-coefficient grid points for p=1/5 and p=1/2 and n=3,5,7,9. They independently construct masks as strings, group every coordinate projection, compare exact endpoint distributions and complete observed probabilities, enumerate all paired coefficients on the grid, and check the fixed-m constraint and original symmetric fixture. This grid oracle is not a proof of completeness for arbitrary continuous coefficients; the algebraic characterization above establishes that. Reproduce with:

```sh
node --test tests/parity-sharp.test.mjs
```

All statements concern the declared model under its fair binary target and calibration premises. They do not claim empirical risk superiority, identify hidden labels, guarantee independent sources, or establish that all real-world distributions satisfy the model. The exact implementation and tests are not a general machine-checked probability proof.
