import {twin,screening,number as rationalNumber} from './research/core/math.mjs';
import {planAdaptive,planNonadaptive,applyInquiryObservation,parseInquiry} from './research/inquiry/index.mjs';
import {createInquiryCertificate,checkEncodedCertificate,verifyInquiryCertificate} from './research/research/certificate.mjs';
import {oddParitySharp} from './research/research/parity-sharp.mjs';
import {instrumentProbabilities,analyzeInstrumentObservability} from './research/quantum/instrument.mjs';

export const fixtureNames = new Set(['binary','xor','adaptive','impossible','inconsistent','twin-calibration']);
export const MAX_STATES=10000;
export function twinView(value){
 const mix=Number(value);if(!Number.isInteger(mix)||mix<0||mix>100)throw Error('INVALID_MIX');
 const result=twin(mix+'/100');
 const same=Object.keys(result.H.reports).length===64&&Object.keys(result.L.reports).length===64&&
   Object.keys(result.H.reports).every(key=>result.H.reports[key]===result.L.reports[key]);
 return {mix:result.mix,gain:result.screen.gain,b:result.screen.b,t:result.screen.t,
   matched:result.screen.matchedFalse,screened:result.screen.screenFalse,interval:result.interval,same,
   direction:rationalNumber(result.screen.gain)>0?'positive':rationalNumber(result.screen.gain)<0?'negative':'zero'};
}
export function inquiryView(input){
 if(!Array.isArray(input?.histories)||input.histories.length>20||!Array.isArray(input.questions)||input.questions.length>10)throw Error('BROWSER_MODEL_LIMIT: at most 20 histories and 10 questions');
 const adaptive=planAdaptive(input,{maxStates:MAX_STATES}),fixed=planNonadaptive(input,{maxStates:MAX_STATES});
 if(adaptive.status==='invalid'||fixed.status==='invalid')throw Error(adaptive.error||fixed.error||'INVALID_MODEL');
 let certificate=null;
 if(['optimal','identified'].includes(adaptive.status)){
  const candidate=createInquiryCertificate(input,{mode:'adaptive',maxStates:MAX_STATES});
  if(!verifyInquiryCertificate(input,candidate.plan,candidate.encoded)||!checkEncodedCertificate(candidate.encoded.certificate))throw Error('CERTIFICATE_CHECK_FAILED');
  certificate=candidate;
 }
 return {adaptive,fixed,certificate};
}
export function quantumView(state,mode){
 const z0=[[1,0],[0,0]],z1=[[0,0],[0,1]],plus=[['1/2','1/2'],['1/2','1/2']],minus=[['1/2','-1/2'],['-1/2','1/2']];
 if(!['z0','plus'].includes(state)||!['order','same'].includes(mode))throw Error('INVALID_QUANTUM_SELECTION');
 const rho=state==='plus'?plus:z0;
 const z={outcomes:[{id:'z0',kraus:[z0]},{id:'z1',kraus:[z1]}]},x={outcomes:[{id:'xplus',kraus:[plus]},{id:'xminus',kraus:[minus]}]};
 const chain=(p,next)=>({outcomes:p.outcomes.map(o=>({...o,next}))});
 const single=(kraus,next)=>({outcomes:[{id:'pass',kraus:[kraus],next}]});
 const policies=mode==='order'?[chain(z,x),chain(x,z)]:[single([[1,0],[0,1]],z),single([[0,1],[1,0]],z)];
 const labels=mode==='order'?['Z → X','X → Z']:['Identity → Z','Pauli-X → Z'];
 return {labels,results:instrumentProbabilities(rho,policies),individualRanks:policies.map(p=>analyzeInstrumentObservability(2,[p]).observability.rank),combinedRank:analyzeInstrumentObservability(2,policies).observability.rank};
}
function mount(){
 const by=id=>document.getElementById(id);
 const txt=(id,value)=>{by(id).textContent=String(value)};
 const item=(tag,text,cls)=>{const node=document.createElement(tag);node.textContent=String(text);if(cls)node.className=cls;return node};
 const err=e=>String(e?.message||'INVALID_INPUT');
 let input=null,certificate=null,request=0,selected='twin-calibration';
 function renderTwin(){
  try{
   const r=twinView(by('mix').value);
   txt('mix-out',r.mix);txt('twin-gain',r.gain);
   const message=r.direction==='positive'?'Screening reduces false acceptance at matched coverage.':r.direction==='negative'?'Screening increases false acceptance at matched coverage.':'Both have equal false mass at matched coverage.';
   txt('twin-status',message);by('twin-status').dataset.state=r.direction;
   txt('twin-b',r.b);txt('twin-t',r.t);txt('twin-matched',r.matched);txt('twin-false',r.screened);
   txt('twin-equal',r.same?'64 vectors match exactly':'Mismatch');txt('twin-low',r.interval[0]);txt('twin-high',r.interval[1]);
  }catch(e){txt('twin-status','Invalid mixture: '+err(e))}
 }
 by('mix').addEventListener('input',renderTwin);renderTwin();
 function runScreen(){
  try{const r=screening(by('screen-b').value,by('screen-t').value,by('screen-k').value,by('screen-r').value);txt('screen-answer','Gain Δ = '+(r.gain??'undefined')+'; matched false mass = '+(r.matchedFalse??'undefined')+'; screened false mass = '+r.screenFalse+'.')}
  catch(e){txt('screen-answer','Rejected: '+err(e))}
 }
 by('screen-run').addEventListener('click',runScreen);runScreen();
 const format=v=>v===null||v===undefined?'—':typeof v==='string'?v:JSON.stringify(v);
 function invalidateInquiry(message){
  certificate=null;by('certificate-save').disabled=true;txt('certificate-status','No certificate');txt('inquiry-remaining','—');txt('inquiry-fixed','—');txt('inquiry-adaptive','—');txt('inquiry-result',message);txt('inquiry-plan','');by('inquiry-worlds').replaceChildren();by('inquiry-actions').replaceChildren();
 }
 function renderInquiry(){
  try{
   const r=inquiryView(input),a=r.adaptive,f=r.fixed;
   txt('inquiry-remaining',a.remaining.length);txt('inquiry-fixed',f.cost??'—');txt('inquiry-adaptive',a.cost??'—');txt('inquiry-plan',JSON.stringify({adaptive:a,fixed:f},null,2));
   const worlds=by('inquiry-worlds'),actions=by('inquiry-actions');worlds.replaceChildren();actions.replaceChildren();
   for(const h of input.histories){
    const row=item('div',h.id+' → '+format(h.target),'world '+(a.remaining.includes(h.id)?'active':'excluded'));
    worlds.append(row)
   }
   certificate=r.certificate;by('certificate-save').disabled=!certificate;
   txt('certificate-status',certificate?'JS reference certificate: accepted':'No feasible certificate to encode');
   if(a.status==='optimal'){
    const question=input.questions.find(q=>q.id===a.tree.question);
    txt('inquiry-result','Ask next: '+question.label+' (cost '+question.cost+'). Select a hypothetical observed answer.');
    for(const entry of a.tree.branches){
     const button=item('button',format(entry.answer),'answer-button');button.type='button';
     button.addEventListener('click',()=>{try{input=applyInquiryObservation(input,question.id,entry.answer);by('custom-input').value=JSON.stringify(input,null,2);renderInquiry()}catch(e){invalidateInquiry('Rejected observation: '+err(e))}});
     actions.append(button)
    }
   }else if(a.status==='identified')txt('inquiry-result','Identified target: '+format(a.targets[0])+' within the supplied model.');
   else if(a.status==='unresolvable')txt('inquiry-result','Unresolvable: '+a.witnessPair.join(' and ')+' have different targets but identical answers to every remaining question.');
   else if(a.status==='inconsistent')txt('inquiry-result','Inconsistent observation: no supplied history remains. This is not identification.');
   else txt('inquiry-result','Budget exhausted: the search was incomplete, not a proof of impossibility.');
  }catch(e){invalidateInquiry('Rejected model: '+err(e))}
 }
 async function loadFixture(name){
  if(!fixtureNames.has(name))return;
  const id=++request;selected=name;invalidateInquiry('Loading supplied model…');
  try{
   const response=await fetch(new URL('./research/fixtures/inquiry/'+name+'.json',import.meta.url),{credentials:'omit',cache:'no-cache'});
   if(!response.ok)throw Error('FIXTURE_FETCH_FAILED');
   const model=await response.json();if(id!==request)return;
   input=model;by('custom-input').value=JSON.stringify(model,null,2);txt('custom-error','');renderInquiry()
  }catch(e){if(id===request)invalidateInquiry('Could not load supplied fixture: '+err(e))}
 }
 by('fixture').addEventListener('change',()=>{if(by('fixture').value!=='custom')loadFixture(by('fixture').value);else {request++;invalidateInquiry('Edit the JSON and evaluate your supplied model.')}});
 by('custom-input').addEventListener('input',()=>{request++;by('fixture').value='custom';invalidateInquiry('Edited model: evaluate to obtain a new result.')});
 by('inquiry-reset').addEventListener('click',()=>{by('fixture').value=selected;loadFixture(selected)});
 by('custom-run').addEventListener('click',()=>{
  request++;const p=parseInquiry(by('custom-input').value);
  if(!p.ok){txt('custom-error','Rejected: '+p.error);invalidateInquiry('Invalid model; no result retained.');return}
  input=p.input;by('fixture').value='custom';txt('custom-error','');renderInquiry()
 });
 by('certificate-save').addEventListener('click',()=>{
  if(!certificate)return;
  const data=new Blob([JSON.stringify({scope:'Finite model; JavaScript checker acceptance, not live Lean execution or real-world truth',input,certificate},null,2)+'\n'],{type:'application/json'});
  const url=URL.createObjectURL(data),a=document.createElement('a');a.href=url;a.download='epg-inquiry-certificate.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 });
 loadFixture(selected);
 function parityRun(){
  try{
   const r=oddParitySharp(Number(by('parity-n').value),by('parity-p').value);
   txt('parity-range','['+r.contrastRange.min+', '+r.contrastRange.max+']');
   txt('parity-result','Exact proper-subset calibration cells: '+r.properSubsetCalibrationCells+'. All proper marginals verified: '+r.allProperSubsetMarginalsVerified+'. Complete observable law equal: '+r.completeObservableLawEqual+'.');
  }catch(e){txt('parity-range','—');txt('parity-result','Rejected: '+err(e))}
 }
 by('parity-run').addEventListener('click',parityRun);parityRun();
 function renderQuantum(){
  try{
   const r=quantumView(by('quantum-state').value,by('quantum-mode').value),out=by('quantum-results');out.replaceChildren();
   r.results.forEach((result,index)=>{
    const col=item('article','','quantum-column');col.append(item('h3',r.labels[index]));
    result.paths.forEach((path,i)=>{
     const row=item('div','','prob-row'),bar=document.createElement('progress');
     bar.max=1;bar.value=rationalNumber(result.probabilities[i]);bar.setAttribute('aria-label',path.join(' → ')+' probability');
     row.append(item('span',path.join(' → ')),bar,item('b',result.probabilities[i]));col.append(row)
    });out.append(col)
   });
   txt('quantum-rank','Individual ranks '+r.individualRanks.join(' and ')+'; combined rank '+r.combinedRank+' of 3 traceless Hermitian dimensions. Exact probabilities, not empirical observations.');
  }catch(e){by('quantum-results').replaceChildren();txt('quantum-rank','Rejected: '+err(e))}
 }
 by('quantum-state').addEventListener('change',renderQuantum);by('quantum-mode').addEventListener('change',renderQuantum);renderQuantum();
}
if(typeof document!=='undefined')mount();
