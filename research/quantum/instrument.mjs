// Finite adaptive quantum instruments over Q(i). No real-hardware execution.
import {validatePOVMs,densityProbabilities,analyzePOVMObservability} from './density.mjs';
const fail=(ok,code)=>{if(!ok)throw new RangeError(code)};
const abs=x=>x<0n?-x:x;
function gcd(a,b){a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a}
class R{
 constructor(n,d=1n){fail(d!==0n,'ZERO_DENOMINATOR');if(d<0n){n=-n;d=-d}const g=gcd(n,d);this.n=n/g;this.d=d/g}
 add(b){return new R(this.n*b.d+b.n*this.d,this.d*b.d)}
 neg(){return new R(-this.n,this.d)}
 sub(b){return this.add(b.neg())}
 mul(b){return new R(this.n*b.n,this.d*b.d)}
 eq(b){return this.n===b.n&&this.d===b.d}
 str(){return this.d===1n?String(this.n):this.n+'/'+this.d}
}
const Z=new R(0n),O=new R(1n);
class C{
 constructor(re=Z,im=Z){this.re=re;this.im=im}
 add(b){return new C(this.re.add(b.re),this.im.add(b.im))}
 mul(b){return new C(this.re.mul(b.re).sub(this.im.mul(b.im)),this.re.mul(b.im).add(this.im.mul(b.re)))}
 conj(){return new C(this.re,this.im.neg())}
 eq(b){return this.re.eq(b.re)&&this.im.eq(b.im)}
 str(){return [this.re.str(),this.im.str()]}
}
const CZ=new C(),CO=new C(O);
function array(v,max,exact=null){
 fail(Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length<=max&&(exact===null||v.length===exact),'INVALID_ARRAY');
 fail(Reflect.ownKeys(v).length===v.length+1,'INVALID_ARRAY');
 for(let i=0;i<v.length;i++){const p=Object.getOwnPropertyDescriptor(v,String(i));fail(p?.enumerable&&Object.hasOwn(p,'value'),'INVALID_ARRAY')}
 return v;
}
function record(v,required,optional=[]){
 fail(v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v)),'INVALID_RECORD');
 const keys=Reflect.ownKeys(v);
 fail(required.every(k=>Object.hasOwn(v,k))&&keys.every(k=>typeof k==='string'&&(required.includes(k)||optional.includes(k))&&Object.getOwnPropertyDescriptor(v,k)?.enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),'value')),'INVALID_RECORD');
}
function rational(v){
 if(typeof v==='number'){fail(Number.isSafeInteger(v)&&Math.abs(v)<=1,'EXPECTED_BOUNDED_EXACT_RATIONAL');return new R(BigInt(v))}
 fail(typeof v==='string'&&v.length<=12&&/^-?(?:\d+\/\d+|\d+|\d*\.\d+)$/.test(v),'EXPECTED_BOUNDED_EXACT_RATIONAL');
 let r;
 if(v.includes('/')){const [n,d]=v.split('/').map(BigInt);r=new R(n,d)}
 else{const f=v.split('.')[1];r=f===undefined?new R(BigInt(v)):new R(BigInt(v.replace('.','')),10n**BigInt(f.length))}
 fail(abs(r.n)<=r.d,'KRAUS_COMPONENT_OUTSIDE_UNIT_INTERVAL');return r;
}
function complex(v){if(Array.isArray(v)){const a=array(v,2,2);return new C(rational(a[0]),rational(a[1]))}return new C(rational(v))}
const mat=(d,f)=>Array.from({length:d},(_,i)=>Array.from({length:d},(_,j)=>f(i,j)));
const ident=d=>mat(d,(i,j)=>i===j?CO:CZ);
const zero=d=>mat(d,()=>CZ);
const canonical=a=>a.map(row=>row.map(x=>x.str()));
function matrix(v,d){return array(v,d,d).map(row=>array(row,d,d).map(complex))}
function add(a,b){return mat(a.length,(i,j)=>a[i][j].add(b[i][j]))}
function mul(a,b){return mat(a.length,(i,j)=>a[i].reduce((s,x,k)=>s.add(x.mul(b[k][j])),CZ))}
function dagger(a){return mat(a.length,(i,j)=>a[j][i].conj())}
function adjoint(ks,e){const d=e.length;return ks.reduce((s,k)=>add(s,mul(mul(dagger(k),e),k)),zero(d))}
function dimension(d){fail(Number.isInteger(d)&&d>=2&&d<=4,'UNSUPPORTED_DIMENSION');return d}
function eq(a,b){return a.every((row,i)=>row.every((x,j)=>x.eq(b[i][j])))}
function safeId(id){fail(typeof id==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(id),'INVALID_OUTCOME_ID');return id}
export const INSTRUMENT_LIMITS=Object.freeze({maxDepth:3,maxOutcomes:4,maxKrausPerOutcome:4,maxNodes:24,maxKrausTotal:96,maxSettings:16,maxLeavesPerSetting:32,maxLeavesTotal:64,maxKrausScalarChars:12,maxDerivedEffectScalarChars:24});
function parseNode(raw,d,ctx,depth,ancestors){
 fail(depth<=INSTRUMENT_LIMITS.maxDepth,'POLICY_DEPTH_LIMIT');
 fail(!ancestors.has(raw),'CYCLIC_POLICY');
 fail(++ctx.nodes<=INSTRUMENT_LIMITS.maxNodes,'POLICY_NODE_LIMIT');
 record(raw,['outcomes']);
 const outs=array(raw.outcomes,INSTRUMENT_LIMITS.maxOutcomes);fail(outs.length>0,'EMPTY_INSTRUMENT');
 const seen=new Set(),nextAncestors=new Set(ancestors).add(raw);
 const parsed=outs.map(o=>{
  record(o,['id','kraus'],['next']);
  const id=safeId(o.id);fail(!seen.has(id),'DUPLICATE_OUTCOME_ID');seen.add(id);
  const ks=array(o.kraus,INSTRUMENT_LIMITS.maxKrausPerOutcome);
  fail(ks.length>0,'EMPTY_KRAUS_LIST');
  ctx.operators+=ks.length;fail(ctx.operators<=INSTRUMENT_LIMITS.maxKrausTotal,'POLICY_OPERATOR_LIMIT');
  const kraus=ks.map(k=>matrix(k,d));
  const next=Object.hasOwn(o,'next')?parseNode(o.next,d,ctx,depth+1,nextAncestors):null;
  if(!next){ctx.leaves++;fail(ctx.leaves<=INSTRUMENT_LIMITS.maxLeavesTotal&&ctx.leaves-ctx.leafStart<=INSTRUMENT_LIMITS.maxLeavesPerSetting,'POLICY_LEAF_LIMIT')}
  return {id,kraus,next};
 });
 const total=parsed.reduce((s,o)=>add(s,adjoint(o.kraus,ident(d))),zero(d));
 fail(eq(total,ident(d)),'INSTRUMENT_NOT_COMPLETE');
 return parsed;
}
function leafEffects(node,d){
 const leaves=[];
 for(const o of node){
  if(o.next)for(const child of leafEffects(o.next,d))leaves.push({path:[o.id,...child.path],effect:adjoint(o.kraus,child.effect)});
  else leaves.push({path:[o.id],effect:adjoint(o.kraus,ident(d))});
 }
 return leaves;
}
function exportEffect(e){
 const m=canonical(e);
 fail(m.every(row=>row.every(pair=>pair.every(v=>v.length<=INSTRUMENT_LIMITS.maxDerivedEffectScalarChars))),'DERIVED_EFFECT_SCALAR_LIMIT');
 return m;
}
function compile(d,raw){
 dimension(d);const policies=array(raw,INSTRUMENT_LIMITS.maxSettings);
 const ctx={nodes:0,operators:0,leaves:0,leafStart:0};
 const settings=policies.map(policy=>{
  ctx.leafStart=ctx.leaves;
  const tree=parseNode(policy,d,ctx,1,new Set());
  const leaves=leafEffects(tree,d);
  return {paths:leaves.map(x=>x.path),effects:leaves.map(x=>exportEffect(x.effect))};
 });
 const povms=settings.map(x=>x.effects);
 // Independent PSD, Hermiticity and completeness checks on each derived leaf
 // POVM use the already-qualified exact density validation.
 validatePOVMs(d,povms);
 return {dimension:d,settings,counts:{nodes:ctx.nodes,operators:ctx.operators,leaves:ctx.leaves}};
}
export function compileInstrumentPolicies(d,policies){return compile(d,policies)}
export function analyzeInstrumentObservability(d,policies){
 const compiled=compile(d,policies);
 return {...compiled,observability:analyzePOVMObservability(d,compiled.settings.map(s=>s.effects))};
}
export function instrumentProbabilities(rho,policies){
 const d=dimension(array(rho,4).length),compiled=compile(d,policies);
 const distributions=densityProbabilities(rho,compiled.settings.map(s=>s.effects));
 return compiled.settings.map((s,i)=>({paths:s.paths,probabilities:distributions[i]}));
}
