const posts=[...document.querySelectorAll('[data-kind]')], q=document.querySelector('input'), selects=[...document.querySelectorAll('select')];
function filter(){
let total=0;
for(const post of posts){
post.hidden=!(q.value.toLowerCase().trim().split(/\s+/).every(term=>post.textContent.toLowerCase().includes(term))&&selects.every(s=>!s.value||s.value===post.dataset[s.name]));
if(!post.hidden) total++;
}
document.querySelector('output').textContent=total?total+' of '+posts.length+' posts':'No matches. Try another district or clear filters.';
}
document.querySelector('form').oninput=filter;
document.querySelector('form').onsubmit=e=>e.preventDefault();
document.querySelector('form').onreset=()=>setTimeout(filter);
document.querySelectorAll('details').forEach(d=>d.ontoggle=()=>{
if(!d.open){d.querySelector('iframe')?.remove();return}
if(!d.querySelector('iframe')){
const frame=document.createElement('iframe');frame.title='Instagram post preview';frame.src=d.dataset.src;frame.allowFullscreen=true;d.append(frame)
}});
filter();
const watch=document.querySelector('#watch');
const observer=new IntersectionObserver(entries=>{
for(const e of entries) e.target.open=e.isIntersecting;
},{rootMargin:'200px'});
watch.onclick=()=>{
const active=watch.getAttribute('aria-pressed')!=='true';
watch.setAttribute('aria-pressed',String(active));
watch.textContent=active?'Hide Instagram previews':'Show Instagram previews';
observer.disconnect();
document.querySelectorAll('details').forEach(d=>{if(active)observer.observe(d);else d.open=false});
};
