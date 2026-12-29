document.querySelectorAll('.pipfeed .caption').forEach(el=>{
 const b=el.nextElementSibling;
 b.hidden=false;
 b.onclick=()=>{
 const open=el.classList.toggle('expanded');
 b.setAttribute('aria-expanded',open);
 b.textContent=open?'Show less ↑':'Full caption ↓';
 };
 const check=()=>{if(!el.classList.contains('expanded'))b.hidden=el.scrollHeight<=el.clientHeight+2};
 new ResizeObserver(check).observe(el);check();
});
document.querySelectorAll('.pipfeed .strip').forEach(el=>{
 const buttons=el.previousElementSibling.querySelectorAll('button');
 buttons.forEach((b,i)=>b.onclick=()=>el.scrollBy({left:(i?1:-1)*(el.firstElementChild.offsetWidth+18),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}));
 const set=()=>{buttons[0].disabled=el.scrollLeft<2;buttons[1].disabled=el.scrollLeft+el.clientWidth>=el.scrollWidth-3};
 el.addEventListener('scroll',set);new ResizeObserver(set).observe(el);set();
});
const highlights=document.querySelector('#highlights');
if(highlights)new IntersectionObserver(([e])=>document.body.classList.toggle('reading-pip',e.isIntersecting)).observe(highlights);
