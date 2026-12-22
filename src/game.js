import { info, warn, error, installGlobalHandlers } from './log.js';
import { withFrom } from './core/songs.js';
import { initTidal, startLogin, handleRedirect, pastedToQuery, isLoggedIn, loadUser, doLogout, tidalStart, tidalPause, tidalResume, tidalStop, user } from './tidal.js';

// ===== Game (from throwback-prototype.html; gameplay unchanged, audio routed to TIDAL) =====
// Songs come from the verified database (data/songs_v1.json for global, or data/<category>.json).
// Fallback stand-in list only for playing without TIDAL (generated tunes).
const SONGS=[["Elvis Presley","Jailhouse Rock",1957],["Ben E. King","Stand by Me",1961],["The Beatles","Hey Jude",1968],["Omega","Gyöngyhajú lány",1969],["Don McLean","American Pie",1971],["Queen","Bohemian Rhapsody",1975],["ABBA","Dancing Queen",1976],["Fleetwood Mac","Dreams",1977],["Bee Gees","Stayin' Alive",1977],["Gloria Gaynor","I Will Survive",1978],["Survivor","Eye of the Tiger",1982],["Toto","Africa",1982],["Cyndi Lauper","Girls Just Want to Have Fun",1983],["Prince","Purple Rain",1984],["Kate Bush","Running Up That Hill",1985],["Bon Jovi","Livin' on a Prayer",1986],["Madonna","Like a Prayer",1989],["Nirvana","Smells Like Teen Spirit",1991],["Whitney Houston","I Will Always Love You",1992],["Oasis","Wonderwall",1995],["Spice Girls","Wannabe",1996],["Britney Spears","...Baby One More Time",1998],["Eminem","Lose Yourself",2002],["Beyoncé","Crazy in Love",2003],["Rihanna","Umbrella",2007],["Adele","Rolling in the Deep",2010],["Daft Punk","Get Lucky",2013],["Pharrell Williams","Happy",2013],["Avicii","Wake Me Up",2013],["The Weeknd","Blinding Lights",2019]];
const PER_YEAR=[2,3,4],MIN_DECK=36,MAX_PER_ARTIST=12,MAX_ARTIST_PER_DECK=3;
const artistKey=s=>String(s.a||'').trim().toLowerCase();
const capCount=(list,key,max)=>{const n={};return list.filter(s=>(n[key(s)]=(n[key(s)]||0)+1)<=max)};
const capPoolArtists=list=>{
  if(!list.some(s=>typeof s.sc==='number'))return list.map(s=>({...s}));
  const by=new Map();
  for(const s of list){const k=artistKey(s);if(!by.has(k))by.set(k,[]);by.get(k).push({...s})}
  const out=[];
  for(const g of by.values()){if(g.length>MAX_PER_ARTIST)g.sort((a,b)=>(b.sc??-1)-(a.sc??-1));out.push(...g.slice(0,MAX_PER_ARTIST))}
  return out;
};

// Rule: one game's deck holds at most 2 songs per year (3 or 4 when it would have fewer than MIN_DECK cards) and MAX_ARTIST_PER_DECK per artist (from top MAX_PER_ARTIST per artist in genre pools).
const deckOf=(pool,n)=>shuffle(capCount(capCount(shuffle(capPoolArtists(pool)),s=>s.y,n),artistKey,MAX_ARTIST_PER_DECK));
const buildDeck=pool=>{let d=[];for(const n of PER_YEAR){d=deckOf(pool,n);if(d.length>=MIN_DECK)break}return d};
let tidalSongs=[],resolving=false,startSec=-1,kind=null,dbInfo='';
const BANDS={easy:['easy'],normal:['easy','normal'],hard:['easy','normal','hard'],fan:['easy','normal','hard','fan']};
// songs a new deck may use: difficulty band and the chosen year range
const OBS_KEY='throwback.obscure';
const obscure=()=>JSON.parse(localStorage.getItem(OBS_KEY)||'[]');
const THEMES=['midnight','walnut','casino','lounge','stone','picnic','study','beach','cabin','workshop','tatami','diner','deco','frost','pub'];
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const T=$('#table');
const BACK='<div class="bk"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" class="rg"/><circle cx="20" cy="20" r="15" class="pr" pathLength="100"/><path d="M17 14.5v11l9-5.5z"/><g class="pz"><rect x="15" y="14" width="3.6" height="12" rx="1"/><rect x="21.4" y="14" width="3.6" height="12" rx="1"/></g></svg></div>';
let W,H,cw,ch,tw,m,rowY,deckP,binP,bankP;
let teams=[],deck=[],bin=[],tokens=[],mine=[],active=null,hover=null,steal=null,phase='setup',target=10,clip=15,lastTap=0,dev=false;
let actx=null,master=null,audio=null,stopT=null,nb=null;

const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const jit=s=>(Math.random()-.5)*s;
const faceHTML=s=>`<small>${esc(s.a)}</small><b>${s.y}</b><span>${esc(s.t)}</span>`;
const fits=(cs,i,y)=>(i===0||cs[i-1].y<=y)&&(i===cs.length||cs[i].y>=y);
const sameH=(a,b)=>(!a&&!b)||(a&&b&&a.t===b.t&&a.k===b.k&&a.kind===b.kind);

function L(){
  W=T.clientWidth||innerWidth;H=T.clientHeight||innerHeight;
  cw=Math.round(Math.max(52,Math.min(W/12.5,H/5.6,108)));ch=Math.round(cw*1.4);tw=Math.round(cw*.42);m=Math.max(12,Math.round(H*.04));
  rowY=[H-m-ch/2,m+ch/2];deckP={x:W/2,y:H/2};
  binP={x:W-Math.max(cw*1.3,W*.11),y:H/2};bankP={x:Math.max(cw*1.3,W*.11),y:H/2};
  const r=document.documentElement.style;r.setProperty('--cw',cw+'px');r.setProperty('--ch',ch+'px');r.setProperty('--tw',tw+'px');
}
function place(el,x,y,r){
  el._x=x;el._y=y;
  el.style.translate=`${(x-el.offsetWidth/2).toFixed(1)}px ${(y-el.offsetHeight/2).toFixed(1)}px`;
  if(r!=null)el.style.rotate=r+'deg';
}
function mkCard(s,up){
  const el=document.createElement('div');
  el.className='card abs'+(up?' flip':'');
  el.innerHTML=`<div class="in">${BACK}<div class="fc">${up?faceHTML(s):''}</div></div>`;
  s.el=el;T.append(el);return el;
}

/* timeline layout: static cards, the pending card and a steal marker, each with its own width */
function items(t){
  const cs=teams[t].cards;let ck=null,tj=null;
  if(hover&&hover.t===t&&hover.kind==='card')ck=hover.k;
  else if(active&&active.team===t&&(active.st==='pending'||active.st==='revealed'))ck=active.k;
  if(hover&&hover.t===t&&hover.kind==='tok')tj=hover.k;
  else if(steal&&steal.t===t&&steal.toks.length)tj=steal.j;
  const out=[];
  for(let i=0;i<=cs.length;i++){if(i===ck)out.push({kind:'card'});if(i===tj)out.push({kind:'mark'});if(i<cs.length)out.push({kind:'s',s:cs[i]})}
  return out;
}
function centers(t,it){
  const g=cw*.12,ws=it.map(o=>o.kind==='mark'?tw*1.5:cw);
  const tot=ws.reduce((a,b)=>a+b,0)+g*(it.length-1),f=tot>W*.9?W*.9/tot:1;
  let x=W/2-tot*f/2;
  return ws.map(w=>{const c=x+w*f/2;x+=(w+g)*f;return t?W-c:c});
}
function insertIndex(t,px){
  const xs=centers(t,teams[t].cards.map(s=>({kind:'s',s})));
  return xs.filter(x=>t?x>px:x<px).length;
}
function layoutTeam(t){
  const it=items(t),xs=centers(t,it),R=t?180:0,Y=rowY[t];
  it.forEach((o,i)=>{
    const X=xs[i];
    if(o.kind==='s'){o.s.el.style.zIndex=10+(t?it.length-i:i);place(o.s.el,X,Y,R)}
    else if(o.kind==='card'&&active&&active.team===t&&!active.el.classList.contains('drag')&&(active.st==='pending'||active.st==='revealed'))place(active.el,X,Y,R);
    else if(o.kind==='mark'&&steal&&steal.t===t)steal.toks.forEach((k,n)=>{
      if(k.el.classList.contains('drag'))return;
      const d=(n?1:-1)*tw*.17*(t?-1:1);
      k.el.classList.toggle('st',n===0);k.el.classList.toggle('st2',n===1);
      place(k.el,X+d,Y+(n?-tw*.16:tw*.08)*(t?-1:1));
    });
  });
}
function layoutAll(){
  if(!teams.length)return;
  layoutTeam(0);layoutTeam(1);
  bin.forEach((s,i)=>{s.el.style.zIndex=5+i;place(s.el,binP.x+s.bx*cw,binP.y+s.by*cw,s.br)});
  place($('#deck'),deckP.x,deckP.y);
  for(const [id,t] of [['#z0',0],['#z1',1]]){const z=$(id);z.style.width=(W-2*m)+'px';z.style.height=(ch+18)+'px';place(z,W/2,rowY[t])}
  const b=$('#binz');b.style.width=(cw*1.7)+'px';b.style.height=(ch*1.45)+'px';place(b,binP.x,binP.y);
  place($('#binl'),binP.x,binP.y+ch*.725+14);
  const bk=$('#bankz'),bd=cw*2.1;bk.style.width=bk.style.height=bd+'px';place(bk,bankP.x,bankP.y);
  place($('#bankl'),bankP.x,bankP.y+bd/2+14);
  place($('#menu'),binP.x,binP.y+ch*.725+52);
  place($('#peek'),binP.x,binP.y+ch*.725+100);
  place($('#obsc'),binP.x,binP.y-ch*.725-40);
  placeLabels();placeHints();
  tokens.forEach(k=>{if(!steal||!steal.toks.includes(k)){k.el.classList.remove('st','st2');place(k.el,k.fx*W,k.fy*H)}});
  if(active&&active.st==='loose')place(active.el,clamp(active.el._x,cw/2,W-cw/2),clamp(active.el._y,ch/2,H-ch/2));
}
function placeLabels(){const l0=$('#lab0'),l1=$('#lab1');place(l0,m+8+l0.offsetWidth/2,rowY[0]-ch/2-24,0);place(l1,W-m-8-l1.offsetWidth/2,rowY[1]+ch/2+24,180)}
function placeHints(){place($('#h0'),W/2,deckP.y+ch/2+34,0);place($('#h1'),W/2,deckP.y-ch/2-34,180)}
function score(){
  teams.forEach((t,i)=>{$('#lab'+i).innerHTML=`<i></i>${esc(t.name)}<span>${t.cards.length} / ${target}</span>`});
  $('#binl').textContent=bin.length?`Bin · ${bin.length}`:'Bin';
  if(W)placeLabels();
}
function setHint(a,b){const h=`<b>${esc(a)}</b>${b?`<small>${esc(b)}</small>`:''}`;$('#h0').innerHTML=h;$('#h1').innerHTML=h;placeHints()}
function hints(){
  if(!active)return setHint(deck.length?'Drag a card from the deck to your side':'The deck is empty');
  if(active.st==='pending'){
    if(steal&&steal.t===active.team)return setHint(steal.toks.length>=2?`${teams[steal.by].name} is stealing`:'Steal needs one more token','Double-tap the card to flip it');
    return setHint('Double-tap the card to flip it',`${teams[1-active.team].name} can steal with 2 tokens`);
  }
  if(active.team==null)return setHint('Drag it to your side');
  setHint('Slide it into your timeline');
}
function updDeck(){$('#dn').textContent=deck.length;$('#deck').classList.toggle('locked',!!active||!deck.length);peekUpd()}
function peekUpd(){
  const b=$('#peekbox');if(b.hidden)return;
  b.textContent=active?`${active.s.a} – ${active.s.t} (${active.s.y})${active.s.band?` · ${active.s.band} ${active.s.score}`:''}`:'No card in play';
  place(b,binP.x,binP.y+ch*.725+142);
}

function drag(el,e,onMove,onUp){
  e.preventDefault();e.stopPropagation();
  const sx=e.clientX,sy=e.clientY,ox=sx-el._x,oy=sy-el._y,pid=e.pointerId;let moved=false;
  const mv=ev=>{
    if(ev.pointerId!==pid)return;
    if(!moved){if(Math.hypot(ev.clientX-sx,ev.clientY-sy)<7)return;moved=true;el.classList.add('drag')}
    onMove(ev.clientX-ox,ev.clientY-oy,ev.clientX,ev.clientY);
  };
  const up=ev=>{
    if(ev.pointerId!==pid)return;
    removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);
    el.classList.remove('drag');
    onUp(moved,ev.clientX-ox,ev.clientY-oy,ev.clientX,ev.clientY);
  };
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
}
const inBin=(px,py)=>Math.abs(px-binP.x)<cw*.9&&Math.abs(py-binP.y)<ch*.75;
const inBank=(px,py)=>Math.hypot(px-bankP.x,py-bankP.y)<cw*1.15;
const nearRow=(t,py)=>Math.abs(py-rowY[t])<ch*.95;
function hot(){
  $('#z0').classList.toggle('hot',hover?.t===0);$('#z1').classList.toggle('hot',hover?.t===1);
}
function clearHot(){['#z0','#z1','#binz','#bankz'].forEach(s=>$(s).classList.remove('hot','no'))}

/* cards */
$('#deck').addEventListener('pointerdown',e=>{
  if(phase!=='play'||active)return;
  if(!deck.length){const a=teams[0].cards.length,b=teams[1].cards.length;return win(a===b?-1:a>b?0:1,'The deck ran out.')}
  const s=deck.pop(),el=mkCard(s,false);
  el.classList.add('live');el.style.setProperty('--d',clip+'s');
  el.style.transition='none';place(el,deckP.x,deckP.y,0);el.offsetWidth;el.style.transition='';
  el.addEventListener('pointerdown',grab);
  active={s,el,team:null,k:null,st:'loose',au:'idle',left:0,t0:0};
  updDeck();hints();grab(e);
});
function grab(e){
  if(!active||active.st==='revealed'||phase!=='play')return;
  const a=active,el=a.el;
  if(steal&&steal.toks.length){
    e.preventDefault();
    const now=Date.now();
    if(a.st==='pending'&&now-lastTap<360){lastTap=0;reveal()}else{lastTap=now;if(a.au==='playing')pause();else if(a.au==='paused')resume();else setHint('Card locked: a steal is on','Double-tap the card to flip it')}
    return;
  }
  drag(el,e,(x,y,px,py)=>{
    if(a.st!=='drag'){a.st='drag';a.k=null}
    const t=py<H/2?1:0;
    place(el,x,y,t?180:0);
    const h=nearRow(t,py)?{t,k:insertIndex(t,px),kind:'card'}:null;
    if(!sameH(h,hover)){hover=h;layoutTeam(0);layoutTeam(1)}
    hot();$('#binz').classList.toggle('hot',inBin(px,py));
  },(moved,x,y,px,py)=>{
    if(!moved)return tap();
    clearHot();
    const t=py<H/2?1:0;
    if(hover){a.team=hover.t;a.k=hover.k;a.st='pending';hover=null}
    else if(inBin(px,py))return discard();
    else{
      a.st='loose';a.k=null;
      if(Math.abs(py-H/2)>ch*.55)a.team=t;
      place(el,clamp(x,cw/2,W-cw/2),clamp(y,ch/2,H-ch/2),(t?180:0)+jit(6));
    }
    if(a.team!=null&&a.au==='idle')play();
    layoutAll();hints();
  });
}
function tap(){
  const now=Date.now();
  if(active.st==='pending'&&now-lastTap<360){lastTap=0;reveal();return}
  lastTap=now;
  if(active.team==null)return;
  if(active.au==='idle')play();else if(active.au==='playing')pause();else if(active.au==='paused')resume();
}
function binIt(s){
  s.bx=jit(.14);s.by=jit(.14);s.br=jit(26);
  s.el.classList.remove('live','drag','glow');s.el.classList.add('flip');
  if(!s.el.querySelector('.fc').innerHTML)s.el.querySelector('.fc').innerHTML=faceHTML(s);
  bin.push(s);
}
function discard(){
  stop();const s=active.s;active=null;hover=null;
  binIt(s);layoutAll();score();updDeck();setHint('Skipped',`${s.y} · ${s.a} – ${s.t}`);
}
function tokToBank(k){k.owner=null;own(k);k.fx=(bankP.x+jit(cw*1.1))/W;k.fy=(bankP.y+jit(cw*1.1))/H}
function reveal(){
  const a=active,t=a.team,k=a.k,cs=teams[t].cards,s=a.s,e=1-t;
  a.st='revealed';stop();
  a.el.querySelector('.fc').innerHTML=faceHTML(s);a.el.classList.add('flip');
  const st=steal&&steal.t===t?steal:null,paid=st&&st.toks.length>=2;
  const ok=fits(cs,k,s.y),okE=paid&&!ok&&fits(cs,st.j,s.y);
  setHint(`${s.y}`,`${s.a} – ${s.t}`);
  peekUpd();
  setTimeout(()=>{
    if(active!==a)return;
    const settle=()=>{
      if(st){
        if(paid)st.toks.forEach(tokToBank);
        else st.toks.forEach(q=>{q.fx=(W*(e?.72:.28)+jit(cw))/W;q.fy=(e?rowY[1]+ch*1.05:rowY[0]-ch*1.05)/H});
        steal=null;
      }
    };
    if(ok){
      cs.splice(k,0,s);a.el.classList.remove('live');a.el.classList.add('glow');
      setTimeout(()=>a.el.classList.remove('glow'),1400);
      active=null;settle();layoutAll();score();updDeck();
      setHint(`${s.y} · correct`,paid?`${s.a} – ${s.t} · steal failed`:`${s.a} – ${s.t}`);
      if(cs.length>=target)setTimeout(()=>win(t),1000);
    }else if(okE){
      const ec=teams[e].cards;let i=ec.findIndex(x=>x.y>s.y);if(i<0)i=ec.length;
      ec.splice(i,0,s);a.el.classList.remove('live');a.el.classList.add('glow');
      setTimeout(()=>a.el.classList.remove('glow'),1600);
      active=null;settle();layoutAll();score();updDeck();
      setHint(`${s.y} · stolen by ${teams[e].name}`,`${s.a} – ${s.t}`);
      if(ec.length>=target)setTimeout(()=>win(e),1100);
    }else{
      a.el.classList.add('wrong');
      setHint(`${s.y} · not quite`,paid?`${s.a} – ${s.t} · steal missed too`:`${s.a} – ${s.t}`);
      setTimeout(()=>{
        if(active!==a)return;
        a.el.classList.remove('wrong');active=null;settle();binIt(s);layoutAll();score();updDeck();
      },1300);
    }
  },750);
}

/* tokens */
function own(k){k.el.classList.toggle('o0',k.owner===0);k.el.classList.toggle('o1',k.owner===1)}
function canSteal(k,t){
  return active&&active.st==='pending'&&active.team===t&&k.owner!=null&&k.owner!==t&&
    (!steal||(steal.by===k.owner&&steal.t===t&&(steal.toks.includes(k)||steal.toks.length<2)));
}
function unsteal(k){if(!steal)return;steal.toks=steal.toks.filter(q=>q!==k);if(!steal.toks.length)steal=null}
function mkTok(owner,x,y){
  const el=document.createElement('div');el.className='tok abs';T.append(el);
  const k={el,owner,fx:x/W,fy:y/H};own(k);tokens.push(k);place(el,x,y);
  el.addEventListener('pointerdown',e=>{
    if(phase!=='play')return;
    const pfx=k.fx,pfy=k.fy,wasSt=!!steal&&steal.toks.includes(k);
    drag(el,e,(x,y,px,py)=>{
      place(el,x,y);
      const t=py<H/2?1:0;let h=null,bad=false;
      if(nearRow(t,py)&&canSteal(k,t)){const j=insertIndex(t,px);if(j!==active.k)h={t,k:j,kind:'tok'};else bad=true}
      if(!sameH(h,hover)){hover=h;layoutTeam(0);layoutTeam(1)}
      hot();$('#z'+t).classList.toggle('no',bad);$('#z'+(1-t)).classList.remove('no');
      $('#bankz').classList.toggle('hot',inBank(px,py));
    },(moved,x,y,px,py)=>{
      clearHot();
      const h=hover;hover=null;
      if(!moved){layoutAll();return}
      const t=py<H/2?1:0;
      if(h){
        if(!steal)steal={t:h.t,by:k.owner,j:h.k,toks:[]};
        steal.j=h.k;if(!steal.toks.includes(k))steal.toks.push(k);
        layoutAll();hints();return;
      }
      if(nearRow(t,py)&&canSteal(k,t)){
        k.fx=pfx;k.fy=pfy;
        if(wasSt){layoutAll()}else layoutAll();
        setHint('A steal needs a different spot','Not the gap the card is in');return;
      }
      unsteal(k);
      const before=k.owner;
      if(inBank(px,py))k.owner=null;else if(k.owner==null)k.owner=t;
      if(k.owner!==before){own(k);el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop')}
      k.fx=clamp(x/W,.02,.98);k.fy=clamp(y/H,.02,.98);
      layoutAll();if(active)hints();
    });
  });
}

// t = winning team, or -1 for a draw
function win(t,pre){
  phase='over';stop();
  const fill=(id,i)=>{
    const p=$(id),w=i===t,n=teams[i].cards.length;
    p.className='plq '+(t<0?'draw':w?'win':'lose');p.style.setProperty('--tc',`var(--t${i})`);
    p.querySelector('em').textContent=t<0?'Draw':w?'Winner':'Runner-up';
    p.querySelector('b').textContent=teams[i].name;
    p.querySelector('small').textContent=`${n} of ${target} cards`;
    p.querySelector('.pips').innerHTML='<i class="on"></i>'.repeat(Math.min(n,target))+'<i></i>'.repeat(Math.max(0,target-n));
    const b=p.querySelector('.burst');b.innerHTML='';
    if(w)for(let k=0;k<40;k++){
      const c=document.createElement('i'),ang=Math.random()*Math.PI*2,dist=140+Math.random()*260;
      c.style.cssText=`--x:${Math.cos(ang)*dist}px;--y:${Math.sin(ang)*dist}px;--r:${Math.random()*900-450}deg;--d:${1.4+Math.random()*1.2}s;--w:${.25+Math.random()*.35}s;background:${['var(--tc)','var(--face)','var(--ink)'][k%3]}`;
      b.appendChild(c);
    }
  };
  fill('#wb',0);fill('#wt',1);
  $('#wnote').textContent=pre||'';
  $('#win').hidden=false;
}

function start(keep){
  scrollTo(0,0);stop();T.querySelectorAll('.card,.tok').forEach(e=>e.remove());
  const th=$('#th').value;if(!keep)T.dataset.theme=th==='random'?THEMES[Math.floor(Math.random()*THEMES.length)]:th;
  target=+$('#tg').value;clip=+$('#cl').value;startSec=+$('#ss').value;dev=$('#dev').checked;
  $('#peek').hidden=!dev;$('#obsc').hidden=!dev;$('#peekbox').hidden=true;
  const pool=mine.length>=6?mine:user?pickable():SONGS.map(([a,t,y],i)=>({a,t,y,seed:i+1}));
  deck=buildDeck(pool);
  info('Deck built',{source:mine.length>=6?'MP3':user?`TIDAL ${$('#cat').value} ${$('#diff').value}`:'stand-in tunes',cards:deck.length,from:pool.length});
  bin=[];tokens=[];active=null;hover=null;steal=null;
  teams=[0,1].map(i=>({name:$('#n'+i).value.trim()||'Team '+(i+1),cards:[]}));
  L();T.classList.add('still');
  teams.forEach(t=>{const s=deck.pop();t.cards.push(s);mkCard(s,true);place(s.el,deckP.x,deckP.y,0)});
  for(let i=0;i<12;i++)mkTok(null,bankP.x+jit(cw*1.1),bankP.y+jit(cw*1.1));
  phase='play';score();updDeck();hints();
  place($('#deck'),deckP.x,deckP.y);
  T.offsetWidth;T.classList.remove('still');
  requestAnimationFrame(()=>requestAnimationFrame(layoutAll));
  $('#setup').hidden=true;$('#win').hidden=true;
}
$('#go').onclick=()=>start(false);$('#again').onclick=()=>start(true);
$('#back').onclick=()=>{$('#win').hidden=true;showMenu()};
// Menu pauses the game instead of ending it; "Resume game" returns to the table.
$('#menu').onclick=()=>{
  const a=active;
  if(a&&a.loading){stop();a.au='idle';a.el.classList.remove('play','paused')} // clip not started yet: let it be replayed
  else pause();
  showMenu();
};
$('#resume').onclick=()=>{show('#setup',false)};
if(import.meta.env.DEV)window.__tb={win,start,teams:()=>teams}; // local testing only, not in the deployed build
$('#th').addEventListener('change',e=>{const v=e.target.value;if(v==='random')return;$('#setup').dataset.theme=v;if(phase!=='play')T.dataset.theme=v});
$('#peek').onclick=()=>{const b=$('#peekbox');b.hidden=!b.hidden;peekUpd()};
// Developer mode: mark the card in play as too obscure (collected for the blocklist)
$('#obsc').onclick=()=>{
  if(!active)return setHint('No card in play','Mark a card while it is out of the deck');
  const s=active.s,list=obscure();
  if(!list.some(x=>x.tid===s.tid&&x.t===s.t))list.push({cat:$('#cat').value,a:s.a,t:s.t,y:s.y,tid:s.tid??null,wiki:s.wiki??null});
  localStorage.setItem(OBS_KEY,JSON.stringify(list));
  setHint('Marked as too obscure',`${list.length} in the list (Menu → Developer)`);info('Too obscure:',s.a,'-',s.t);
};
$('#fs').onclick=()=>{try{const d=document.documentElement,f=d.requestFullscreen||d.webkitRequestFullscreen;const p=f&&f.call(d);if(p&&p.catch)p.catch(()=>{})}catch(e){}};
const editing=()=>['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
function resync(){
  if(!editing()){scrollTo(0,0);document.documentElement.scrollTop=0;document.body.scrollTop=0}
  if(!teams.length)return;
  L();T.classList.add('still');layoutAll();score();peekUpd();T.offsetWidth;T.classList.remove('still');
}
addEventListener('resize',resync);
addEventListener('orientationchange',()=>{resync();setTimeout(resync,150);setTimeout(resync,400)});
visualViewport?.addEventListener('resize',resync);
visualViewport?.addEventListener('scroll',()=>{if(!editing())scrollTo(0,0)});
addEventListener('focusout',()=>{setTimeout(resync,60);setTimeout(resync,250)});

$('#files').addEventListener('change',e=>{
  mine.forEach(s=>URL.revokeObjectURL(s.src));mine=[];let bad=0;
  for(const f of e.target.files){
    const r=f.name.replace(/\.[^.]+$/,'').match(/^(.+?)\s+-\s+(.+?)\s*(?:[(\[]\s*(\d{4})\s*[)\]]|-\s*(\d{4}))$/);
    if(!r){bad++;continue}
    mine.push({a:r[1].trim(),t:r[2].trim(),y:+(r[3]||r[4]),src:URL.createObjectURL(f)});
  }
  updGo();
  $('#fstat').textContent=mine.length?`${mine.length} songs loaded${mine.length<6?' (need at least 6 to use them)':''}${bad?`, ${bad} skipped (name not in the Artist - Title (Year) format)`:''}.`:bad?`No file matched the name format (${bad} skipped).`:'';
});

/* audio */
function play(){
  const a=active;if(!a||a.au!=='idle')return;
  stop();
  a.au='playing';a.left=clip*1000;a.t0=Date.now();
  void a.el.offsetWidth;a.el.classList.add('play');
  if(a.s.src){
    kind='mp3';
    audio=new Audio(a.s.src);
    audio.addEventListener('loadedmetadata',()=>{const d=audio?.duration;if(audio&&isFinite(d))audio.currentTime=startSec<0?Math.random()*Math.max(0,d-clip):Math.max(0,Math.min(startSec,d-clip))},{once:true});
    audio.play().catch(()=>{});
  }else if(a.s.tid){
    // TIDAL: the clip timer and ring start only once audio really plays.
    kind='tidal';a.loading=true;a.el.classList.add('paused');
    tidalStart(a.s.tid,startSec,clip,a.s.st,{
      onPlaying(){if(active!==a||a.au!=='playing'||!a.loading)return;a.loading=false;a.t0=Date.now();a.el.classList.remove('paused');stopT=setTimeout(finish,a.left)},
      onEnded(){if(active===a)finish()},
      onError(){
        if(active!==a||(a.au!=='playing'&&a.au!=='paused'))return;
        tidalStop();
        if(!a.loading)return finish();
        // no sound at all: the face-down card becomes the next song of the deck
        a.fails=(a.fails||0)+1;
        if(a.fails<3&&deck.length){const s=deck.pop();s.el=a.el;a.s.el=null;a.s=s;a.loading=false;a.au='idle';a.el.classList.remove('play','paused');updDeck();setHint('That song did not play','Trying another one');return play()}
        kind='synth';a.loading=false;a.au='playing';a.t0=Date.now();a.el.classList.remove('paused');
        setHint('TIDAL playback failed','Playing a stand-in tune');synth(a.s.seed||1);clearTimeout(stopT);stopT=setTimeout(finish,a.left);
      }
    });
    return;
  }else{kind='synth';synth(a.s.seed||1)}
  stopT=setTimeout(finish,a.left);
}
function pause(){
  const a=active;if(!a||a.au!=='playing'||a.loading)return;
  clearTimeout(stopT);a.left-=Date.now()-a.t0;a.au='paused';a.el.classList.add('paused');
  if(kind==='tidal')tidalPause();else if(audio)audio.pause();else if(actx)actx.suspend();
}
function resume(){
  const a=active;if(!a||a.au!=='paused')return;
  a.au='playing';a.t0=Date.now();a.el.classList.remove('paused');
  if(kind==='tidal')tidalResume();else if(audio)audio.play().catch(()=>{});else if(actx)actx.resume();
  stopT=setTimeout(finish,Math.max(0,a.left));
}
function finish(){
  stop();
  if(active&&(active.au==='playing'||active.au==='paused')){active.au='done';active.el.classList.add('done')}
}
function stop(){
  clearTimeout(stopT);
  if(kind==='tidal')tidalStop();
  kind=null;if(active)active.loading=false;
  if(audio){audio.pause();audio=null}
  if(master){
    const g=master;master=null;
    try{if(actx.state==='suspended'){g.disconnect();actx.resume()}else{g.gain.cancelScheduledValues(actx.currentTime);g.gain.setTargetAtTime(0,actx.currentTime,.04);setTimeout(()=>g.disconnect(),300)}}catch(e){}
  }
  document.querySelectorAll('.card.play').forEach(c=>c.classList.remove('play','paused'));
  if(active&&(active.au==='playing'||active.au==='paused')){active.au='done';active.el.classList.add('done')}
}
function note(midi,t,d,type,v){
  const o=actx.createOscillator(),g=actx.createGain();
  o.type=type;o.frequency.value=440*2**((midi-69)/12);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+d);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+d+.05);
}
function hat(t){
  if(!nb){nb=actx.createBuffer(1,Math.floor(actx.sampleRate*.05),actx.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)}
  const s=actx.createBufferSource(),f=actx.createBiquadFilter(),g=actx.createGain();
  f.type='highpass';f.frequency.value=7000;g.gain.value=.3;s.buffer=nb;s.connect(f);f.connect(g);g.connect(master);s.start(t);
}
function synth(seed){
  try{actx=actx||new(window.AudioContext||window.webkitAudioContext)();actx.resume()}catch(e){return}
  let x=seed*7919%233280;const rnd=()=>(x=(x*9301+49297)%233280)/233280;
  const sc=[0,2,4,7,9,12,14,16],root=50+Math.floor(rnd()*8),st=60/(92+Math.floor(rnd()*50))/2;
  const wave=['square','triangle','sawtooth'][Math.floor(rnd()*3)];
  const motif=Array.from({length:8},()=>rnd()<.2?-1:sc[Math.floor(rnd()*sc.length)]);
  const prog=[0,rnd()<.5?5:9,7,rnd()<.5?5:0];
  master=actx.createGain();master.gain.value=.16;master.connect(actx.destination);
  const t0=actx.currentTime+.05,n=Math.floor(clip/st);
  for(let i=0;i<n;i++){
    const t=t0+i*st,bar=Math.floor(i/8)%4,sh=prog[bar],mm=motif[(i+(bar%2?3:0))%8];
    if(mm>=0)note(root+12+mm+sh,t,st*.9,wave,.45);
    if(i%4===0)note(root-12+sh,t,st*3.6,'sine',.9);
    if(i%2===1)hat(t);
  }
}

// ===== Login screen, menu status, boot =====
const show=(s,on=true)=>{$(s).hidden=!on};
function updGo(){
  const g=$('#go'),blocked=mine.length<6&&!!user&&(resolving||pickable().length<6);
  g.disabled=blocked;g.style.opacity=blocked?.5:'';
  const ing=phase==='play';
  g.textContent=resolving&&mine.length<6&&user?'Loading songs…':ing?'New game':'Deal';
  g.classList.toggle('pri',!ing);
}
function showMenu(){
  const ing=phase==='play';
  $('#setup').dataset.theme=T.dataset.theme;
  show('#resume',ing);show('#ingame',ing);
  show('#login',false);show('#setup');tstat();obsUpd();updGo();
}
function tstat(){
  const on=!!user;
  show('#tlogin',!on);show('#tlogout',on);
  if(!on){$('#tstat').textContent='Not logged in: cards use your MP3s or stand-in tunes.';return}
  const n=pickable().length;
  $('#tstat').textContent=`Logged in as ${user.username} (${user.country}). `+(resolving?'Loading song database…':dbInfo||`${n} songs at this difficulty and years.`);
  if(!resolving&&!dbInfo)$('#tstat').textContent+=` Deck per game: max 2 per year.`;
}
// Genre database (data/db/songs.json, version 2): every genre and subgenre, per-genre popularity band.
// "global" stays the old v1 list (US Billboard year-end) until the new database replaces it.
let genreDb=null;
async function loadGenreDb(){
  if(genreDb)return genreDb;
  // game.json = compact copy of songs.json (fields the game uses); songs.json is the fallback
  let r=await fetch(import.meta.env.BASE_URL+'data/db/game.json?v='+Date.now());
  if(!r.ok)r=await fetch(import.meta.env.BASE_URL+'data/db/songs.json?v='+Date.now());
  if(!r.ok)throw new Error(r.status===404?'not built yet':'HTTP '+r.status);
  return genreDb=await r.json();
}
// Category list: parents first, their subgenres indented under them, each with its year span and song count
async function fillCategories(){
  try{
    const db=await loadGenreDb(),sel=$('#cat'),cur=sel.value,G=db.genres||{};
    const opt=(id,pre)=>{const g=G[id],o=document.createElement('option');o.value=id;o.textContent=`${pre}${g.label} (${g.span?g.span.join('–'):g.years.join('–')}) · ${g.songs}`;return o};
    const tops=Object.keys(G).filter(id=>!G[id].parent||!G[G[id].parent]).sort((a,b)=>G[b].songs-G[a].songs);
    sel.querySelectorAll('option:not([value=global])').forEach(o=>o.remove());
    for(const id of tops){sel.appendChild(opt(id,''));for(const c of (G[id].children||[]).slice().sort((a,b)=>G[b].songs-G[a].songs))if(G[c])sel.appendChild(opt(c,'   ↳ '))}
    const saved=localStorage.getItem('tb_cat');
    sel.value=[...sel.options].some(o=>o.value===saved)?saved:[...sel.options].some(o=>o.value===cur)?cur:'global';
  }catch(e){warn('Genre database:',e.message)}
}
// Year range selects follow the category's span; the player's choice is kept while it fits
function fillYears(list){
  const ys=list.map(s=>s.y).filter(Boolean);if(!ys.length)return;
  const lo=Math.min(...ys),hi=Math.max(...ys);
  for(const [id,def] of [['#y0',lo],['#y1',hi]]){
    const sel=$(id),keep=+sel.value;sel.innerHTML='';
    for(let y=lo;y<=hi;y++){const o=document.createElement('option');o.value=y;o.textContent=y;sel.appendChild(o)}
    sel.value=keep>=lo&&keep<=hi&&sel.dataset.cat===$('#cat').value?keep:def;sel.dataset.cat=$('#cat').value;
  }
}
const pickable=()=>tidalSongs.filter(s=>BANDS[$('#diff').value].includes(s.band)&&inYears(s));
const inYears=s=>{const a=+$('#y0').value||0,b=+$('#y1').value||9999;return s.y>=Math.min(a,b)&&s.y<=Math.max(a,b)};
async function findSongs(){
  // Verified songs only: songs_v1.json for global, else the genre database, minus data/blocklist.json
  const cat=$('#cat').value;resolving=true;dbInfo='';updGo();tstat();
  try{localStorage.setItem('tb_cat',cat)}catch{}
  try{
    const base=import.meta.env.BASE_URL+'data/',bust='?v='+Date.now();
    let db;
    if(cat==='global'){const r=await fetch(base+'songs_v1.json'+bust);if(!r.ok)throw new Error(r.status===404?'not built yet':'HTTP '+r.status);db=await r.json()}
    else{const g=await loadGenreDb();db={generated:g.generatedAt,songs:g.songs.filter(s=>s.genres&&s.genres[cat]).map(s=>({...s,band:s.genres[cat].band,score:s.genres[cat].score}))}}
    const rawList=Array.isArray(db)?db:(db.songs||[]);
    const bl=await fetch(base+'blocklist.json'+bust).then(x=>x.ok?x.json():[]).catch(()=>[]);
    const blocked=s=>{
      const tid=s.tidalId||s.tid;
      const a=s.artist||s.a;
      const t=s.title||s.t;
      return bl.some(b=>(tid&&(b.tid===tid||b.tidalId===tid))||(s.wiki&&b.wiki===s.wiki)||(b.a===a&&b.t===t));
    };
    tidalSongs=rawList
      .map(s=>({...s,tid:s.tidalId||s.tid,a:s.artist||s.a,t:withFrom(s.title||s.t,s.from),y:s.year||s.y,sc:s.score}))
      .filter(s=>s.tid&&!blocked(s))
      .map((s,i)=>({...s,seed:i+1}));
    fillYears(tidalSongs);
    info('Song database',{category:cat,songs:rawList.length,blocked:rawList.length-tidalSongs.length,built:db.generated||'v1'});
  }catch(e){tidalSongs=[];dbInfo=`The ${$('#cat').selectedOptions[0].text} song database is ${String(e.message).includes('not built')?'not built yet':'unavailable'}.`;warn('Song database:',cat,e.message)}
  resolving=false;updGo();tstat();
}
function obsUpd(){
  const l=obscure();show('#obsbox',l.length>0||$('#dev').checked);
  $('#obsn').textContent=l.length?`${l.length} marked: `+l.map(s=>`${s.a} – ${s.t} (${s.y})`).join('; '):'No songs marked yet. In a game, tap "Too obscure" while a card is in play.';
}
function loginScreen(msg){
  show('#setup',false);show('#login');show('#lmain');show('#handoff',false);
  $('#lmsg').textContent=msg||'Log in with your TIDAL account to play real songs.';
}
async function afterLogin(){
  if(!(await isLoggedIn()))return loginScreen();
  await loadUser();
  showMenu();
  await fillCategories();
  findSongs();
}
$('#cat').onchange=()=>{if(user)findSongs()};
$('#diff').onchange=$('#y0').onchange=$('#y1').onchange=()=>{tstat();updGo()};
$('#dev').addEventListener('change',obsUpd);
$('#obscopy').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(obscure()));$('#obscopy').textContent='Copied ✓'}catch(e){error('Copy failed',e)}};
$('#obsclear').onclick=()=>{localStorage.removeItem(OBS_KEY);obsUpd()};
async function boot(){
  installGlobalHandlers();
  const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  info('Boot',{build:__BUILD__,standalone,url:location.href.split('?')[0]});
  $('#dbgopen').onclick=$('#dbgopen2').onclick=()=>show('#dbg');
  $('#dbgclose').onclick=()=>show('#dbg',false);
  $('#loginBtn').onclick=$('#tlogin').onclick=$('#useHere').onclick=()=>startLogin().catch(e=>error('Login start failed',e));
  $('#tlogout').onclick=()=>{stop();doLogout();location.replace(location.pathname)};
  $('#offline').onclick=()=>{info('Playing without TIDAL');showMenu()};
  const usePaste=async text=>{const r=await handleRedirect(pastedToQuery(text));if(r==='ok')afterLogin();else loginScreen('That code did not work (it may have expired). Try logging in again.')};
  $('#pasteCode').onclick=async()=>{try{usePaste(await navigator.clipboard.readText())}catch(e){error('Clipboard read failed, paste into the box instead',e)}};
  $('#useCode').onclick=()=>usePaste($('#codeInput').value);
  try{await initTidal()}catch(e){error('TIDAL init failed',e);return loginScreen('TIDAL could not start (see Debug log). You can still play with MP3s.')}
  const query=location.search,r=await handleRedirect(query);
  if(r==='handoff'){
    show('#setup',false);show('#login');show('#lmain',false);show('#handoff');$('#lmsg').textContent='Almost done!';
    $('#copyCode').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+location.pathname+query);$('#copyCode').textContent='Copied ✓ Now open the home-screen app'}catch(e){error('Copy failed',e)}};
    return;
  }
  if(r==='ok'){const back=localStorage.getItem('throwback.returnTo');if(back){localStorage.removeItem('throwback.returnTo');return location.replace(location.pathname+back)}}
  if(r==='error')return loginScreen('The TIDAL login did not complete (see Debug log). Please try again.');
  await afterLogin();
}
boot().catch(e=>error('Boot failed',e));
