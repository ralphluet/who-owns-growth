/* Keep the selected experiment when moving between the two pages. */
(function (root) {
  'use strict';
  function sync() {
    const hash=location.hash.startsWith('#experiment=')?location.hash:'';
    document.querySelectorAll('a[data-experiment-link]').forEach(link=>{
      link.setAttribute('href',link.dataset.experimentLink+hash);
    });
  }
  root.ExplorerNavigation=Object.freeze({sync});
  window.addEventListener('hashchange',sync);
  document.addEventListener('click',event=>{
    if(event.target.closest('a[data-experiment-link]'))sync();
  });
  sync();
})(globalThis);
