// ASCII-звёздное небо для сайта Lumos: компактный движок, один canvas, rAF-цикл.
// Уважает prefers-reduced-motion и останавливается вне вьюпорта.
(function(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function starfield(canvas){
  const ctx=canvas.getContext('2d');
  const cols=96,rows=22,cell=8;
  const w=cols*cell,h=rows*cell*2;
  canvas.width=w;canvas.height=h;
  canvas.style.width=w+'px';canvas.style.height=h+'px';
  const rng=(a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>14)>>>0;return t/4294967296})(1234567);
  const n=Math.round(cols*rows*.035);
  const sx=[],sy=[],sp=[],sb=[];
  for(let i=0;i<n;i++){sx.push(rng()*cols);sy.push(rng()*(rows-4));sp.push(rng()*6.28);sb.push(rng()<.3?1:0)}
  let raf=0,visible=true,start=0,last=0;
  function frame(t){
   raf=requestAnimationFrame(frame);
   if(document.hidden||t-last<66)return;
   last=t;
   const sec=(t-start)/1000;
   ctx.clearRect(0,0,w,h);
   ctx.font=Math.round(cell*1.35)+"px ui-monospace,Consolas,monospace";
   ctx.textAlign='center';
   for(let i=0;i<n;i++){
    const tw=Math.sin(sec*1.7+sp[i]);
    if(tw<-.1&&!sb[i])continue;
    const x=Math.round(sx[i]),y=Math.round(sy[i]);
    if(x<0||x>=cols||y<0||y>=rows-2)continue;
    ctx.fillStyle=tw>.55?'#e8edda':sb[i]?'#cdd6b0':'#8b9779';
    ctx.globalAlpha=tw>.4?.9:.55;
    ctx.fillText(tw>.62?'+':sb[i]?'*':'·',x*cell+cell/2,y*cell*2+cell);
   }
    ctx.globalAlpha=1;
   }
  if(reduced){start=0;requestAnimationFrame(t=>{start=t-800;frame(t);cancelAnimationFrame(raf)});return}
  const io=new IntersectionObserver(es=>{es.forEach(e=>{visible=e.isIntersecting;if(visible&&!raf){start=performance.now()-((start&&performance.now()-start)||0);raf=requestAnimationFrame(frame)}else if(!visible&&raf){cancelAnimationFrame(raf);raf=0}})},{threshold:.05});
  io.observe(canvas);
 }
 function init(){
  document.querySelectorAll('[data-ascii-stars]').forEach(starfield);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
