/**
 * Finite deterministic inquiry -> bounded Lean certificate literals.
 * The checker receives encoded rows, not JS source, and verifies individual
 * finite results. Mapping fidelity and planner optimality are separate claims.
 */
import {prepareInquiry} from '../inquiry/model.mjs'
import {planNonadaptive} from '../inquiry/nonadaptive.mjs'
import {planAdaptive} from '../inquiry/adaptive.mjs'

export const CERTIFICATE_SCHEMA='epg-inquiry-certificate/1'
const MAX_ROWS=60,MAX_WIDTH=20,MAX_SCALARS=MAX_ROWS*(MAX_WIDTH+1)+MAX_WIDTH
const MAX_TREE_NODES=2*MAX_ROWS-1,MAX_FUEL=MAX_WIDTH+1
const fail=x=>{throw Error(x)}
const order=(a,b)=>a<b?-1:a>b?1:0
const rank={boolean:0,number:1,string:2}
const scalar=x=>typeof x==='boolean'||typeof x==='string'&&x.length<=512||Number.isSafeInteger(x)
const typedOrder=(a,b)=>rank[typeof a]-rank[typeof b]||order(a,b)
const integer=(x,lo,hi)=>{if(!Number.isSafeInteger(x)||x<lo||x>hi)fail('INVALID_INTEGER');return x}
function record(x,required,optional=[]){
  if(!x||typeof x!=='object'||Array.isArray(x)||![Object.prototype,null].includes(Object.getPrototypeOf(x)))fail('INVALID_RECORD')
  const keys=Reflect.ownKeys(x)
  if(required.some(k=>!Object.hasOwn(x,k))||keys.some(k=>typeof k!=='string'||!required.includes(k)&&!optional.includes(k)))fail('INVALID_FIELDS')
  for(const k of keys){const d=Object.getOwnPropertyDescriptor(x,k);if(!d.enumerable||!Object.hasOwn(d,'value'))fail('NON_JSON_FIELD')}
  return x
}
function array(x,max,min=0){
  if(!Array.isArray(x)||x.length>max||x.length<min||Object.keys(x).length!==x.length||Reflect.ownKeys(x).length!==x.length+1)fail('INVALID_ARRAY')
  for(let i=0;i<x.length;i++){const d=Object.getOwnPropertyDescriptor(x,String(i));if(!d||!d.enumerable||!Object.hasOwn(d,'value'))fail('NON_JSON_FIELD')}
  return x
}
function same(expected,actual){
  if(expected===null||typeof expected!=='object')return expected===actual
  if(Array.isArray(expected)){
    try{array(actual,expected.length,expected.length);return expected.every((v,i)=>same(v,actual[i]))}catch{return false}
  }
  try{record(actual,Object.keys(expected));return Object.keys(expected).every(k=>same(expected[k],actual[k]))}catch{return false}
}
function unique(xs){if(new Set(xs).size!==xs.length)fail('DUPLICATE_VALUE')}
const normalizedScalar=x=>Object.is(x,-0)?0:x
function assertScalar(x){if(!scalar(x))fail('INVALID_SCALAR');return normalizedScalar(x)}

/** Type-preserving, stable, total encoding of all declared scalar labels. */
export function encodeInquiryModel(input){
  const m=prepareInquiry(input)
  // Independently recompute observation filtering from normalized original
  // rows and question IDs. Do not use planner-returned history subsets.
  const remaining=m.histories.filter(h=>Object.entries(m.observed).every(([q,a])=>h.answers[q]===a))
  const questions=m.questions.filter(q=>!Object.hasOwn(m.observed,q.id))
  if(!same(remaining,m.remaining)||!same(questions,m.available))fail('OBSERVATION_FILTER_MISMATCH')
  const all=[]
  for(const h of m.histories){
    all.push(h.target)
    for(const q of m.questions)all.push(h.answers[q.id])
  }
  all.push(...Object.values(m.observed))
  const values=[...new Set(all.map(assertScalar))].sort(typedOrder)
  if(values.length>MAX_SCALARS)fail('SCALAR_LIMIT')
  // Map uses typed primitive keys; number 1, true, and "1" cannot collide.
  const ids=new Map(values.map((value,i)=>[value,i]))
  function encode(value){
    value=assertScalar(value)
    if(!ids.has(value))fail('UNKNOWN_SCALAR')
    return ids.get(value)
  }
  const mapping={
    schema:'epg-inquiry-encoding/1',
    historyIds:remaining.map(h=>h.id),
    questions:questions.map(q=>({id:q.id,cost:q.cost})),
    scalarDictionary:values.map((value,id)=>({id,type:typeof value==='number'?'integer':typeof value,value})),
    observed:Object.entries(m.observed).map(([question,value])=>({question,answer:encode(value)})),
  }
  const rows=remaining.map(h=>({target:encode(h.target),answers:questions.map(q=>encode(h.answers[q.id]))}))
  return {mapping,width:questions.length,rows}
}
function idFor(mapping,value){
  value=assertScalar(value)
  const item=mapping.scalarDictionary.find(x=>x.value===value)
  if(!item)fail('UNKNOWN_SCALAR')
  return item.id
}
function questionFor(mapping,question){
  const i=mapping.questions.findIndex(q=>q.id===question)
  if(i===-1)fail('UNKNOWN_OR_OBSERVED_QUESTION')
  return i
}
function validatePlanEnvelope(model,result){
  const required=['schema','mode','status','remaining','targets','cost','questions','states']
  if(!result||typeof result!=='object')fail('INVALID_PLAN')
  // Read the mode only after checking its own data property.
  const descriptor=Object.getOwnPropertyDescriptor(result,'mode')
  if(!descriptor||!Object.hasOwn(descriptor,'value'))fail('INVALID_PLAN')
  const mode=descriptor.value
  if(mode!=='nonadaptive'&&mode!=='adaptive')fail('INVALID_MODE')
  record(result,required,mode==='adaptive'?['tree','witnessPair','error']:['witnessPair','error'])
  if(result.schema!=='epg-inquiry-plan/1'||!['optimal','identified'].includes(result.status))fail('NO_CERTIFIABLE_PLAN')
  if(Object.hasOwn(result,'witnessPair')||Object.hasOwn(result,'error'))fail('INVALID_PLAN')
  if(!model.rows.length)fail('EMPTY_FIBER')
  if(!same(model.mapping.historyIds,result.remaining))fail('PLAN_FIBER_MISMATCH')
  const targets=[...new Set(model.rows.map(r=>r.target))].map(i=>model.mapping.scalarDictionary[i].value)
  if(!same(targets,result.targets))fail('PLAN_TARGET_MISMATCH')
  if(result.status==='identified'&&targets.length!==1||result.status==='optimal'&&targets.length===1)fail('PLAN_STATUS_MISMATCH')
  integer(result.states,0,1000000)
  integer(result.cost,0,MAX_WIDTH*1000000)
  array(result.questions,MAX_WIDTH)
}
/**
 * Validate a caller-selected actual feasible planner result. Costs are checked
 * independently in JS. A solver's "optimal" status is not established by this
 * bridge or the Lean checker: only this finite certificate is certified.
 */
export function encodeInquiryCertificate(input,result){
  const encoded=encodeInquiryModel(input)
  validatePlanEnvelope(encoded,result)
  const {mapping,width,rows}=encoded
  let payload
  if(result.mode==='nonadaptive'){
    const selected=result.questions.map(q=>questionFor(mapping,q))
    unique(selected)
    if(!same([...selected].sort((a,b)=>a-b),selected))fail('NONCANONICAL_SELECTION')
    if(result.status==='identified'&&selected.length)fail('PLAN_STATUS_MISMATCH')
    const cost=selected.reduce((sum,q)=>sum+mapping.questions[q].cost,0)
    if(cost!==result.cost)fail('PLAN_COST_MISMATCH')
    payload={mode:'nonadaptive',width,rows,selected}
  }else{
    if(!Object.hasOwn(result,'tree'))fail('MISSING_TREE')
    let visited=0
    function translate(node,indices,path,depth){
      if(++visited>MAX_TREE_NODES||depth>MAX_WIDTH)fail('TREE_LIMIT')
      const k=Object.getOwnPropertyDescriptor(node??{},'kind')
      if(!k||!Object.hasOwn(k,'value'))fail('INVALID_TREE')
      if(k.value==='leaf'){
        record(node,['kind','target','histories'])
        if(!same(indices.map(i=>mapping.historyIds[i]),node.histories))fail('LEAF_HISTORY_MISMATCH')
        const target=idFor(mapping,node.target)
        if(!indices.every(i=>rows[i].target===target))fail('LEAF_TARGET_MISMATCH')
        return {encodedTree:{kind:'leaf',label:target},cost:0}
      }
      if(k.value!=='question')fail('INVALID_TREE')
      record(node,['kind','question','cost','worstCost','branches'])
      const q=questionFor(mapping,node.question)
      if(path.has(q))fail('REPEATED_QUESTION')
      if(node.cost!==mapping.questions[q].cost)fail('PLAN_COST_MISMATCH')
      const groups=new Map()
      for(const i of indices){const a=rows[i].answers[q];if(!groups.has(a))groups.set(a,[]);groups.get(a).push(i)}
      if(groups.size<2)fail('NON_SPLITTING_QUESTION')
      array(node.branches,MAX_ROWS,groups.size)
      if(node.branches.length!==groups.size)fail('BRANCH_COVERAGE')
      const branches=[],seen=new Set()
      let worst=0
      for(const b of node.branches){
        record(b,['answer','node'])
        const answer=idFor(mapping,b.answer)
        if(!groups.has(answer)||seen.has(answer))fail('BRANCH_COVERAGE')
        seen.add(answer)
        const next=translate(b.node,groups.get(answer),new Set([...path,q]),depth+1)
        branches.push({answer,node:next.encodedTree})
        worst=Math.max(worst,next.cost)
      }
      branches.sort((a,b)=>a.answer-b.answer)
      const cost=node.cost+worst
      if(node.worstCost!==cost)fail('PLAN_COST_MISMATCH')
      return {encodedTree:{kind:'question',coordinate:q,branches},cost}
    }
    const t=translate(result.tree,rows.map((_,i)=>i),new Set(),0)
    const root=t.encodedTree.kind==='leaf'?[]:[mapping.questions[t.encodedTree.coordinate].id]
    if(!same(root,result.questions))fail('ROOT_QUESTION_MISMATCH')
    if(t.cost!==result.cost)fail('PLAN_COST_MISMATCH')
    if(result.status==='identified'&&t.encodedTree.kind!=='leaf')fail('PLAN_STATUS_MISMATCH')
    payload={mode:'adaptive',width,fuel:width+1,rows,tree:t.encodedTree}
  }
  if(!checkEncodedCertificate(payload))fail('ENCODED_CERTIFICATE_FAILED')
  return {schema:CERTIFICATE_SCHEMA,mapping,certificate:payload,claimedCost:result.cost,
    scope:'finite encoded feasibility only; optimality and translation are separate'}
}
export function createInquiryCertificate(input,options={}){
  record(options,[],['mode','maxStates'])
  const mode=options.mode??'adaptive'
  if(!['adaptive','nonadaptive'].includes(mode))fail('INVALID_MODE')
  const maxStates=options.maxStates===undefined?(mode==='adaptive'?50000:100000):integer(options.maxStates,0,1000000)
  const plan=(mode==='adaptive'?planAdaptive:planNonadaptive)(input,{maxStates})
  return {plan,encoded:encodeInquiryCertificate(input,plan)}
}
export function verifyInquiryCertificate(input,plan,candidate){
  try{return same(encodeInquiryCertificate(input,plan),candidate)}catch{return false}
}

/**
 * Bounded syntax validator for a checker input. It deliberately allows
 * semantically false but well-shaped finite examples (e.g. a wrong label or
 * missing branch), so the reference checker can independently reject them.
 */
function payloadShape(payload){
  const d=Object.getOwnPropertyDescriptor(payload??{},'mode')
  if(!d||!Object.hasOwn(d,'value'))fail('INVALID_MODE')
  if(d.value!=='nonadaptive'&&d.value!=='adaptive')fail('INVALID_MODE')
  record(payload,d.value==='nonadaptive'?['mode','width','rows','selected']:['mode','width','fuel','rows','tree'])
  integer(payload.width,0,MAX_WIDTH)
  const nat=x=>integer(x,0,MAX_SCALARS)
  const rows=array(payload.rows,MAX_ROWS).map(r=>{
    record(r,['target','answers'])
    return {target:nat(r.target),answers:array(r.answers,MAX_WIDTH).map(nat)}
  })
  if(d.value==='nonadaptive')return {mode:d.value,width:payload.width,rows,selected:array(payload.selected,MAX_WIDTH).map(nat)}
  integer(payload.fuel,0,MAX_FUEL)
  let nodes=0
  function tree(node,depth){
    if(++nodes>MAX_TREE_NODES||depth>MAX_WIDTH)fail('TREE_LIMIT')
    const k=Object.getOwnPropertyDescriptor(node??{},'kind')
    if(!k||!Object.hasOwn(k,'value'))fail('INVALID_TREE')
    if(k.value==='leaf'){record(node,['kind','label']);return {kind:'leaf',label:nat(node.label)}}
    if(k.value!=='question')fail('INVALID_TREE')
    record(node,['kind','coordinate','branches'])
    return {kind:'question',coordinate:nat(node.coordinate),branches:array(node.branches,MAX_ROWS).map(b=>{
      record(b,['answer','node']);return {answer:nat(b.answer),node:tree(b.node,depth+1)}
    })}
  }
  return {mode:d.value,width:payload.width,fuel:payload.fuel,rows,tree:tree(payload.tree,0)}
}
/** JS checker of the encoded finite certificate, stricter on canonical plans. */
export function checkEncodedCertificate(payload){
  try{
    const p=payloadShape(payload)
    if(!p.rows.length||p.rows.some(r=>r.answers.length!==p.width))return false
    if(p.mode==='nonadaptive'){
      if(p.selected.some(i=>i>=p.width)||new Set(p.selected).size!==p.selected.length)return false
      for(let i=0;i<p.rows.length;i++)for(let j=i+1;j<p.rows.length;j++){
        const a=p.rows[i],b=p.rows[j]
        if(a.target!==b.target&&!p.selected.some(q=>a.answers[q]!==b.answers[q]))return false
      }
      return true
    }
    function check(node,rows,fuel,path){
      if(fuel===0||rows.length===0)return false
      if(node.kind==='leaf')return rows.every(r=>r.target===node.label)
      const q=node.coordinate
      if(q>=p.width||path.has(q))return false
      const answers=[...new Set(rows.map(r=>r.answers[q]))]
      if(answers.length<2||node.branches.length!==answers.length)return false
      if(new Set(node.branches.map(b=>b.answer)).size!==node.branches.length)return false
      return answers.every(a=>{
        const branch=node.branches.find(b=>b.answer===a)
        return branch&&check(branch.node,rows.filter(r=>r.answers[q]===a),fuel-1,new Set([...path,q]))
      })
    }
    return check(p.tree,p.rows,p.fuel,new Set())
  }catch{return false}
}
function list(xs){return '['+xs.join(', ')+']'}
function leanTree(tree){
  return tree.kind==='leaf'?'(EPG.Certificate.Tree.leaf '+tree.label+')':
    '(EPG.Certificate.Tree.ask '+tree.coordinate+' '+list(tree.branches.map(b=>'('+b.answer+', '+leanTree(b.node)+')'))+')'
}
/** Only bounded natural-number literals and fixed syntax reach Lean. */
export function renderLeanCheckExpression(payload){
  const p=payloadShape(payload)
  const rows='('+list(p.rows.map(r=>'{ target := '+r.target+', answers := '+list(r.answers)+' }'))+' : List EPG.Certificate.Row)'
  return p.mode==='nonadaptive'?'#eval EPG.Certificate.checkSelected '+p.width+' '+rows+' '+list(p.selected):
    '#eval EPG.Certificate.checkTree '+p.width+' '+p.fuel+' '+rows+' '+leanTree(p.tree)
}
/** Fixed import; append expressions after a locally trusted checker source if needed. */
export function renderLeanCertificateFile(payloads){
  array(payloads,64,1)
  const source='import formal.Certificate\n\n'+payloads.map(renderLeanCheckExpression).join('\n')+'\n'
  if(source.length>1_000_000)fail('LEAN_SOURCE_LIMIT')
  return source
}
