(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const initial = () => ({mode:'technology',country:'us',profile:'uniform',strength:1,omega:1.3,heterogeneous:false,omegaGroups:[1.3,1.3,1.3],taxRate:10,revenueUse:'cash',cashShare:.5,comparator:'no_automation',outcome:'Y',groupOutcome:'wages'});
  let state = initial(), data, current, benchmark, scheduled = false, renderGeneration = 0;
  const names = {uniform:'Uniform displacement',low:'Low-earner displacement',middle:'Middle-earner displacement',high:'High-earner displacement'};
  const policyNames = {cash:'Cash transfers',equity:'Capital grants',mix:'Cash and capital grants',public:'Government purchases'};
  const comparatorNames = {no_automation:'no automation',base:'untaxed automation',cash:'cash transfers at the same tax rate',equity:'capital grants at the same tax rate',public:'government purchases at the same tax rate'};
  const metricNames = {Y:'Output',C:'Consumption',I:'Investment',K:'Productive capital',wF:'Wage paid by firms',wH:'Household wage index',q:'Installed-capital price'};
  const pct = (x, signed = false, decimals = 2) => `${signed && x>0?'+':''}${x.toFixed(decimals)}%`;
  const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
  function bounds(){return state.profile==='uniform'||state.strength===0?[1,2]:state.profile==='middle'?[1.3,1.3]:[1,1.3];}
  function enforceBounds(report){
    const [lo,hi]=bounds();let changed=false;
    if(lo===hi && state.heterogeneous){state.heterogeneous=false;changed=true;}
    const o=clamp(state.omega,lo,hi);if(o!==state.omega)changed=true;state.omega=o;
    state.omegaGroups=state.omegaGroups.map(x=>{const y=clamp(x,lo,hi);if(x!==y)changed=true;return y;});
    if(report)$('range-change').textContent=changed?`Efficiency settings adjusted to the saved range ${lo.toFixed(2)}–${hi.toFixed(2)} for this displacement profile.`:'';
  }
  function efficiencyWeights(){
    return ExplorerModel.efficiencyWeights(state.country,state.profile,state.strength);
  }
  function effectiveOmega(){return state.mode==='policy'?1.3:state.heterogeneous?Math.exp(efficiencyWeights().reduce((s,w,g)=>s+w*Math.log(state.omegaGroups[g]),0)):state.omega;}
  function controls(){
    const policy=state.mode==='policy';
    $('experiment-mode').value=state.mode;
    $('exposure-controls').hidden=policy;$('exposure-controls').disabled=policy;
    $('efficiency-controls').hidden=policy;$('efficiency-controls').disabled=policy;
    $('policy-controls').hidden=!policy;$('policy-controls').disabled=!policy;
    $('tax-rate').value=state.taxRate;$('tax-rate-value').value=state.taxRate.toFixed(1)+'%';
    $('revenue-use').value=state.revenueUse;$('cash-share-wrap').hidden=state.revenueUse!=='mix';
    $('cash-share').value=state.cashShare*100;$('cash-share-value').value=Math.round(state.cashShare*100)+'%';$('comparator').value=state.comparator;
    $('revenue-note').textContent=state.revenueUse==='public'?'Revenue finances government purchases. Household welfare here does not value public goods.':state.revenueUse==='cash'?'Every household receives an equal cash transfer each quarter.':state.revenueUse==='equity'?'Every household receives equal-value illiquid capital grants, bought at the prevailing price and subject to the trading friction.':`${Math.round(state.cashShare*100)}% of revenue pays equal cash transfers; the rest purchases equal-value illiquid capital grants.`;
    $('fixed-assumptions').textContent=policy?'Fixed experiment: ten-percentage-point automation, Ω = 1.30, uniform displacement, and unchanged country calibrations. Tax rates decay by a factor of 0.999 each quarter.':'Fixed experiment: a ten-percentage-point automation shock, no compensating tax or transfer, and the November 30 country calibrations.';
    $('hero-title').innerHTML=policy?'Can policy share<br>the gains from growth?':'Growth for the economy.<br>Gains for whom?';
    $('intro-description').textContent=policy?'A tax on machine use can finance cash transfers or capital grants. Which package would households choose, and how much of automation’s output gain would it give up?':'Workers can buy capital after automation arrives. Investment can also restore wages. Do those gains arrive soon enough to offset lost earnings over a lifetime?';
    document.querySelector('.legend-base').textContent=policy?'Untaxed automation':'Uniform displacement, Ω = 1.30';
    const [lo,hi]=bounds();
    document.querySelectorAll('[data-country]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.country===state.country)));
    $('profile').value=state.profile;$('strength-wrap').hidden=state.profile==='uniform';$('strength').value=100*state.strength;$('strength-value').value=`${Math.round(100*state.strength)}%`;
    $('heterogeneous').checked=state.heterogeneous;$('heterogeneous').disabled=lo===hi;
    $('common-efficiency').hidden=state.heterogeneous;$('group-efficiency').hidden=!state.heterogeneous;
    ['omega','omega-low','omega-middle','omega-high'].forEach((id,j)=>{const el=$(id);el.min=lo;el.max=hi;el.disabled=lo===hi;el.value=j?state.omegaGroups[j-1]:state.omega;$(id+'-value').value=Number(el.value).toFixed(3);});
    $('omega-min').textContent=lo.toFixed(2);$('omega-max').textContent=hi.toFixed(2);
    $('advantage').textContent=`${((state.omega-1)*100).toFixed(1)}% more task output per unit of expenditure.`;
    $('range-note').textContent=lo===hi?'This saved displacement case is available only at Ω = 1.30.':`Saved range: Ω = ${lo.toFixed(2)}–${hi.toFixed(2)}. Intermediate settings use interpolation.`;
    $('effective-omega').textContent=effectiveOmega().toFixed(3);
    if(state.heterogeneous)$('efficiency-weights').textContent=`Task weights: ${efficiencyWeights().map((w,j)=>['low','middle','high'][j]+' '+(w*100).toFixed(1)+'%').join(' · ')}.`;
    $('outcome').value=state.outcome;$('group-outcome').value=state.groupOutcome;
  }
  function lineChart(){
    const a=current.macro[state.outcome],b=benchmark.macro[state.outcome];
    const w=Math.max(300,$('line-chart').clientWidth),h=w<500?245:275,L=48,R=15,T=20,B=45;
    let min=Math.min(0,...a,...b),max=Math.max(0,...a,...b);const pad=(max-min||1)*.12;min-=pad;max+=pad;
    const x=i=>L+i/120*(w-L-R),y=v=>T+(max-v)/(max-min)*(h-T-B);
    let s=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${metricNames[state.outcome]}, current experiment and benchmark, over thirty years"><title>${metricNames[state.outcome]} in log percent relative to no automation</title>`;
    for(let i=0;i<5;i++){const v=min+(max-min)*i/4;s+=`<line x1="${L}" x2="${w-R}" y1="${y(v)}" y2="${y(v)}" stroke="#e8edf1"/><text x="${L-10}" y="${y(v)+5}" text-anchor="end">${v.toFixed(1)}</text>`;}
    for(let yr=0;yr<=30;yr+=(w<500?10:5))s+=`<text x="${x(yr*4)}" y="${h-22}" text-anchor="middle">${yr}</text>`;
    s+=`<line x1="${x(40)}" x2="${x(40)}" y1="${T}" y2="${h-B}" stroke="#bdcbd5" stroke-dasharray="3 4"/><line x1="${L}" x2="${w-R}" y1="${y(0)}" y2="${y(0)}" stroke="#b6c6d1"/>`;
    const path=v=>v.map((p,i)=>(i?'L':'M')+x(i).toFixed(2)+','+y(p).toFixed(2)).join(' ');
    s+=`<path d="${path(b)}" fill="none" stroke="#94a4b4" stroke-width="2" stroke-dasharray="6 5"/><path d="${path(a)}" fill="none" stroke="#007b80" stroke-width="3"/><circle cx="${x(40)}" cy="${y(a[40])}" r="4.5" fill="#007b80"><title>Year 10: ${pct(a[40],true)}</title></circle><text x="${w-R}" y="${h-1}" text-anchor="end" style="font-size:12px">Years after announcement</text></svg>`;
    $('line-chart').innerHTML=s;
  }
  function supportChart(){
    const keys=['low','middle','high','nonowners','owners'],labels=['Low earners','Middle earners','High earners','No capital','Capital owners'];
    const w=Math.max(300,$('support-chart').clientWidth),h=266,L=112,R=47,T=25,step=42,span=w-L-R;
    let s=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Share of each household group preferring the selected experiment"><title>Support by initial household group</title>`;
    s+=`<line x1="${L+span/2}" x2="${L+span/2}" y1="8" y2="${h-29}" stroke="#b7c6d1" stroke-dasharray="3 4"/><text x="${L+span/2}" y="${h-5}" text-anchor="middle">50%</text>`;
    keys.forEach((key,i)=>{const v=current.groups[key].support,yy=T+i*step+(i>=3?7:0);s+=`<text x="${L-12}" y="${yy+7}" text-anchor="end">${labels[i]}</text><rect x="${L}" y="${yy-7}" width="${span}" height="20" rx="3" fill="#f0f4f7"/><rect x="${L}" y="${yy-7}" width="${span*v/100}" height="20" rx="3" fill="${i<3?'#007b80':'#2760aa'}"/><text x="${w-2}" y="${yy+7}" text-anchor="end">${v.toFixed(1)}%</text>`;});
    $('support-chart').innerHTML=s+'</svg>';
  }
  function groupChart(){
    const wage=state.groupOutcome==='wages';
    const vals=wage?['wageLow','wageMiddle','wageHigh'].map(k=>current.macro[k][40]):['low','middle','high'].map(k=>current.groups[k].meanCE);
    const w=Math.max(300,$('group-chart').clientWidth),labels=w<370?['Low','Middle','High']:['Low earners','Middle earners','High earners'],h=266,L=43,R=9,T=28,B=48;
    let min=Math.min(0,...vals),max=Math.max(0,...vals);const pad=(max-min||1)*.2;min-=pad;max+=pad;
    const y=v=>T+(max-v)/(max-min)*(h-T-B);const zero=y(0);
    let s=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${wage?'Wage rates by earnings state at year ten':'Mean lifetime welfare by initial earnings group'}"><title>${wage?'Household wages, log percent':'Lifetime welfare, percent permanent consumption'}</title>`;
    for(let i=0;i<4;i++){const v=min+(max-min)*i/3;s+=`<line x1="${L}" x2="${w-R}" y1="${y(v)}" y2="${y(v)}" stroke="#e8edf1"/><text x="${L-10}" y="${y(v)+5}" text-anchor="end">${v.toFixed(1)}</text>`;}
    s+=`<line x1="${L}" x2="${w-R}" y1="${zero}" y2="${zero}" stroke="#9fb3c1"/>`;
    vals.forEach((v,i)=>{const x=L+(i+.5)*(w-L-R)/3,yy=y(v);s+=`<rect x="${x-25}" y="${Math.min(zero,yy)}" width="50" height="${Math.max(1,Math.abs(yy-zero))}" rx="2" fill="${v<0?'#b56230':'#007b80'}"/><text x="${x}" y="${v>=0?yy-9:yy+19}" text-anchor="middle" style="fill:#172e42">${v>0?'+':''}${v.toFixed(2)}</text><text x="${x}" y="${h-16}" text-anchor="middle" style="font-size:13px">${labels[i]}</text>`;});
    $('group-chart').innerHTML=s+'</svg>';
    $('group-note').textContent=wage?'Wage rates by earnings state at year ten, weighted by fixed worker memberships. Log % relative to no automation. These are not earnings paths of initial cohorts.':`Population-weighted mean welfare in % of permanent consumption, within each initial worker earnings group.${state.mode==='policy'?' Relative to '+comparatorNames[state.comparator]+'.':''}`;
  }
  function saveHash(){const share={...state};delete share.outcome;delete share.groupOutcome;try{history.replaceState(null,'','#experiment='+encodeURIComponent(JSON.stringify(share)));}catch(_){} }
  async function render(){
    scheduled=false;
    const generation=++renderGeneration, country=state.country, mode=state.mode;
    controls();
    if(!ExplorerLoader.isReady(country,mode)){
      $('data-status').hidden=false;$('data-status-message').textContent=`Loading saved ${data.countries[country].label} ${mode==='policy'?'policy':'technology'} results…`;
      $('retry-data').hidden=true;$('download').disabled=true;$('outcome').disabled=true;$('group-outcome').disabled=true;
      document.querySelector('main').setAttribute('aria-busy','true');
      try{await ExplorerLoader.ensure(country,mode);}
      catch(error){
        if(generation!==renderGeneration||country!==state.country||mode!==state.mode)return;
        $('data-status-message').textContent='The saved results could not load. '+error.message;
        $('retry-data').hidden=false;return;
      }
    }
    if(generation!==renderGeneration||country!==state.country||mode!==state.mode)return;
    $('data-status').hidden=true;$('download').disabled=false;$('outcome').disabled=false;$('group-outcome').disabled=false;
    document.querySelector('main').setAttribute('aria-busy','false');
    const start=performance.now();
    const policy=state.mode==='policy';
    current=policy?ExplorerModel.evaluatePolicy(state.country,state.revenueUse,state.taxRate,state.comparator,state.cashShare):ExplorerModel.evaluate(state.country,state.profile,effectiveOmega(),state.strength);
    benchmark=ExplorerModel.evaluate(state.country,'uniform',1.3,0);
    $('scenario-label').textContent=policy?`${data.countries[state.country].label} · ${state.taxRate.toFixed(1)}% tax · ${policyNames[state.revenueUse]}`:`${data.countries[state.country].label} · ${names[state.profile]}${state.profile!=='uniform'&&state.strength<1?' ('+Math.round(state.strength*100)+'%)':''}`;
    $('result-type').textContent=policy?(current.savedNode?'Saved endpoints':'Interpolated policy'):state.heterogeneous?'Aggregation extension':current.savedNode?'Saved result':'Interpolated result';
    $('support').textContent=pct(current.support);$('vote-fill').style.width=current.support+'%';
    $('support-label').textContent=policy?'Households preferring this package':'Households that gain';
    $('majority').textContent=policy?(current.indifferent>99.999999?'All households are indifferent':`Compared with ${comparatorNames[state.comparator]}`):current.support>50?'A majority gains over its lifetime':current.support===50?'Half of households gain over their lifetimes':'Fewer than half gain over their lifetimes';
    $('welfare-foot').textContent=policy?`% of permanent consumption vs ${comparatorNames[state.comparator]}`:'% of permanent consumption';
    $('policy-summary').hidden=!policy;
    if(policy){$('output-cost').textContent=pct(current.outputGainForgonePercent);$('ballot-description').textContent=`Welfare and votes compare this package with ${comparatorNames[state.comparator]}. Output and wage paths remain relative to no automation.`;}
    $('support-chart-title').textContent=policy?'Who prefers this package?':'Who supports automation?';
    $('support-chart-subtitle').textContent=policy?`Compared with ${comparatorNames[state.comparator]}`:'Share with a strictly positive lifetime gain';
    $('output').textContent=pct(current.macro.Y[40],true);$('wage').textContent=pct(current.macro.wF[40],true);$('welfare').textContent=pct(current.meanCE,true);
    $('mobile-support').textContent=pct(current.support);$('mobile-output').textContent=pct(current.macro.Y[40],true);
    $('mobile-support-label').textContent=policy?'Prefer':'Gain';
    lineChart();supportChart();groupChart();
    const y=current.macro.Y[40],gain=current.support>50;
    $('takeaway').textContent=policy?(current.indifferent>99.999999?`This ballot compares identical outcomes: all households are indifferent. The selected package has a ten-year output gain of ${y.toFixed(1)} log percent relative to no automation.`:`${current.support.toFixed(1)}% of households prefer this package to ${comparatorNames[state.comparator]}. Output rises by ${y.toFixed(1)} log percent after ten years, giving up ${current.outputGainForgonePercent.toFixed(1)}% of the untaxed ten-year output gain.`):`${y>=0?'Output rises':'Output falls'} by ${Math.abs(y).toFixed(1)} log percent after ten years, and ${current.support.toFixed(1)}% of households gain over their lifetimes. ${gain?'A majority would support automation in this experiment.':'Aggregate growth does not deliver a majority in favor of automation in this experiment.'}`;
    $('extension-note').hidden=policy||!state.heterogeneous;saveHash();
    window.EXPLORER_LAST={state:JSON.parse(JSON.stringify(state)),result:current,updateMs:performance.now()-start};
  }
  function queue(){if(!scheduled){scheduled=true;requestAnimationFrame(render);}}
  function readHash(){try{if(!location.hash.startsWith('#experiment='))return;state=initial();const x=JSON.parse(decodeURIComponent(location.hash.slice(12)));if(['technology','policy'].includes(x.mode))state.mode=x.mode;if(['us','ea'].includes(x.country))state.country=x.country;if(Object.hasOwn(names,x.profile))state.profile=x.profile;if(Number.isFinite(x.strength))state.strength=clamp(x.strength,0,1);if(Number.isFinite(x.omega))state.omega=clamp(x.omega,1,2);state.heterogeneous=x.heterogeneous===true;if(Array.isArray(x.omegaGroups)&&x.omegaGroups.length===3&&x.omegaGroups.every(Number.isFinite))state.omegaGroups=x.omegaGroups.map(v=>clamp(v,1,2));if(Number.isFinite(x.taxRate))state.taxRate=clamp(x.taxRate,0,10);if(Number.isFinite(x.cashShare))state.cashShare=clamp(x.cashShare,0,1);if(Object.hasOwn(policyNames,x.revenueUse))state.revenueUse=x.revenueUse;if(Object.hasOwn(comparatorNames,x.comparator))state.comparator=x.comparator;}catch(_){state=initial();}}
  function download(){
    const result={experiment:state,effectiveOmega:effectiveOmega(),calibration:data.calibration,interpretation:state.mode==='policy'?'Own-equilibrium policy interpolation; welfare and votes relative to the selected comparator; macro paths relative to no automation':state.heterogeneous?'Task-weighted geometric-mean aggregation extension':'Interpolation of saved first-order responses',units:{macro:data.macroUnit,welfare:data.ceUnit,support:'percent of stationary population'},...current};
    const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`who-owns-growth-${state.country}-${state.mode==='policy'?state.revenueUse:state.profile}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function initialize(d){
    data=d;readHash();enforceBounds(false);
    document.querySelectorAll('[data-country]').forEach(x=>x.addEventListener('click',()=>{state.country=x.dataset.country;queue();}));
    $('experiment-mode').addEventListener('change',()=>{state.mode=$('experiment-mode').value;$('range-change').textContent='';queue();});
    $('tax-rate').addEventListener('input',()=>{state.taxRate=+$('tax-rate').value;queue();});
    $('revenue-use').addEventListener('change',()=>{state.revenueUse=$('revenue-use').value;queue();});
    $('cash-share').addEventListener('input',()=>{state.cashShare=+$('cash-share').value/100;queue();});
    $('comparator').addEventListener('change',()=>{state.comparator=$('comparator').value;queue();});
    $('profile').addEventListener('change',()=>{state.profile=$('profile').value;state.strength=1;enforceBounds(true);queue();});
    $('strength').addEventListener('input',()=>{state.strength=+$('strength').value/100;enforceBounds(true);queue();});
    $('omega').addEventListener('input',()=>{state.omega=+$('omega').value;queue();});
    $('heterogeneous').addEventListener('change',()=>{const previous=effectiveOmega();state.heterogeneous=$('heterogeneous').checked;if(state.heterogeneous)state.omegaGroups=[state.omega,state.omega,state.omega];else state.omega=previous;enforceBounds(true);queue();});
    ['low','middle','high'].forEach((key,i)=>$('omega-'+key).addEventListener('input',()=>{state.omegaGroups[i]=+$('omega-'+key).value;queue();}));
    $('outcome').addEventListener('change',()=>{state.outcome=$('outcome').value;lineChart();});
    $('group-outcome').addEventListener('change',()=>{state.groupOutcome=$('group-outcome').value;groupChart();});
    $('reset').addEventListener('click',()=>{state=initial();$('range-change').textContent='';queue();});$('download').addEventListener('click',download);
    $('retry-data').addEventListener('click',queue);
    window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#experiment=')){readHash();enforceBounds(false);queue();}});
    window.addEventListener('resize',queue);
    $('loading').hidden=true;$('explorer').hidden=false;$('mobile-readout').hidden=false;render();
  }
  function initialFailure(error){
    $('loading').textContent='The saved model could not load. '+error.message+' ';
    const retry=document.createElement('button');retry.type='button';retry.className='download-button';retry.textContent='Try again';
    retry.addEventListener('click',()=>{retry.disabled=true;readHash();ExplorerLoader.ensure(state.country,state.mode).then(initialize).catch(initialFailure);});
    $('loading').append(retry);
  }
  EXPLORER_READY.then(initialize).catch(initialFailure);
})();
