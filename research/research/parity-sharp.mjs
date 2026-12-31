/**
 * Complete proper-marginal calibration in an odd binary error model.
 * Exact finite construction; not an empirical probability estimator.
 */
export const PARITY_SHARP_SCHEMA = 'epg-parity-sharp/1';
function check(ok, message) { if (!ok) throw Error(message); }
const abs = z => z < 0n ? -z : z;
function gcd(a,b) {
  a=abs(a); b=abs(b);
  while(b) [a,b]=[b,a%b];
  return a;
}
function q(a,b=1n) {
  check(b!==0n,'ZERO_DENOMINATOR');
  if (b<0n) { a=-a; b=-b; }
  const d=gcd(a,b); return [a/d,b/d];
}
const add=(a,b)=>q(a[0]*b[1]+b[0]*a[1],a[1]*b[1]);
const neg=a=>[-a[0],a[1]];
const sub=(a,b)=>add(a,neg(b));
const mul=(a,b)=>q(a[0]*b[0],a[1]*b[1]);
const le=(a,b)=>a[0]*b[1]<=b[0]*a[1];
const min=(a,b)=>le(a,b)?a:b;
const max=(a,b)=>le(a,b)?b:a;
const Z=q(0n), ONE=q(1n), HALF=q(1n,2n), QUARTER=q(1n,4n), TWO=q(2n);
const fmt=([a,b])=>b===1n?String(a):a+'/'+b;
const power=([a,b],n)=>q(a**BigInt(n),b**BigInt(n));
function parse(value) {
  check(typeof value==='string'||Number.isSafeInteger(value),'INVALID_RATIONAL');
  const s=String(value);
  check(s.length<=64&&/^-?(?:\d+\/\d+|\d+\.\d+|\d+)$/.test(s),'INVALID_RATIONAL');
  if(s.includes('/'))return q(...s.split('/').map(BigInt));
  if(s.includes('.'))return q(BigInt(s.replace('.','')),10n**BigInt(s.split('.')[1].length));
  return q(BigInt(s));
}
const weight=x=>{let z=0;while(x){x&=x-1;z++;}return z;};
const pow=(a,n)=>a**BigInt(n);

/**
 * n = 3,5,7,9; 0 < p <= 1/2. pooledFalse=null leaves E[BY] unidentified.
 * A non-null pooledFalse is an extra truth-labelled calibration scalar,
 * E[BY]=(uH+uL)/2; validate it in [0,p^(n-1)].
 */
export function oddParitySharp(n,p='1/5',pooledFalse=null) {
  check(Number.isInteger(n)&&n>=3&&n<=9&&n%2===1,'ODD_N_3_TO_9');
  const P=parse(p),[a,b]=P;
  check(a>0n&&2n*a<=b,'P_OUTSIDE_RANGE');
  const U=power(P,n-1), pn=power(P,n), cMin=neg(mul(U,sub(ONE,P))), cMax=pn;
  const m=pooledFalse===null?null:parse(pooledFalse);
  check(m===null||(le(Z,m)&&le(m,U)),'POOLED_FALSE_OUTSIDE_RANGE');
  const maxU=m===null?U:min(U,mul(TWO,m));
  const minU=m===null?Z:max(Z,sub(mul(TWO,m),U));
  const gainRadius=m===null?mul(U,QUARTER):mul(min(m,sub(U,m)),HALF);
  const N=1<<n, all=N-1, masks=Array.from({length:N},(_,i)=>i);
  const scale=pow(b,n), base=masks.map(e=>pow(a,weight(e))*pow(b-a,n-weight(e)));
  const reportLaw=masks.map(e=>fmt(q(base[e]+base[e^all],2n*scale)));
  const coverage=q(base[0]+base[all],scale);
  const cache=new Map();
  let calibrationCells=0;
  function law(c) {
    const key=fmt(c);
    if(cache.has(key))return cache.get(key);
    check(le(cMin,c)&&le(c,cMax),'COEFFICIENT_OUTSIDE_RANGE');
    const [cn,cd]=c, D=scale*cd;
    const err=masks.map(e=>base[e]*cd+(weight(e)%2?-1n:1n)*cn*scale);
    check(err.every(x=>x>=0n)&&err.reduce((s,x)=>s+x,0n)===D,'ERROR_LAW_INVALID');
    // Compare complete report probabilities to the product law by cross multiplication.
    check(masks.every(e=>err[e]+err[e^all]===(base[e]+base[e^all])*cd),'OBSERVABLE_LAW_DIFFERENCE');
    check(err[0]+err[all]===(base[0]+base[all])*cd,'COVERAGE_DIFFERENCE');
    let cells=0;
    for(let selected=0;selected<all;selected++) {
      const k=weight(selected), free=all^selected;
      let outcome=selected;
      while(true) {
        let missing=free, mass=0n;
        while(true) {
          mass+=err[outcome|missing];
          if(missing===0)break;
          missing=(missing-1)&free;
        }
        const ones=weight(outcome);
        check(mass*pow(b,k)===D*pow(a,ones)*pow(b-a,k-ones),'PROPER_MARGINAL_DIFFERENCE');
        cells++;
        if(outcome===0)break;
        outcome=(outcome-1)&selected;
      }
    }
    if(calibrationCells)check(cells===calibrationCells,'CALIBRATION_COUNT_DIFFERENCE');
    calibrationCells=cells;
    const out={coefficient:key,falseUnanimity:fmt(q(err[all],D)),errorMasses:err.map(x=>fmt(q(x,D)))};
    check(out.falseUnanimity===fmt(sub(pn,c)),'FALSE_MASS_DIFFERENCE');
    cache.set(key,out);
    return out;
  }
  const extremeMin=law(cMin), extremeMax=law(cMax);
  function world(id,uH,uL) {
    const H=law(sub(pn,uH)), L=law(sub(pn,uL));
    const pooled=mul(add(uH,uL),HALF), matched=mul(pooled,HALF), screen=mul(uH,HALF);
    if(m!==null)check(fmt(pooled)===fmt(m),'POOLED_CONSTRAINT_VIOLATION');
    const gain=sub(matched,screen);
    return {id,H,L,pooledBaselineFalse:fmt(pooled),matchedFalse:fmt(matched),screenFalse:fmt(screen),gain:fmt(gain)};
  }
  const lower=world('lower',maxU,minU), upper=world('upper',minU,maxU);
  check(lower.gain===fmt(neg(gainRadius))&&upper.gain===fmt(gainRadius),'ENDPOINT_CONTRAST_DIFFERENCE');
  const symmetric=mul(pn,HALF);
  return {
    schema:PARITY_SHARP_SCHEMA,status:'constructed-exact',n,p:fmt(P),
    coefficientRange:{min:fmt(cMin),max:fmt(cMax)},
    conditionalFalseUnanimityRange:{min:'0',max:fmt(U)},
    fixedPooledBaselineFalse:m===null?null:fmt(m),
    contrastRange:{min:fmt(neg(gainRadius)),max:fmt(gainRadius)},
    originalSymmetricMaxRange:{min:fmt(neg(symmetric)),max:fmt(symmetric)},
    coverage:{baseline:fmt(coverage),screen:fmt(mul(coverage,HALF))},
    properSubsetCalibrationCells:calibrationCells,
    distinctLawsChecked:cache.size,
    allProperSubsetMarginalsVerified:true,completeObservableLawEqual:true,
    maskOrder:masks.map(e=>e.toString(2).padStart(n,'0')),
    observableReportProbabilities:reportLaw,
    singleGroupExtremalLaws:{minCoefficient:extremeMin,maxCoefficient:extremeMax},
    endpointWorlds:[lower,upper],
    assumptions:[
      'odd n; fair binary target independent of error vector',
      'all proper-subset error marginals equal product Bernoulli(p), conditional on either truth',
      'two equal-weight groups; baseline unanimity; screen retains H only',
      m===null?'pooled false acceptance is not fixed by observed records':'pooled false acceptance is an extra truth-labelled scalar constraint',
      'sharpness within this asserted model; no empirical claim'
    ]
  };
}
