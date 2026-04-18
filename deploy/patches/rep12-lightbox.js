// Shared lightbox carousel
(function(){
  const links = [...document.querySelectorAll('[data-lightbox]')];
  if(!links.length) return;
  const items = links.map(a => ({src: a.dataset.full || a.href, caption: a.dataset.caption || ''}));

  const lb = document.createElement('div');
  lb.className = 'r12-lightbox';
  lb.innerHTML = `
    <button class="lb-close" aria-label="Закрыть">&times;</button>
    <button class="lb-prev" aria-label="Предыдущее">&#8249;</button>
    <button class="lb-next" aria-label="Следующее">&#8250;</button>
    <div class="lb-stage"><img class="lb-img" alt=""></div>
    <div class="lb-meta"><span class="lb-counter"></span><span class="lb-caption"></span></div>`;
  document.body.appendChild(lb);

  let cur = 0;
  const $img = lb.querySelector('.lb-img');
  const $counter = lb.querySelector('.lb-counter');
  const $caption = lb.querySelector('.lb-caption');

  function render(){
    $img.src = items[cur].src;
    $counter.textContent = `${cur+1} / ${items.length}`;
    $caption.textContent = items[cur].caption;
    lb.querySelector('.lb-prev').style.visibility = items.length>1?'visible':'hidden';
    lb.querySelector('.lb-next').style.visibility = items.length>1?'visible':'hidden';
  }
  function open(i){ cur=i; render(); lb.classList.add('open'); document.body.style.overflow='hidden'; }
  function close(){ lb.classList.remove('open'); document.body.style.overflow=''; }
  function next(){ cur=(cur+1)%items.length; render(); }
  function prev(){ cur=(cur-1+items.length)%items.length; render(); }

  links.forEach((a,i)=>a.addEventListener('click', e=>{e.preventDefault(); open(i);}));
  lb.querySelector('.lb-close').onclick = close;
  lb.querySelector('.lb-prev').onclick  = prev;
  lb.querySelector('.lb-next').onclick  = next;
  lb.addEventListener('click', e=>{ if(e.target===lb || e.target.classList.contains('lb-stage')) close(); });
  document.addEventListener('keydown', e=>{
    if(!lb.classList.contains('open')) return;
    if(e.key==='Escape') close();
    if(e.key==='ArrowRight') next();
    if(e.key==='ArrowLeft')  prev();
  });
})();
