// Public deterministic finite-catalog inquiry interface; no external observations are executed.
import { prepareInquiry, indistinguishablePair } from './model.mjs';
import { planNonadaptive } from './nonadaptive.mjs';
import { planAdaptive } from './adaptive.mjs';

export { prepareInquiry, indistinguishablePair, planNonadaptive, planAdaptive };
export const INQUIRY_SCHEMA='epg-inquiry/1';
export const INQUIRY_RECEIPT_SCHEMA='epg-inquiry-receipt/1';
// Inquiry trees can have up to twenty question levels; the policy JSON
// parser's 16-level limit intentionally belongs to the older wire format.
export function parseInquiryJSON(s){
  if(typeof s!=='string'||s.length>262144||new TextEncoder().encode(s).length>262144)throw Error('INPUT_SIZE');
  const value=JSON.parse(s), stack=[];
  for(const [tok] of s.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}\[\]]/g)){
    if(tok==='{'||tok==='[')stack.push(new Set());
    else if(tok==='}'||tok===']')stack.pop();
    else if(tok.endsWith(':')){
      const key=JSON.parse(tok.slice(0,-1)), set=stack.at(-1);
      if(set.has(key))throw Error('DUPLICATE_KEY');set.add(key);
    }
    if(stack.length>128)throw Error('INPUT_DEPTH');
  }
  return value;
}

const canonical=x=>{
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
  if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
  const s=JSON.stringify(x);if(s===undefined)throw Error('NON_JSON_RECEIPT');return s;
};
function snapshot(input){
  const {schema,histories,questions,observed}=prepareInquiry(input);
  return {schema,histories,questions,observed};
}
export function parseInquiry(text){
  try{return {ok:true,input:snapshot(parseInquiryJSON(text))}}
  catch(e){return {ok:false,error:e instanceof Error?e.message:'INVALID_INQUIRY'}}
}
export function applyInquiryObservation(input,questionId,answer){
  const b=snapshot(input);
  if(!b.questions.some(q=>q.id===questionId))throw Error('UNKNOWN_QUESTION');
  if(Object.hasOwn(b.observed,questionId)&&b.observed[questionId]!==answer)throw Error('CONFLICTING_OBSERVATION');
  return snapshot({...b,observed:{...b.observed,[questionId]:answer}});
}
export async function createInquiryReceipt(input,{mode='adaptive',maxStates=mode==='adaptive'?50000:100000}={}){
  if(!['adaptive','nonadaptive'].includes(mode))throw Error('INVALID_INQUIRY_MODE');
  if(!Number.isSafeInteger(maxStates)||maxStates<0||maxStates>1000000)throw Error('INVALID_STATE_BUDGET');
  const normalized=snapshot(input);
  const result=(mode==='adaptive'?planAdaptive:planNonadaptive)(normalized,{maxStates});
  if(result.status==='invalid')throw Error(result.error??'INVALID_INQUIRY');
  const payload={schema:INQUIRY_RECEIPT_SCHEMA,input:normalized,mode,maxStates,result};
  const bytes=new TextEncoder().encode(canonical(payload));
  if(bytes.length>250000)throw Error('INQUIRY_RECEIPT_LIMIT');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return {...payload,sha256:Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')};
}
export async function verifyInquiryReceipt(candidate,expectedSha256){
  try{
    if(expectedSha256!==undefined&&(!/^[0-9a-f]{64}$/.test(expectedSha256)||candidate.sha256!==expectedSha256))return false;
    if(candidate.schema!==INQUIRY_RECEIPT_SCHEMA||!Object.hasOwn(candidate,'maxStates')||!Object.hasOwn(candidate,'mode'))return false;
    const reproduced=await createInquiryReceipt(candidate.input,{mode:candidate.mode,maxStates:candidate.maxStates});
    return canonical(reproduced)===canonical(candidate);
  }catch{return false}
}
