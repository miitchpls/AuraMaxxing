const max=n=>2*(n**.6*1000+50000), C=17.5, K=5;
const sim=(L,secs,pol)=>{let T=25000,A=0,N=52;const s={};
 for(let t=0;t<secs*10;t++){const x=pol(t,T,A,N,max(N),s)||0;if(x>0){T-=x;A+=x}
  T+=Math.min(max(N)-T,(10+T**.73/4)*(1-T/max(N)));
  if(A>1){let r=2*K*Math.sqrt(N)/Math.min(100,Math.max(5,33000/A));r=Math.min(r,A/C,L-N);N+=r;A-=r*C;if(N>=L-.5){T+=A;A=0}}}
 return{N,T:T+A,S:Math.sqrt(N*(T+A))}};
const reg=(f,p,q)=>(t,T)=>t>=f*10&&(t-f*10)%(p*10)==0?T*q:0;
const hold=(fill)=>(t,T,A,N,M)=>t%10==0?Math.max(0,T-fill*M):0; // continuous reserve
const pol={};
for(const f of[0,5,10,20])for(const p of[1,2,5,10])for(const q of[.1,.2,.3,.5,.75])pol[`reg f${f} p${p} q${q}`]=reg(f,p,q);
for(const f of[.05,.1,.15,.2,.25,.3,.4,.5])pol['hold'+f]=hold(f);
const mk=(first,lo,q)=>(t,T,A,N,M)=>{if(t==0)return T*first;return t%10==0&&T/M>lo?T*q:0};
for(const a of[.2,.4,.6])for(const lo of[.1,.15,.2,.25,.3,.4])for(const q of[.1,.2,.3,.5])pol[`open${a} lo${lo} q${q}`]=mk(a,lo,q);
for(const L of[1500,4000,20000])for(const s of[30,60,120]){const r=Object.entries(pol).map(([n,p])=>[n,sim(L,s,p)]).sort((a,b)=>b[1].S-a[1].S);
 console.log(`\nL=${L} t=${s}s`);const show=[...r.slice(0,5),...r.filter(x=>/^hold/.test(x[0])),r.at(-1)];for(const[n,x]of show)console.log(n.padEnd(26),x.S.toFixed(0),'N',x.N.toFixed(0),'T',x.T.toFixed(0))}
console.log('\nmarginal growth/tick per troop: keep it home vs turn it into land');
for(const N of[52,300,1000,3000,8000])for(const f of[.1,.2,.3,.4,.5]){const M=max(N),T=f*M,g=(T,M)=>(10+T**.73/4)*(1-T/M);console.log(N,f,(1e4*(g(T+1,M)-g(T,M))).toFixed(1),(1e4*(g(T,max(N+1))-g(T,M))/C).toFixed(1))}
