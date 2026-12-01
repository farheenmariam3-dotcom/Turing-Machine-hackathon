const {buildMachine, TM} = require('../engine.js');
let fails=0, tot=0;
const bin=n=>n.toString(2);
for (let a=0;a<=20;a++) for (let b=0;b<=20;b++){
  const A=bin(a),Bb=bin(b);
  for (const k of ['add','fastadd','sub','mul','div']){
    const t=new TM(buildMachine(k,A,Bb)).run(); tot++;
    const r=t.result(); const v=r.parts.map(p=>parseInt(p.bits||'0',2));
    let ok;
    if(k==='add'||k==='fastadd') ok=t.accepted&&v[0]===a+b;
    if(k==='sub') ok= a>=b ? (t.accepted&&v[0]===a-b) : (!t.accepted&&t.halted&&!t.stuck);
    if(k==='mul') ok=t.accepted&&v[0]===a*b;
    if(k==='div') ok= b===0 ? (t.halted&&!t.accepted&&t.state==='qR') : (t.accepted&&v[0]===Math.floor(a/b)&&v[1]===a%b);
    if(!ok){fails++; if(fails<10) console.log('FAIL',k,a,b,t.state,t.stuck,r.tape);}
  }
}
console.log('tests',tot,'fails',fails);
// step-back test
const t=new TM(buildMachine('mul','101','11')); for(let i=0;i<300;i++)t.step(); const snap=t.contents()+t.head+t.state; for(let i=0;i<100;i++)t.step(); for(let i=0;i<100;i++)t.back(); console.log('back ok', snap===t.contents()+t.head+t.state);
for (const k of ['add','fastadd','sub','mul','div']){const m=buildMachine(k,'1111','11'); const t=new TM(m).run(); console.log(k,'states',Object.keys(m.rules).length,'steps',t.steps, t.result().parts.map(p=>p.name+'='+p.bits).join(' '));}
