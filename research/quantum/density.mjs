// Exact finite-dimensional density/POVM observability. No sampling or hardware.
// Scalars are safe integers or canonicalizable decimal/fraction strings; complex
// values are [real, imaginary]. All arithmetic below is over Q(i).
const fail=(ok,code)=>{if(!ok)throw new RangeError(code)};
const abs=x=>x<0n?-x:x;
function gcd(a,b){a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a}
class R{
 constructor(n,d=1n){fail(d!==0n,'ZERO_DENOMINATOR');if(d<0n){n=-n;d=-d}const g=gcd(n,d);this.n=n/g;this.d=d/g}
 add(b){return new R(this.n*b.d+b.n*this.d,this.d*b.d)}
 neg(){return new R(-this.n,this.d)}
 sub(b){return this.add(b.neg())}
 mul(b){return new R(this.n*b.n,this.d*b.d)}
 div(b){return new R(this.n*b.d,this.d*b.n)}
 eq(b){return this.n===b.n&&this.d===b.d}
 abs(){return new R(abs(this.n),this.d)}
 get zero(){return this.n===0n}
 str(){return this.d===1n?String(this.n):this.n+'/'+this.d}
}
const Z=new R(0n),O=new R(1n),T=new R(2n),rint=n=>new R(BigInt(n));
function array(value,max,exact=null){
 fail(Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype&&value.length<=max&&(exact===null||value.length===exact),'INVALID_ARRAY');
 fail(Reflect.ownKeys(value).length===value.length+1,'INVALID_ARRAY');
 for(let i=0;i<value.length;i++){
  const prop=Object.getOwnPropertyDescriptor(value,String(i));
  fail(prop?.enumerable&&Object.hasOwn(prop,'value'),'INVALID_ARRAY');
 }
 return value;
}
function rational(v,limit){
 if(typeof v==='number'){fail(Number.isSafeInteger(v),'EXPECTED_EXACT_RATIONAL');return rint(v)}
 fail(typeof v==='string'&&v.length<=limit&&/^-?(?:\d+\/\d+|\d+|\d*\.\d+)$/.test(v),'EXPECTED_EXACT_RATIONAL');
 if(v.includes('/')){const [a,b]=v.split('/').map(BigInt);return new R(a,b)}
 const fraction=v.split('.')[1];return fraction===undefined?new R(BigInt(v)):new R(BigInt(v.replace('.','')),10n**BigInt(fraction.length));
}
class C{
 constructor(re=Z,im=Z){this.re=re;this.im=im}
 add(b){return new C(this.re.add(b.re),this.im.add(b.im))}
 neg(){return new C(this.re.neg(),this.im.neg())}
 mul(b){return new C(this.re.mul(b.re).sub(this.im.mul(b.im)),this.re.mul(b.im).add(this.im.mul(b.re)))}
 conj(){return new C(this.re,this.im.neg())}
 eq(b){return this.re.eq(b.re)&&this.im.eq(b.im)}
 str(){return [this.re.str(),this.im.str()]}
}
const CZ=new C(),CO=new C(O),asC=r=>new C(r);
const mat=(d,f)=>Array.from({length:d},(_,i)=>Array.from({length:d},(_,j)=>f(i,j)));
function dim(d){fail(Number.isInteger(d)&&d>=2&&d<=4,'UNSUPPORTED_DIMENSION');return d}
function complex(v,limit){if(Array.isArray(v)){const a=array(v,2,2);return new C(rational(a[0],limit),rational(a[1],limit))}return asC(rational(v,limit))}
function matrix(raw,d,limit){return array(raw,d,d).map(row=>array(row,d,d).map(v=>complex(v,limit)))}
const canon=m=>m.map(row=>row.map(x=>x.str()));
function determinant(m){
 if(m.length===0)return CO;
 return m[0].reduce((s,x,j)=>{
  const term=x.mul(determinant(m.slice(1).map(row=>row.filter((_,k)=>k!==j))));
  return s.add(j%2?term.neg():term);
 },CZ);
}
function hermitianPSD(m,kind){
 const d=m.length;
 for(let i=0;i<d;i++)for(let j=i;j<d;j++)fail(m[i][j].eq(m[j][i].conj()),kind+'_NOT_HERMITIAN');
 // For Hermitian matrices, PSD iff every principal minor is nonnegative.
 for(let mask=1;mask<(1<<d);mask++){
  const ids=Array.from({length:d},(_,i)=>i).filter(i=>mask&(1<<i));
  const minor=determinant(ids.map(i=>ids.map(j=>m[i][j])));
  fail(minor.im.zero&&minor.re.n>=0n,kind+'_NOT_PSD');
 }
 return m;
}
const trace=m=>m.reduce((s,row,i)=>s.add(row[i]),CZ);
function density(raw,d){
 const m=hermitianPSD(matrix(raw,d,32768),'DENSITY');
 fail(trace(m).eq(CO),'DENSITY_TRACE_NOT_ONE');
 return m;
}
function settings(raw,d){
 const sets=array(raw,32);let count=0;
 return sets.map(s=>{
  const effects=array(s,32);
  count+=effects.length;fail(effects.length>0&&count<=64,'INVALID_POVM_OUTCOMES');
  const es=effects.map(e=>hermitianPSD(matrix(e,d,24),'EFFECT'));
  const sum=mat(d,(i,j)=>es.reduce((a,e)=>a.add(e[i][j]),CZ));
  for(let i=0;i<d;i++)for(let j=0;j<d;j++)fail(sum[i][j].eq(i===j?CO:CZ),'POVM_NOT_COMPLETE');
  return es;
 });
}
function probabilities(rho,sets){
 return sets.map(es=>es.map(e=>{
  let s=CZ;
  for(let i=0;i<rho.length;i++)for(let j=0;j<rho.length;j++)s=s.add(rho[i][j].mul(e[j][i]));
  fail(s.im.zero&&s.re.n>=0n&&s.re.n<=s.re.d,'INTERNAL_INVALID_PROBABILITY');
  return s.re.str();
 }));
}
export function validateDensityMatrix(raw){const d=dim(array(raw,4).length);return {dimension:d,density:canon(density(raw,d))}}
export function validatePOVMs(d,raw){dim(d);return {dimension:d,povms:settings(raw,d).map(es=>es.map(canon))}}
export function densityProbabilities(raw,rawPOVMs){
 const d=dim(array(raw,4).length),rho=density(raw,d),povms=settings(rawPOVMs,d);
 return probabilities(rho,povms);
}
// Coordinates in a fixed real rational traceless Hermitian basis: first d-1
// diagonal entries (last equals their negative sum), then real/imag upper entries.
function coordinates(e){
 const d=e.length,out=[];
 for(let i=0;i<d-1;i++)out.push(e[i][i].re.sub(e[d-1][d-1].re));
 for(let i=0;i<d;i++)for(let j=i+1;j<d;j++)out.push(T.mul(e[i][j].re),T.mul(e[i][j].im));
 return out;
}
function echelon(rows,width){
 const a=rows.map(r=>[...r]),pivots=[];
 for(let col=0;col<width;col++){
  const pos=a.findIndex((r,i)=>i>=pivots.length&&!r[col].zero);
  if(pos<0)continue;
  const k=pivots.length;[a[k],a[pos]]=[a[pos],a[k]];
  const factor=a[k][col];a[k]=a[k].map(x=>x.div(factor));
  for(let i=0;i<a.length;i++)if(i!==k&&!a[i][col].zero){
   const c=a[i][col];a[i]=a[i].map((x,j)=>x.sub(c.mul(a[k][j])));
  }
  pivots.push(col);
 }
 return {a,pivots};
}
function direction(d,vec){
 const h=mat(d,()=>CZ);
 let sum=Z;
 for(let i=0;i<d-1;i++){h[i][i]=asC(vec[i]);sum=sum.add(vec[i])}
 h[d-1][d-1]=asC(sum.neg());let k=d-1;
 for(let i=0;i<d;i++)for(let j=i+1;j<d;j++){h[i][j]=new C(vec[k++],vec[k++]);h[j][i]=h[i][j].conj()}
 return h;
}
export function analyzePOVMObservability(d,rawPOVMs){
 dim(d);const sets=settings(rawPOVMs,d),width=d*d-1;
 const {a,pivots}=echelon(sets.flat().map(coordinates),width),rank=pivots.length;
 const base={dimension:d,rank,requiredRank:width,informationallyComplete:rank===width,nullDirection:null,witnessPair:null};
 if(rank===width)return base;
 const free=Array.from({length:width},(_,i)=>i).find(i=>!pivots.includes(i));
 const v=Array(width).fill(Z);v[free]=O;pivots.forEach((p,i)=>{v[p]=a[i][free].neg()});
 // Integer null vector from rational RREF, keeping the witness reusable.
 const common=v.reduce((l,x)=>l*x.d/gcd(l,x.d),1n),h=direction(d,v.map(x=>new R(x.n*(common/x.d))));
 const scale=O.div(rint(d).mul(O.add(h.flat().reduce((s,x)=>s.add(x.re.abs()).add(x.im.abs()),Z))));
 const pair=[O,O.neg()].map(sign=>mat(d,(i,j)=>new C(i===j?O.div(rint(d)):Z).add(h[i][j].mul(asC(scale.mul(sign))))));
 // Exact internal validation is independent of eigensolver approximations.
 pair.forEach(m=>{hermitianPSD(m,'INTERNAL_DENSITY');fail(trace(m).eq(CO),'INTERNAL_TRACE')});
 const distributions=pair.map(m=>probabilities(m,sets));
 fail(JSON.stringify(distributions[0])===JSON.stringify(distributions[1]),'INTERNAL_WITNESS_MISMATCH');
 return {...base,nullDirection:canon(h),witnessPair:{densityMatrices:pair.map(canon),distributions,epsilon:scale.str()}};
}
