(function () {
  'use strict';
  const channels={
    efficiency:{title:'Efficiency: cheaper production strengthens labor demand',items:[
      'Higher Ω makes the newly automated tasks cheaper to perform. This raises productivity and supports wages on the tasks that remain with workers.',
      'With a ten-percentage-point task shift and Ω = 1.30, this term adds 2.62 log percentage points at announcement, holding the other terms fixed.'
    ]},
    displacement:{title:'Displacement: workers have fewer tasks left',items:[
      'A larger automated share directly reduces labor demand. Workers compete for a smaller set of remaining tasks.',
      'At fixed capital services, employment and markups, displacement outweighs the direct efficiency gain throughout the explorer’s Ω range. Equilibrium adjustments can change the total wage response.'
    ]},
    capital:{title:'Capital deepening: investment helps wages recover',items:[
      'A larger capital stock makes workers more productive on the tasks that remain, lifting wages.',
      'Installed capital cannot jump at announcement. Its price can rise immediately, but expanding the stock takes investment and time.'
    ]},
    utilization:{title:'Utilization and employment: capital services per worker',items:[
      'Running machines more intensively increases the capital services available per worker and supports wages.',
      'Lower employment also raises capital services per worker. That contribution to wages does not make a fall in employment a welfare gain.'
    ]},
    markup:{title:'Price markups: how much output is paid to inputs',items:[
      'Real marginal cost is the inverse of the price markup. A lower price markup raises this term and the wage firms can pay, holding the other terms fixed.',
      'Sticky prices, demand and monetary policy affect this response during the transition.'
    ]}
  };
  const explanation=document.getElementById('channel-explanation');
  document.querySelectorAll('[data-channel]').forEach(button=>button.addEventListener('click',()=>{
    const channel=channels[button.dataset.channel];
    document.querySelectorAll('[data-channel]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    explanation.style.borderColor=button.dataset.channel==='displacement'?'var(--orange)':'var(--teal)';
    explanation.querySelector('h3').textContent=channel.title;
    const list=explanation.querySelector('ul');list.replaceChildren(...channel.items.map(text=>{
      const item=document.createElement('li');item.textContent=text;return item;
    }));
  }));
  document.querySelector('.method-link').addEventListener('click',event=>{
    event.preventDefault();
    const panel=document.getElementById('intuition-method');panel.open=true;
    panel.scrollIntoView({block:'start'});panel.querySelector('summary').focus({preventScroll:true});
  });
})();
