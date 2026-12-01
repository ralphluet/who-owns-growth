(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const initial = () => ({mode:'technology',country:'us',replacementWeights:[0,0,0],replacementHeterogeneous:false,omega:1.3,heterogeneous:false,omegaGroups:[1.3,1.3,1.3],taxRate:10,revenueUse:'cash',cashShare:.5,comparator:'no_automation',outcome:'Y',groupOutcome:'wages',distributionOutcome:'welfare',distributionFullRange:false});
  let state = initial(), data, current, benchmark, scheduled = false, renderGeneration = 0;
  const policyNames = {cash:'Cash transfers',equity:'Capital grants',mix:'Cash and capital grants',public:'Government purchases'};
  const comparatorNames = {no_automation:'no automation',base:'untaxed automation',cash:'cash transfers at the same tax rate',equity:'capital grants at the same tax rate',public:'government purchases at the same tax rate'};
  const metricNames = {Y:'Output',C:'Consumption',I:'Investment',K:'Productive capital',wF:'Wage paid by firms',wH:'Household wage index',q:'Installed-capital price'};
  const pct = (x, signed = false, decimals = 2) => `${signed && x>0?'+':''}${x.toFixed(decimals)}%`;
  const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
  function replacementWeights(){return state.replacementHeterogeneous?state.replacementWeights:[0,0,0];}
  function bounds(){return ExplorerModel.replacementBounds(replacementWeights());}
  function normalizeWeights(weights){const values=weights.map(v=>clamp(v,0,1)),sum=values.reduce((a,b)=>a+b,0);return sum>1?values.map(v=>v/sum):values;}
  function replacementLabel(){const w=replacementWeights(),active=w.map((v,i)=>v>0?i:-1).filter(i=>i>=0);return active.length===0?'Uniform replacement':active.length===1?['Low','Middle','High'][active[0]]+'-earner concentration'+(w[active[0]]<1?' ('+Math.round(100*w[active[0]])+'%)':''):'Mixed replacement across earners';}
  function enforceBounds(report){
    const [lo,hi]=bounds();let changed=false;
    if(lo===hi && state.heterogeneous){state.heterogeneous=false;changed=true;}
    const o=clamp(state.omega,lo,hi);if(o!==state.omega)changed=true;state.omega=o;
    state.omegaGroups=state.omegaGroups.map(x=>{const y=clamp(x,lo,hi);if(x!==y)changed=true;return y;});
    if(report)$('range-change').textContent=changed?`Efficiency settings adjusted to the saved range ${lo.toFixed(2)}–${hi.toFixed(2)} for this replacement mix.`:'';
  }
  function efficiencyWeights(){
    return ExplorerModel.replacementEfficiencyWeights(state.country,replacementWeights());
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
    $('replacement-heterogeneous').checked=state.replacementHeterogeneous;$('group-replacement').hidden=!state.replacementHeterogeneous;$('uniform-replacement').hidden=state.replacementHeterogeneous;
    ['low','middle','high'].forEach((key,i)=>{$('replacement-'+key).value=100*state.replacementWeights[i];$('replacement-'+key+'-value').value=(100*state.replacementWeights[i]).toFixed(0)+'%';});
    $('replacement-summary').textContent=Math.round(100*(1-state.replacementWeights.reduce((a,b)=>a+b,0)))+'% uniform replacement remains in the mix.';
    $('heterogeneous').checked=state.heterogeneous;$('heterogeneous').disabled=lo===hi;
    $('common-efficiency').hidden=state.heterogeneous;$('group-efficiency').hidden=!state.heterogeneous;
    ['omega','omega-low','omega-middle','omega-high'].forEach((id,j)=>{const el=$(id);el.min=lo;el.max=hi;el.disabled=lo===hi;el.value=j?state.omegaGroups[j-1]:state.omega;$(id+'-value').value=Number(el.value).toFixed(3);});
    $('omega-min').textContent=lo.toFixed(2);$('omega-max').textContent=hi.toFixed(2);
    $('advantage').textContent=`${((state.omega-1)*100).toFixed(1)}% more task output per unit of expenditure.`;
    $('range-note').textContent=lo===hi?'A mix including middle-earner concentration is available only at Ω = 1.30.':`Saved range: Ω = ${lo.toFixed(2)}–${hi.toFixed(2)}. Intermediate settings use interpolation.`;
    $('effective-omega').textContent=effectiveOmega().toFixed(3);
    if(state.heterogeneous)$('efficiency-weights').textContent=`Task weights: ${efficiencyWeights().map((w,j)=>['low','middle','high'][j]+' '+(w*100).toFixed(1)+'%').join(' · ')}.`;
    $('outcome').value=state.outcome;$('group-outcome').value=state.groupOutcome;
    $('distribution-outcome').value=state.distributionOutcome;$('distribution-full-range').checked=state.distributionFullRange;$('distribution-range-wrap').hidden=state.distributionOutcome!=='welfare';
    $('distribution-outcome').options[1].textContent=policy?'Households preferring this package':'Households gaining';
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
  const chartGeometry={}, inspectedPercentile={capital:50,income:50};
  function inspectDistribution(kind,percentile){
    const rows=current.distribution[kind],row=rows.find(d=>percentile<d.percentileHigh)||rows.at(-1),geometry=chartGeometry[kind];
    inspectedPercentile[kind]=percentile;
    const guide=$(kind+'-distribution-chart').querySelector('.percentile-guide'),xx=48+percentile/100*(geometry.width-65);
    if(guide){guide.setAttribute('x1',xx);guide.setAttribute('x2',xx);}
    const label=`Percentiles ${row.percentileLow.toFixed(1)}–${row.percentileHigh.toFixed(1)}: ${pct(row.meanCE,true)} mean welfare · ${pct(row.support)} ${state.mode==='policy'?'prefer this package':'gain'}.`;
    if($(kind+'-distribution-readout').textContent!==label)$(kind+'-distribution-readout').textContent=label;
  }
  function distributionCharts(){
    const welfare=state.distributionOutcome==='welfare',key=welfare?'meanCE':'support';
    let min=welfare?-2:0,max=welfare?6:100;
    if(welfare&&state.distributionFullRange){
      const values=[...current.distribution.capital,...current.distribution.income].map(d=>d.meanCE);
      min=Math.min(0,...values);max=Math.max(0,...values);const pad=(max-min||1)*.07;min-=pad;max+=pad;
    }
    const axisLabel=welfare?'Mean lifetime welfare (%)':state.mode==='policy'?'Households preferring this package (%)':'Households gaining (%)';
    for(const kind of ['capital','income']){
      const rows=current.distribution[kind],width=Math.max(300,$(kind+'-distribution-chart').clientWidth),height=290,L=48,R=17,T=29,B=48;
      chartGeometry[kind]={width};
      const x=p=>L+p/100*(width-L-R),y=v=>T+(max-clamp(v,min,max))/(max-min)*(height-T-B),zero=y(0);
      let svg=`<svg viewBox="0 0 ${width} ${height}" role="img"><title>${axisLabel} by initial ${kind==='capital'?'productive capital':'net noncapital income'} percentile</title><text x="${L}" y="14" style="font-size:12px">${axisLabel}</text>`;
      for(let j=0;j<=4;j++){const v=min+(max-min)*j/4;svg+=`<line x1="${L}" x2="${width-R}" y1="${y(v)}" y2="${y(v)}" stroke="#e8edf1"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${Math.abs(v)>=100?v.toFixed(0):v.toFixed(welfare&&state.distributionFullRange?1:0)}</text>`;}
      for(let p=0;p<=100;p+=20)svg+=`<text x="${x(p)}" y="${height-28}" text-anchor="middle">${p}</text>`;
      const path=rows.map((d,i)=>`${i?'L':'M'}${x(d.percentileLow).toFixed(3)},${y(d[key]).toFixed(3)}H${x(d.percentileHigh).toFixed(3)}`).join('');
      if(!welfare)svg+=`<path d="${path}L${x(100)},${zero}H${x(0)}Z" fill="#007b8016"/>`;
      svg+=`<line x1="${L}" x2="${width-R}" y1="${zero}" y2="${zero}" stroke="#9fb3c1"/>`;
      if(!welfare)svg+=`<line x1="${L}" x2="${width-R}" y1="${y(50)}" y2="${y(50)}" stroke="#9fb3c1" stroke-dasharray="4 4"/>`;
      svg+=`<path d="${path}" fill="none" stroke="#007b80" stroke-width="2.5" stroke-linejoin="round"/>`;
      if(welfare&&!state.distributionFullRange){
        let previous=0;
        for(const row of rows){const clipped=row[key]>max?1:row[key]<min?-1:0;if(clipped&&clipped!==previous){const xx=clamp(x(row.percentileLow),L+4,width-R-4),yy=y(row[key]);svg+=`<path d="M${xx-4},${yy+clipped*7}L${xx},${yy}L${xx+4},${yy+clipped*7}Z" fill="#007b80"><title>Mean welfare ${pct(row.meanCE,true)}; outside displayed range</title></path>`;}previous=clipped;}
      }
      svg+=`<line class="percentile-guide" x1="${x(inspectedPercentile[kind])}" x2="${x(inspectedPercentile[kind])}" y1="${T}" y2="${height-B}" stroke="#b56230" stroke-dasharray="3 4"/><text x="${(L+width-R)/2}" y="${height-3}" text-anchor="middle">Initial ${kind} percentile</text></svg>`;
      $(kind+'-distribution-chart').innerHTML=svg;
      const top=rows.reduce((sum,d)=>sum+Math.max(0,Math.min(100,d.percentileHigh)-Math.max(90,d.percentileLow))*d[key],0)/10;
      $(kind+'-distribution-summary').textContent=`${welfare?'Mean welfare':'Share gaining'}: ${pct(welfare?current.meanCE:current.support,welfare)} overall · ${pct(top,welfare)} in the highest ${kind} decile.`;
      if(!welfare&&state.mode==='policy')$(kind+'-distribution-summary').textContent=$(kind+'-distribution-summary').textContent.replace('Share gaining','Share preferring this package');
      inspectDistribution(kind,inspectedPercentile[kind]);
    }
    $('distribution-note').textContent=`Each step spans the population share at the same initial capital holding or income. Income includes after-tax earnings and entrepreneurial payouts. ${state.mode==='policy'?'Gains are relative to '+comparatorNames[state.comparator]+'.':'Gains are relative to no automation.'} ${welfare&&!state.distributionFullRange?'The welfare axis matches Figure 4 (−2% to +6%); triangles mark values outside it. All averages and hover values use the full range. ':''}Move over a curve, or focus it and use the arrow keys, to inspect values.`;
  }
  function saveHash(){const share={...state};delete share.outcome;delete share.groupOutcome;delete share.distributionOutcome;delete share.distributionFullRange;try{history.replaceState(null,'','#experiment='+encodeURIComponent(JSON.stringify(share)));}catch(_){} }
  async function render(){
    scheduled=false;
    const generation=++renderGeneration, country=state.country, mode=state.mode;
    controls();
    if(!ExplorerLoader.isReady(country,mode)){
      $('data-status').hidden=false;$('data-status-message').textContent=`Loading saved ${data.countries[country].label} ${mode==='policy'?'policy':'technology'} results…`;
      $('retry-data').hidden=true;$('download').disabled=true;$('outcome').disabled=true;$('group-outcome').disabled=true;$('distribution-outcome').disabled=true;$('distribution-full-range').disabled=true;
      document.querySelector('main').setAttribute('aria-busy','true');
      try{await ExplorerLoader.ensure(country,mode);}
      catch(error){
        if(generation!==renderGeneration||country!==state.country||mode!==state.mode)return;
        $('data-status-message').textContent='The saved results could not load. '+error.message;
        $('retry-data').hidden=false;return;
      }
    }
    if(generation!==renderGeneration||country!==state.country||mode!==state.mode)return;
    $('data-status').hidden=true;$('download').disabled=false;$('outcome').disabled=false;$('group-outcome').disabled=false;$('distribution-outcome').disabled=false;$('distribution-full-range').disabled=false;
    document.querySelector('main').setAttribute('aria-busy','false');
    const start=performance.now();
    const policy=state.mode==='policy';
    const distribution=ExplorerDistribution.createAccumulator(state.country);
    current=policy?ExplorerModel.evaluatePolicy(state.country,state.revenueUse,state.taxRate,state.comparator,state.cashShare,distribution.add):ExplorerModel.evaluateReplacement(state.country,replacementWeights(),effectiveOmega(),distribution.add);
    current.distribution=distribution.finish();
    benchmark=ExplorerModel.evaluate(state.country,'uniform',1.3,0);
    $('scenario-label').textContent=policy?`${data.countries[state.country].label} · ${state.taxRate.toFixed(1)}% tax · ${policyNames[state.revenueUse]}`:`${data.countries[state.country].label} · ${replacementLabel()}`;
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
    lineChart();supportChart();groupChart();distributionCharts();
    const y=current.macro.Y[40],gain=current.support>50;
    $('takeaway').textContent=policy?(current.indifferent>99.999999?`This ballot compares identical outcomes: all households are indifferent. The selected package has a ten-year output gain of ${y.toFixed(1)} log percent relative to no automation.`:`${current.support.toFixed(1)}% of households prefer this package to ${comparatorNames[state.comparator]}. Output rises by ${y.toFixed(1)} log percent after ten years, giving up ${current.outputGainForgonePercent.toFixed(1)}% of the untaxed ten-year output gain.`):`${y>=0?'Output rises':'Output falls'} by ${Math.abs(y).toFixed(1)} log percent after ten years, and ${current.support.toFixed(1)}% of households gain over their lifetimes. ${gain?'A majority would support automation in this experiment.':'Aggregate growth does not deliver a majority in favor of automation in this experiment.'}`;
    $('extension-note').hidden=policy||!state.heterogeneous;saveHash();
    window.EXPLORER_LAST={state:JSON.parse(JSON.stringify(state)),result:current,updateMs:performance.now()-start};
  }
  function queue(){if(!scheduled){scheduled=true;requestAnimationFrame(render);}}
  function readHash(){try{if(!location.hash.startsWith('#experiment='))return;state=initial();const x=JSON.parse(decodeURIComponent(location.hash.slice(12)));if(['technology','policy'].includes(x.mode))state.mode=x.mode;if(['us','ea'].includes(x.country))state.country=x.country;if(Array.isArray(x.replacementWeights)&&x.replacementWeights.length===3&&x.replacementWeights.every(Number.isFinite)){state.replacementWeights=normalizeWeights(x.replacementWeights);state.replacementHeterogeneous=x.replacementHeterogeneous===true;}else if(['low','middle','high'].includes(x.profile)){state.replacementHeterogeneous=true;state.replacementWeights[['low','middle','high'].indexOf(x.profile)]=Number.isFinite(x.strength)?clamp(x.strength,0,1):1;}if(Number.isFinite(x.omega))state.omega=clamp(x.omega,1,2);state.heterogeneous=x.heterogeneous===true;if(Array.isArray(x.omegaGroups)&&x.omegaGroups.length===3&&x.omegaGroups.every(Number.isFinite))state.omegaGroups=x.omegaGroups.map(v=>clamp(v,1,2));if(Number.isFinite(x.taxRate))state.taxRate=clamp(x.taxRate,0,10);if(Number.isFinite(x.cashShare))state.cashShare=clamp(x.cashShare,0,1);if(Object.hasOwn(policyNames,x.revenueUse))state.revenueUse=x.revenueUse;if(Object.hasOwn(comparatorNames,x.comparator))state.comparator=x.comparator;}catch(_){state=initial();}}
  function download(){
    const result={experiment:state,effectiveOmega:effectiveOmega(),calibration:data.calibration,interpretation:state.mode==='policy'?'Own-equilibrium policy interpolation; welfare and votes relative to the selected comparator; macro paths relative to no automation':state.heterogeneous?'Task-weighted geometric-mean aggregation extension':'Interpolation of saved first-order responses',units:{macro:data.macroUnit,welfare:data.ceUnit,support:'percent of stationary population'},...current};
    const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`who-owns-growth-${state.country}-${state.mode==='policy'?state.revenueUse:'technology'}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function initialize(d){
    data=d;readHash();enforceBounds(false);
    document.querySelectorAll('[data-country]').forEach(x=>x.addEventListener('click',()=>{state.country=x.dataset.country;queue();}));
    $('experiment-mode').addEventListener('change',()=>{state.mode=$('experiment-mode').value;$('range-change').textContent='';queue();});
    $('tax-rate').addEventListener('input',()=>{state.taxRate=+$('tax-rate').value;queue();});
    $('revenue-use').addEventListener('change',()=>{state.revenueUse=$('revenue-use').value;queue();});
    $('cash-share').addEventListener('input',()=>{state.cashShare=+$('cash-share').value/100;queue();});
    $('comparator').addEventListener('change',()=>{state.comparator=$('comparator').value;queue();});
    $('replacement-heterogeneous').addEventListener('change',()=>{state.replacementHeterogeneous=$('replacement-heterogeneous').checked;enforceBounds(true);queue();});
    ['low','middle','high'].forEach((key,i)=>$('replacement-'+key).addEventListener('input',()=>{const v=+$('replacement-'+key).value/100,others=state.replacementWeights.reduce((sum,w,j)=>sum+(j===i?0:w),0);state.replacementWeights=state.replacementWeights.map((w,j)=>j===i?v:others>1-v?w*(1-v)/others:w);enforceBounds(true);queue();}));
    $('omega').addEventListener('input',()=>{state.omega=+$('omega').value;queue();});
    $('heterogeneous').addEventListener('change',()=>{const previous=effectiveOmega();state.heterogeneous=$('heterogeneous').checked;if(state.heterogeneous)state.omegaGroups=[state.omega,state.omega,state.omega];else state.omega=previous;enforceBounds(true);queue();});
    ['low','middle','high'].forEach((key,i)=>$('omega-'+key).addEventListener('input',()=>{state.omegaGroups[i]=+$('omega-'+key).value;queue();}));
    $('outcome').addEventListener('change',()=>{state.outcome=$('outcome').value;lineChart();});
    $('group-outcome').addEventListener('change',()=>{state.groupOutcome=$('group-outcome').value;groupChart();});
    $('distribution-outcome').addEventListener('change',()=>{state.distributionOutcome=$('distribution-outcome').value;controls();distributionCharts();});
    $('distribution-full-range').addEventListener('change',()=>{state.distributionFullRange=$('distribution-full-range').checked;distributionCharts();});
    ['capital','income'].forEach(kind=>{const el=$(kind+'-distribution-chart');el.addEventListener('pointermove',event=>{const rect=el.getBoundingClientRect(),width=chartGeometry[kind].width;inspectDistribution(kind,clamp(((event.clientX-rect.left)*width/rect.width-48)/(width-65)*100,0,100));});el.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();inspectDistribution(kind,event.key==='Home'?0:event.key==='End'?100:clamp(inspectedPercentile[kind]+(event.key==='ArrowRight'?1:-1),0,100));}});});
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
