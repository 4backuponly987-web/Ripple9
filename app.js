
(()=>{'use strict';

const W=8,H=10,$=id=>document.getElementById(id);
const COL=['#56b5ff','#8a6cff','#ff6b83','#35d0b2','#ffd166'];
let board=[],score=0,best=Number(localStorage.getItem('rippleBest')||0),turn=0,ended=false,busy=false,chainCount=0;

function emptyBoard(){return Array.from({length:H},()=>Array(W).fill(null))}
function inb(x,y){return x>=0&&x<W&&y>=0&&y<H}
function countFilled(){return board.flat().filter(v=>v!==null).length}
function occupancy(){return countFilled()/(W*H)}

function reset(){
  board=emptyBoard();score=0;turn=0;ended=false;busy=false;chainCount=0;
  seed(16);$('over').classList.add('hidden');$('message').textContent='Tap a cell. Ripples affect up to 3 blocks away.';render();
}

function seed(n){
  for(let i=0;i<n;i++){
    let tries=120;
    while(tries--){
      const x=Math.floor(Math.random()*W),y=Math.floor(Math.random()*H);
      if(board[y][x]===null){board[y][x]=Math.floor(Math.random()*COL.length);break}
    }
  }
}

function addIncomingDots(){
  const occ=occupancy();
  let n=1;
  // Pressure increases with BOTH run length and board occupancy.
  if(turn>=10 || occ>.48)n=2;
  if(turn>=22 || occ>.68)n=3;
  if(turn>=36 || occ>.82)n=4;

  for(let i=0;i<n;i++){
    let tries=160;
    while(tries--){
      const x=Math.floor(Math.random()*W),y=Math.floor(Math.random()*H);
      if(board[y][x]===null){board[y][x]=Math.floor(Math.random()*COL.length);break}
    }
  }
}

function makeRippleVisual(cx,cy){
  const wrap=$('boardWrap'),b=$('board'),r=b.getBoundingClientRect(),wr=wrap.getBoundingClientRect();
  const cellW=r.width/W,cellH=r.height/H;
  const ring=document.createElement('div');
  ring.className='ripple-ring';
  ring.style.left=(r.left-wr.left+(cx+.5)*cellW)+'px';
  ring.style.top=(r.top-wr.top+(cy+.5)*cellH)+'px';
  wrap.appendChild(ring);
  setTimeout(()=>ring.remove(),420);
}


function makeGroupRippleVisual(cx,cy,radius,color){
  const wrap=$('boardWrap'),b=$('board'),r=b.getBoundingClientRect(),wr=wrap.getBoundingClientRect();
  const cell=Math.min(r.width/W,r.height/H);
  const ring=document.createElement('div');
  ring.className='group-ripple-ring';
  ring.style.left=(r.left-wr.left+cx*(r.width/W))+'px';
  ring.style.top=(r.top-wr.top+cy*(r.height/H))+'px';
  ring.style.setProperty('--group-diameter',(cell*(radius*2+1))+'px');
  ring.style.setProperty('--group-color',color);
  wrap.appendChild(ring);
  setTimeout(()=>ring.remove(),520);
}

function computeBurstRippleMoves(cx,cy,radius){
  const snapshot=board.map(row=>row.slice()),moves=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(snapshot[y][x]===null)continue;

    // Centre is fractional, so use grid-distance from group centre.
    const dx=(x+.5)-cx,dy=(y+.5)-cy;
    const dist=Math.abs(dx)+Math.abs(dy);
    if(dist<.5 || dist>radius+.5)continue;

    let sx=0,sy=0;
    if(Math.abs(dx)>=Math.abs(dy))sx=Math.sign(dx);
    else sy=Math.sign(dy);

    const nx=x+sx,ny=y+sy;
    if(inb(nx,ny)&&snapshot[ny][nx]===null){
      moves.push({x,y,nx,ny,v:snapshot[y][x],dist});
    }
  }
  moves.sort((a,b)=>b.dist-a.dist);
  return moves;
}

function computeRippleMoves(cx,cy){
  const snapshot=board.map(r=>r.slice()),moves=[];

  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(snapshot[y][x]===null)continue;
    const dx=x-cx,dy=y-cy;
    const manhattan=Math.abs(dx)+Math.abs(dy);

    // V2 rule: max ripple radius = 3 blocks.
    if(manhattan<1 || manhattan>3)continue;

    let sx=0,sy=0;
    if(Math.abs(dx)>=Math.abs(dy))sx=Math.sign(dx);
    else sy=Math.sign(dy);

    const nx=x+sx,ny=y+sy;
    if(inb(nx,ny) && snapshot[ny][nx]===null){
      moves.push({x,y,nx,ny,v:snapshot[y][x],dist:manhattan});
    }
  }

  // Furthest pieces move first so outward movement feels physical.
  moves.sort((a,b)=>b.dist-a.dist);
  return moves;
}

function applyRippleMoves(moves){
  const usedFrom=new Set(),usedTo=new Set();
  for(const m of moves){
    const a=m.x+','+m.y,b=m.nx+','+m.ny;
    if(usedFrom.has(a)||usedTo.has(b))continue;
    if(board[m.y][m.x]===null || board[m.ny][m.nx]!==null)continue;

    board[m.ny][m.nx]=board[m.y][m.x];
    board[m.y][m.x]=null;
    usedFrom.add(a);usedTo.add(b);
  }
}

function findGroups(){
  const seen=new Set(),groups=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(board[y][x]===null || seen.has(x+','+y))continue;

    const v=board[y][x],q=[[x,y]],g=[];
    seen.add(x+','+y);

    while(q.length){
      const [cx,cy]=q.shift();
      g.push([cx,cy]);

      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=cx+dx,ny=cy+dy,k=nx+','+ny;
        if(inb(nx,ny) && board[ny][nx]===v && !seen.has(k)){
          seen.add(k);q.push([nx,ny]);
        }
      }
    }

    // V2: requires FOUR matching connected dots.
    if(g.length>=4)groups.push({cells:g,color:v});
  }
  return groups;
}

function centerOf(group){
  let sx=0,sy=0;
  group.cells.forEach(([x,y])=>{sx+=x+.5;sy+=y+.5});
  return {x:sx/group.cells.length,y:sy/group.cells.length};
}

function animateMerge(group){
  return new Promise(resolve=>{
    const wrap=$('boardWrap'),b=$('board'),r=b.getBoundingClientRect(),wr=wrap.getBoundingClientRect();
    const cw=r.width/W,ch=r.height/H;
    const c=centerOf(group);
    const centerX=r.left-wr.left+c.x*cw, centerY=r.top-wr.top+c.y*ch;

    const ghosts=[];
    group.cells.forEach(([x,y])=>{
      const g=document.createElement('div');
      g.className='merge-ghost';
      g.style.width=(cw*.58)+'px';
      g.style.height=(ch*.58)+'px';
      g.style.background=COL[group.color];
      g.style.left=(r.left-wr.left+(x+.5)*cw-cw*.29)+'px';
      g.style.top=(r.top-wr.top+(y+.5)*ch-ch*.29)+'px';
      wrap.appendChild(g);
      ghosts.push(g);
    });

    requestAnimationFrame(()=>{
      ghosts.forEach(g=>{
        g.style.left=(centerX-cw*.29)+'px';
        g.style.top=(centerY-ch*.29)+'px';
        g.style.transform='scale(.55)';
        g.style.opacity='.65';
      });
    });

    setTimeout(()=>{
      ghosts.forEach(g=>g.remove());

      const core=document.createElement('div');
      core.className='burst-core';
      core.style.width=(cw*.78)+'px';
      core.style.height=(ch*.78)+'px';
      core.style.left=centerX+'px';
      core.style.top=centerY+'px';
      core.style.background=COL[group.color];
      wrap.appendChild(core);

      for(let i=0;i<10;i++){
        const p=document.createElement('div');
        p.className='particle';
        p.style.left=(centerX-4)+'px';
        p.style.top=(centerY-4)+'px';
        p.style.background=COL[group.color];
        const a=Math.PI*2*i/10,dist=45+Math.random()*45;
        p.style.setProperty('--dx',Math.cos(a)*dist+'px');
        p.style.setProperty('--dy',Math.sin(a)*dist+'px');
        wrap.appendChild(p);
        setTimeout(()=>p.remove(),460);
      }

      setTimeout(()=>core.remove(),320);
      resolve();
    },230);
  });
}

async function resolveGroups(){
  chainCount=0;
  let total=0;
  let safety=0;

  while(safety++<12){
    const groups=findGroups();
    if(!groups.length)break;

    chainCount++;

    // Resolve sequentially so each burst and secondary ripple is readable.
    for(const group of groups){
      // Group may have been altered by an earlier ripple in the same pass.
      const liveCells=group.cells.filter(([x,y])=>board[y][x]===group.color);
      if(liveCells.length<4)continue;

      const liveGroup={cells:liveCells,color:group.color};
      await animateMerge(liveGroup);

      // Recalculate centre from the live group.
      const c=centerOf(liveGroup);

      liveCells.forEach(([x,y])=>{
        if(board[y][x]===group.color)board[y][x]=null;
      });

      const size=liveCells.length;

      // 4 dots -> radius 1
      // 5-6 dots -> radius 2
      // 7+ dots -> radius 3
      // Never exceeds the agreed 3-block maximum.
      const burstRadius=size>=7?3:size>=5?2:1;

      // Strong visual confirmation, scaled by group size.
      makeGroupRippleVisual(c.x,c.y,burstRadius,COL[group.color]);

      // The burst itself affects nearby dots and can create another group.
      const burstMoves=computeBurstRippleMoves(c.x,c.y,burstRadius);
      applyRippleMoves(burstMoves);

      const sizeBonus=1+(size-4)*.35;
      const chainBonus=1+(chainCount-1)*.55;
      total += Math.round(size*120*sizeBonus*chainBonus);

      render();

      if(navigator.vibrate){
        navigator.vibrate(size>=7?[14,30,20]:size>=5?[10,22,14]:8);
      }

      // Let the secondary ripple be visible before checking cascades.
      await new Promise(r=>setTimeout(r,240));
    }
  }

  if(total>0){
    score+=total;
    if(score>best){best=score;localStorage.setItem('rippleBest',String(best))}
    $('message').innerHTML=(chainCount>1?`<span class="combo-pop">CHAIN ×${chainCount}</span> `:'Burst! ')+'+'+total;
  }

  return total;
}

async function tap(x,y){
  if(ended||busy)return;
  busy=true;
  turn++;

  makeRippleVisual(x,y);

  const moves=computeRippleMoves(x,y);
  applyRippleMoves(moves);
  render();

  await new Promise(r=>setTimeout(r,120));
  await resolveGroups();

  addIncomingDots();
  render();

  await new Promise(r=>setTimeout(r,80));
  await resolveGroups();
  render();

  const occ=occupancy();
  if(occ>=.975){
    ended=true;
    $('final').textContent='Score '+score+' • Best '+best+' • '+turn+' turns';
    $('over').classList.remove('hidden');
  }

  busy=false;
}

function updatePressure(){
  const occ=occupancy(),pct=Math.round(occ*100);
  $('pressureFill').style.width=pct+'%';

  const b=$('board');
  b.classList.remove('pressure-high','pressure-critical');

  if(occ>=.90){
    $('pressureText').textContent='CRITICAL';
    $('pressureText').style.color='#ff5f76';
    b.classList.add('pressure-critical');
  }else if(occ>=.78){
    $('pressureText').textContent='HIGH';
    $('pressureText').style.color='#ffb84d';
    b.classList.add('pressure-high');
  }else if(occ>=.55){
    $('pressureText').textContent='RISING';
    $('pressureText').style.color='#ffd166';
  }else{
    $('pressureText').textContent='LOW';
    $('pressureText').style.color='#35d0b2';
  }
}

function render(){
  const b=$('board');
  b.innerHTML='';

  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const c=document.createElement('div');
    c.className='cell';

    const v=board[y][x];
    if(v!==null){
      const o=document.createElement('div');
      o.className='orb';
      o.style.background=COL[v];
      c.appendChild(o);
    }

    c.addEventListener('click',()=>tap(x,y));
    b.appendChild(c);
  }

  $('score').textContent=score.toLocaleString();
  $('best').textContent=best.toLocaleString();
  $('turn').textContent=turn;
  updatePressure();
}

$('restart').onclick=reset;
$('again').onclick=reset;
reset();

async function setupOffline(){
  const state=$('offlineState');
  if(!('serviceWorker' in navigator)){
    state.textContent='Unavailable';
    return;
  }

  try{
    state.textContent='Preparing…';

    const reg=await navigator.serviceWorker.register('./sw.js?v=3',{
      scope:'./',
      updateViaCache:'none'
    });

    await navigator.serviceWorker.ready;
    try{await reg.update()}catch(_){}
    if(reg.waiting)reg.waiting.postMessage('SKIP_WAITING');

    // Prime all shell assets while online.
    const shell=[
      './index.html','./app.js','./style.css',
      './manifest.webmanifest','./icon-192.png','./icon-512.png'
    ];
    for(const path of shell){
      try{await fetch(path+'?prime=3',{cache:'reload'})}catch(_){}
    }

    await new Promise(r=>setTimeout(r,900));

    let cached=true;
    for(const path of shell){
      const hit=await caches.match(new URL(path,location.href).href,{ignoreSearch:true});
      if(!hit){cached=false;break}
    }

    if(cached){
      state.textContent='Ready ✓';
      state.style.color='#35d0b2';
      return;
    }

    state.textContent='Open online once';
  }catch(e){
    console.error('Ripple offline setup failed',e);
    state.textContent='Not ready';
  }
}

window.addEventListener('load',setupOffline);
})();
