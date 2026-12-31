import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {twinView,inquiryView,quantumView} from '../epg-app.edff804912aedf94.mjs';
import {oddParitySharp} from '../research/research/parity-sharp.mjs';
const fixture = name => JSON.parse(readFileSync(new URL('../research/fixtures/inquiry/'+name+'.json',import.meta.url)));
const exact = (numerator,denominator) => {
  let a=Math.abs(numerator),b=denominator;
  while(b)[a,b]=[b,a%b];
  const n=numerator/a,d=denominator/a;
  return d===1?String(n):n+'/'+d;
};
test('all 101 slider positions have exact gain and identical observable report law',()=>{
  for(let m=0;m<=100;m++){
    const r=twinView(m);
    assert.equal(r.gain,exact(2*m-100,12000));
    assert.equal(r.same,true);
    assert.deepEqual(r.interval,['-1/120','1/120']);
  }
  assert.throws(()=>twinView(-1));
  assert.throws(()=>twinView(101));
  assert.throws(()=>twinView(2.5));
});
test('finite inquiry, reference certificates and nonidentification',()=>{
  for(const [name,cost] of [['xor',2],['twin-calibration',5]]){
    const r=inquiryView(fixture(name));
    assert.equal(r.fixed.cost,cost);
    assert.equal(r.adaptive.cost,cost);
    assert.ok(r.certificate);
  }
  const x=inquiryView(fixture('impossible'));
  assert.equal(x.adaptive.status,'unresolvable');
  assert.deepEqual(x.adaptive.witnessPair,['world-a','world-b']);
  assert.equal(x.certificate,null);
  const y=inquiryView(fixture('inconsistent'));
  assert.equal(y.adaptive.status,'inconsistent');
  assert.equal(y.certificate,null);
});
test('sharp parity intervals',()=>{
  for(const [n,d] of [[3,100],[5,2500]]){
    const r=oddParitySharp(n,'1/5');
    assert.deepEqual(r.contrastRange,{min:'-1/'+d,max:'1/'+d});
    assert.equal(r.completeObservableLawEqual,true);
    assert.equal(r.allProperSubsetMarginalsVerified,true);
  }
});
test('sequential instruments distinguish order and intervening operation',()=>{
  const probs=r=>r.results.map(x=>x.probabilities);
  assert.deepEqual(probs(quantumView('z0','order')),[['1/2','1/2','0','0'],['1/4','1/4','1/4','1/4']]);
  assert.deepEqual(probs(quantumView('z0','same')),[['1','0'],['0','1']]);
  assert.throws(()=>quantumView('invalid','order'));
});
