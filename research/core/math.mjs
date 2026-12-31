// Scientific functions return JSON-safe reduced rational strings.
// § and S references follow Aria Fani, EPG 1.0 and its supplement.
function check(ok, message='Invalid input') {
  if (!ok) throw new RangeError(message)
}

class Rational {
  constructor(n, d=1n) {
    check(d !== 0n,'Zero denominator')
    if (d < 0n) { n = -n; d = -d }
    let a = n < 0n ? -n : n, b = d
    while (b) [a,b] = [b,a%b]
    this.n = n/a
    this.d = d/a
  }
  add(x) { const {n,d}=Q(x); return new Rational(this.n*d+n*this.d, this.d*d) }
  sub(x) { return this.add(Q(x).mul(-1)) }
  mul(x) { const {n,d}=Q(x); return new Rational(this.n*n,this.d*d) }
  div(x) { const {n,d}=Q(x); return new Rational(this.n*d,this.d*n) }
  le(x) { const {n,d}=Q(x); return this.n*d <= n*this.d }
  toString() { return this.d===1n ? String(this.n) : this.n+'/'+this.d }
}
function Q(value) {
  if (value instanceof Rational) return value
  check(typeof value==='string' || (typeof value==='number' && Math.abs(value)<=Number.MAX_SAFE_INTEGER),'Expected decimal or fraction')
  const s = String(value)
  check(s.length<=80 && /^-?(?:\d+\/\d+|\d+|\d*\.\d+)$/.test(s),'Use a decimal or fraction')
  if(s.includes('/')) return new Rational(...s.split('/').map(BigInt))
  return new Rational(BigInt(s.replace('.','')),10n**BigInt(s.split('.')[1]?.length ?? 0))
}
const zero=Q(0), one=Q(1), min=(a,b)=>a.le(b)?a:b, max=(a,b)=>a.le(b)?b:a
function prob(x) {
  const v=Q(x)
  check(zero.le(v)&&v.le(one),'Probability outside [0,1]')
  return v
}
const ratio=(x,y)=>y.n?x.div(y):null
function emit(x) {
  if(x instanceof Rational) return x.toString()
  if(Array.isArray(x)) return x.map(emit)
  if(x && typeof x==='object') return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,emit(v)]))
  return x
}
/** For display only. */
export function number(x) { const {n,d}=Q(x); return Number(n)/Number(d) }

// §3. Restrict observations and answers to scalar labels with exact equality.
const scalar=x=>typeof x==='boolean'||Number.isSafeInteger(x)||(typeof x==='string'&&x.length<=1024)
export function observe(histories,e) {
  check(Array.isArray(histories)&&histories.length>0&&histories.length<=10000&&scalar(e),'Invalid history space or observation')
  const ids=new Set(), groups=new Map(), fiber=[]
  let safe
  for(const h of histories) {
    check(h && scalar(h.id) && !ids.has(h.id) && scalar(h.observation) && scalar(h.target)
      && Array.isArray(h.safe) && h.safe.length<=128 && h.safe.every(scalar),'Malformed or duplicate history')
    ids.add(h.id)
    if(!groups.has(h.observation)) groups.set(h.observation,new Set())
    groups.get(h.observation).add(h.target)
    if(h.observation===e) {
      fiber.push(h.id)
      const allowed=new Set(h.safe)
      safe=safe===undefined?[...allowed]:safe.filter(x=>allowed.has(x))
    }
  }
  const answers=[...(groups.get(e)??[])]
  return {fiber,answers,safe:safe??[],status:!fiber.length?'inconsistent':answers.length===1?'identified':'ambiguous',
    identifiable:[...groups.values()].every(set=>set.size===1)}
}

// §5. All masses are per eligible case. A marginal pair of counts is insufficient
// to check nesting, so the raw-data adapter enforces T <= B on each record.
export function contrast(b,t,baselineFalse,screenFalse) {
  ;[b,t,baselineFalse,screenFalse]=[b,t,baselineFalse,screenFalse].map(prob)
  const removed=b.sub(t), f=baselineFalse.sub(screenFalse)
  check(t.le(b)&&screenFalse.le(t)&&zero.le(f)&&f.le(removed),'Incompatible nested gate masses')
  const rK=ratio(screenFalse,t), rR=ratio(f,removed), rB=ratio(baselineFalse,b)
  const matchedFalse=rB?.mul(t)??null, bound=ratio(t.mul(removed),b)
  return emit({b,t,baselineFalse,matchedFalse,screenFalse,gain:matchedFalse?.sub(screenFalse)??null,
    rK,rR,rB,bound,conditionalGain:rK&&rR?bound.mul(rR.sub(rK)):null,
    baselineTrue:b.sub(baselineFalse),screenTrue:t.sub(screenFalse),matchedTrue:b.n?t.sub(matchedFalse):null})
}
export function screening(b,t,rK,rR) {
  ;[b,t,rK,rR]=[b,t,rK,rR].map(prob)
  check(t.le(b),'Screened coverage exceeds baseline')
  const kept=t.mul(rK)
  return contrast(b,t,kept.add(b.sub(t).mul(rR)),kept)
}
export function empirical(rows) {
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=100000,'Expected 1–100000 resolved rows')
  let b=0,t=0,bf=0,tf=0
  for(const row of rows) {
    check(row && [row.B,row.T,row.Y].every(v=>v===0||v===1) && row.T<=row.B,'Expected nested binary B,T and resolved Y')
    b+=row.B; t+=row.T; bf+=row.B*row.Y; tf+=row.T*row.Y
  }
  return contrast(...[b,t,bf,tf].map(x=>Q(x).div(rows.length)))
}

// §7. Compute the feasible interval for u, then transform by G = κp - u.
export function bounds(kappa,M,p) {
  ;[kappa,M,p]=[kappa,M,p].map(prob)
  const split=one.sub(kappa)
  check(M.mul(2).le(split)&&(!split.n||M.n),'Impossible minority mass')
  const uMin=max(zero,p.sub(split).add(M)), uMax=min(kappa,p.sub(M))
  check(uMin.le(uMax),'Incompatible calibration')
  return emit([kappa.mul(p).sub(uMax),kappa.mul(p).sub(uMin)])
}

// S1.1. The tilted distribution attaining the minimum has support j,j+1.
// Its untilted remainder at n must be nonnegative for feasible moments.
export function moments(n,p,c) {
  check(Number.isInteger(n)&&n>=2&&n<=10000)
  ;[p,c]=[p,c].map(prob)
  check(c.le(p),'Joint error exceeds mean error')
  function lower(x,y) {
    const r=one.sub(x)
    if(!r.n) {check(!one.sub(y).n); return zero}
    const m=x.sub(y).mul(n-1).div(r)
    check(zero.le(m)&&m.le(n-1),'Infeasible moments')
    const j=Math.min(n-2,Number(m.n/m.d))
    const a=r.mul(n).mul(Q(j+1).sub(m)).div(n-j)
    const b=r.mul(n).mul(m.sub(j)).div(n-j-1)
    const u=one.sub(a).sub(b)
    check(zero.le(u),'Infeasible moments')
    return x.mul(j===0?a:zero).sub(r.mul(u))
  }
  return emit([lower(p,c),lower(one.sub(p),one.sub(p.mul(2)).add(c)).mul(-1)])
}

// §6. Generate every error mask, including zero-mass masks. Pair cells
// are conditional on truth, hence identical for both values of the fair bit.
const masks=Array.from({length:64},(_,i)=>i.toString(2).padStart(6,'0'))
const count=bits=>bits.split('1').length-1
const sizes=Array.from({length:7},(_,k)=>masks.filter(m=>count(m)===k).length)
function group(weights,scale) {
  const reports=Object.fromEntries(masks.map(m=>[m,zero]))
  const matrix=Array.from({length:6},()=>Array(6).fill(zero))
  const pairCells={}
  let triple=zero,M=zero
  for(const [index,mask] of masks.entries()) {
    const k=count(mask), mass=weights[k].div(scale*sizes[k])
    for(const vote of [mask,masks[63-index]]) reports[vote]=reports[vote].add(mass.div(2))
    M=M.add(mass.mul(Math.min(k,6-k)).div(6))
    if(mask.startsWith('111')) triple=triple.add(mass)
    for(let i=0;i<6;i++) for(let j=0;j<6;j++) {
      if(mask[i]==='1'&&mask[j]==='1') matrix[i][j]=matrix[i][j].add(mass)
      if(j>i) {
        const key=i+','+j+','+mask[i]+mask[j]
        pairCells[key]=(pairCells[key]??zero).add(mass)
      }
    }
  }
  const p=matrix[0][0], kappa=reports['000000'].add(reports['111111']), u=weights[6].div(scale)
  return {weights,scale,reports,matrix,pairCells,triple,M,p,kappa,u,risk:ratio(u,kappa),
    gain:kappa.mul(p).sub(u),bounds:bounds(kappa,M,p)}
}
export function twin(mix='0') {
  mix=prob(mix)
  const A=[4,48,6,0,0,0,2], D=[6,45,6,0,0,3,0]
  const blend=(a,b)=>group(a.map((v,k)=>mix.mul(b[k]-v).add(v)),60)
  const H=blend(A,D), L=blend(D,A)
  const screen=contrast(H.kappa.add(L.kappa).div(2),H.kappa.div(2),H.u.add(L.u).div(2),H.u.div(2))
  const radius=H.p.sub(H.M).div(4)
  return emit({mix,H,L,screen,interval:[radius.mul(-1),radius]})
}
export function extreme() { return emit(group([0,24,0,0,0,0,1].map(Q),25)) }

// §8. The available joint masses are sufficient even under selection on truth.
export function acquisition(p,trueMass,falseMass) {
  ;[p,trueMass,falseMass]=[p,trueMass,falseMass].map(prob)
  check(falseMass.le(p)&&trueMass.le(one.sub(p)),'Incompatible first-report masses')
  const coverage=trueMass.add(falseMass),matchedFalse=coverage.mul(p)
  return emit({coverage,trueMass,falseMass,matchedFalse,gain:matchedFalse.sub(falseMass),risk:ratio(falseMass,coverage)})
}
export function twoSource(p,q,c,d,alpha=1) {
  ;[p,q,c,d,alpha]=[p,q,c,d,alpha].map(prob)
  const a=one.sub(p).sub(q).add(c)
  check(d.le(c)&&c.le(min(p,q))&&zero.le(a),'Inconsistent joint table')
  return {...acquisition(p,alpha.mul(a),alpha.mul(d)),...emit({a,gamma:ratio(c,p.mul(q))})}
}

// Experimental extension. Draw from one gate uniform and one label uniform.
// Compare integer words directly to rational thresholds, with no float conversion.
export function simulate(b,t,rK,rR,seed,n) {
  ;[b,t,rK,rR]=[b,t,rK,rR].map(prob)
  check(Number.isInteger(seed)&&seed>=0&&seed<2**32&&Number.isInteger(n)&&n>=1&&n<=100000,'Use a uint32 seed and 1–100000 cases')
  const expected=screening(b,t,rK,rR)
  let state=seed
  function draw() {
    state=(state+0x6D2B79F5)>>>0
    let x=Math.imul(state^(state>>>15),1|state)
    x^=x+Math.imul(x^(x>>>7),61|x)
    return BigInt((x^(x>>>14))>>>0)
  }
  const below=(word,v)=>word*v.d < 4294967296n*v.n
  const counts={baseline:0,screened:0,baselineFalse:0,screenFalse:0}
  for(let i=0;i<n;i++) {
    const gate=draw(), label=draw()
    if(!below(gate,b)) continue
    const keep=below(gate,t), error=below(label,keep?rK:rR)
    counts.baseline++; counts.screened+=Number(keep)
    counts.baselineFalse+=Number(error); counts.screenFalse+=Number(error&&keep)
  }
  return {seed,n,algorithm:'Mulberry32',counts,expected,inputs:emit({b,t,rK,rR}),
    screen:contrast(...Object.values(counts).map(v=>Q(v).div(n)))}
}
