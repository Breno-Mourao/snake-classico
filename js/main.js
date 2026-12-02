/* =====================================================================
   SNAKE CLÁSSICO — lógica do jogo
   Tudo dentro de um bloco { } para não vazar variáveis para a página.

   Representação (pensada para desempenho):
   • O campo é uma grade C×R; cada casa é um inteiro  i = y*C + x.
   • A cobra é um buffer circular (Int32Array): crescer e andar são O(1),
     sem criar objetos durante a partida.
   • occ (ocupação da cobra) e walls (blocos) são Uint8Array: checar
     colisão custa uma leitura.
   • Moldura + blocos ficam numa camada pré-desenhada (layer); cada quadro
     só copia essa camada e desenha comida, portais e cobra num único fill.
   • O laço de animação (requestAnimationFrame) só roda durante a partida
     e só redesenha quando algo visível muda.
   ===================================================================== */
{
'use strict';

/* ================= 1. Configuração (constantes) ================= */

/* temas: tela (lcd/px) + carcaça (body) + teclas numéricas (key: degradê, número, letras)
   + teclas de função (soft) + OK (ok) + ícones (icon) + aro da tela (ring).
   Contraste da tela ≥ 6:1 em todos. "Original" usa a paleta da Nokia 3310 Jam (itch.io). */
const THEMES=[
  {name:'Grafite', lcd:'#9fbfa6',px:'#232d21',body:['#3e474e','#23292e','#121518'],key:['#59636a','#373f45','#e8eef0','#b6c2c7'],soft:['#2c3338','#171b1f','#c9d3d7'],ok:['#6a757c','#434c52','#f2f5f6'],icon:'#d9e3df',ring:'#2a3136'},
  {name:'Original',lcd:'#c7f0d8',px:'#43523d',body:['#3e474e','#23292e','#121518'],key:['#59636a','#373f45','#e8eef0','#b6c2c7'],soft:['#2c3338','#171b1f','#c9d3d7'],ok:['#6a757c','#434c52','#f2f5f6'],icon:'#d9e3df',ring:'#2a3136'},
  {name:'Oliva',   lcd:'#b3c08a',px:'#263015',body:['#596040','#393e28','#1d2014'],key:['#757b57','#4f553b','#f1f2e4','#cdd0b4'],soft:['#3a3f29','#20231a','#d5d8c2'],ok:['#878d66','#5e6446','#fafbef'],icon:'#e3e6d0',ring:'#3a3f2b'},
  {name:'Âmbar',   lcd:'#e9a23b',px:'#341a03',body:['#4b3b2f','#2e231b','#17110c'],key:['#6b5747','#48392d','#f6eadf','#d4c1af'],soft:['#33281f','#1b1510','#e0d0c0'],ok:['#7d6754','#56463a','#fbf3ea'],icon:'#ecdccb',ring:'#3a2e25'},
  {name:'Glacial', lcd:'#94cce6',px:'#0d2a3d',body:['#5b6871','#3a444b','#1e2429'],key:['#7a8892','#55626b','#eff5f9','#c6d3db'],soft:['#3a444c','#20272c','#d5e0e7'],ok:['#8b99a3','#63717a','#fafdff'],icon:'#e1ebf1',ring:'#3b464e'},
  {name:'Marfim',  lcd:'#8f998f',px:'#171612',body:['#ece8df','#d2cdc1','#aaa597'],key:['#f7f5f0','#d9d4c9','#2a2723','#6d675f'],soft:['#c5bfb2','#a9a397','#2f2c27'],ok:['#8c877c','#6b665d','#fbfaf7'],icon:'#3b3833',ring:'#b9b3a6'}
];
const MODES=[{id:'cls',name:'Clássico'},{id:'lab',name:'Labirinto'},{id:'acc',name:'Acelerando'},{id:'time',name:'Cronômetro'},{id:'por',name:'Portais'}];
const MAPS=['Caixa','Cruz','Corredores'];

/* velocidade por nível (ms por passo): progressão geométrica, cada nível 17% mais rápido (4 → 14 casas/s) */
const SPEED_MS=[250,214,183,156,134,114,98,84,71];
const MAX_LVL=SPEED_MS.length;

const CELL=4;              /* pixels lógicos por casa: segmento 3×3 + 1 px de espaço */
const START_LEN=5;         /* tamanho inicial da cobra */
const TIME_LIMIT=60000;    /* Cronômetro: duração (ms) */
const TIME_BONUS=5000;     /* Cronômetro: tempo extra ao pegar o X (ms) */
const DIE_MS=1300;         /* duração da animação de morte antes da tela de fim */
const BLINK_MS=350;        /* pausa: ritmo da piscada da cabeça */
const GHOST=.42;           /* rastro do LCD lento: opacidade do apagamento a cada quadro */
const GHOST_MS=400;        /* por quanto tempo seguir redesenhando para o rastro sumir */
const GRACE_MS=200;        /* tolerância de último instante (batida ou travessia de borda): base mínima, usa-se a metade */
const STORE_KEY='snake-cfg2';

/* direções: 0 cima · 1 direita · 2 baixo · 3 esquerda (oposta = (d+2)%4) */
const DX=[0,1,0,-1],DY=[-1,0,1,0];
const KEY_DIR={'2':0,'6':1,'8':2,'4':3};
/* teclas físicas → teclas do aparelho (o teclado numérico do PC segue a posição física) */
const KEYMAP={
  ArrowUp:'2',KeyW:'2',Digit2:'2',Numpad8:'2',
  ArrowDown:'8',KeyS:'8',Digit8:'8',Numpad2:'8',
  ArrowLeft:'4',KeyA:'4',Digit4:'4',Numpad4:'4',
  ArrowRight:'6',KeyD:'6',Digit6:'6',Numpad6:'6',
  Enter:'5',NumpadEnter:'5',Space:'5',KeyP:'5',Digit5:'5',Numpad5:'5',
  Escape:'*',NumpadMultiply:'*'
};
/* teclado do aparelho: [tecla, rótulo ou letras, seta] */
const SOFT_KEYS=[['*','Menu'],['5','OK'],['p','Pausa']];
const KEYS=[['1','.,?!'],['2','abc','▲'],['3','def'],['4','ghi','◄'],['5','jkl'],['6','mno','►'],['7','pqrs'],['8','tuv','▼'],['9','wxyz'],['*','menu'],['0','+'],['#','⇧']];

/* ================= 2. Elementos da página ================= */
const $=id=>document.getElementById(id);
const phone=$('aparelho'),lcdEl=$('tela-lcd'),playArea=$('area-jogo'),canvas=$('campo'),overlay=$('sobreposicao');
const keypad=$('teclado'),fsButton=$('botao-tela-cheia'),scoreboard=$('placar'),scoreLeft=$('placar-esquerda'),scoreRight=$('placar-direita');
const staticBand=$('faixa-estatica'),themeMeta=$('meta-cor-tema');
const ctx=canvas.getContext('2d',{alpha:false});                       /* opaco: o navegador compõe mais rápido */
const layer=document.createElement('canvas'),layerCtx=layer.getContext('2d'); /* camada fixa: moldura + blocos */
const canFullscreen=!!(phone.requestFullscreen&&document.fullscreenEnabled);
const reducedMotion=matchMedia('(prefers-reduced-motion:reduce)');

/* ================= 3. Preferências salvas ================= */
/* cfg vai para o localStorage; os nomes curtos mantêm compatibilidade com versões anteriores:
   lvl nível · md modo · mp mapa · wr sem paredes · snd som · kp teclado visível · pal tema · fx estática · hi recordes */
const cfg={lvl:5,md:0,mp:0,wr:false,snd:true,kp:matchMedia('(pointer:coarse)').matches,pal:0,fx:true,hi:{}};
const intIn=(v,min,max,def)=>Number.isInteger(v)&&v>=min&&v<=max?v:def;
try{
  const s=JSON.parse(localStorage.getItem(STORE_KEY)||'{}');
  if(s.hi&&typeof s.hi==='object')cfg.hi=s.hi;
  cfg.lvl=intIn(s.lvl,1,MAX_LVL,5);
  if(s.v===2){cfg.md=intIn(s.md,0,MODES.length-1,0);cfg.wr=!!s.wr}
  else if(Number.isInteger(s.md)&&s.md>=0&&s.md<6){cfg.md=s.md<2?0:s.md-1;cfg.wr=s.md===1}  /* formato antigo */
  else cfg.wr=!!s.wrap;
  cfg.mp=intIn(s.mp,0,MAPS.length-1,0);
  cfg.pal=intIn(s.pal,0,THEMES.length-1,0);
  cfg.snd=s.snd!==false;cfg.fx=s.fx!==false;
  if(typeof s.kp==='boolean')cfg.kp=s.kp;
}catch(e){/* armazenamento indisponível: segue com o padrão */}
function saveCfg(){try{localStorage.setItem(STORE_KEY,JSON.stringify({v:2,...cfg}))}catch(e){}}

const mode=()=>MODES[cfg.md].id;
/* chave do recorde: modo + mapa + bordas; o Clássico mantém as chaves antigas ("p"/"w") */
function recordKey(){
  const m=mode();
  if(m==='cls')return cfg.wr?'w':'p';
  return(m==='lab'?'lab'+cfg.mp:m)+(cfg.wr?'-w':'');
}
const record=()=>cfg.hi[recordKey()]||0;

/* ================= 4. Estado ================= */
let state='menu';          /* menu · help · play · pause · ready (saindo da pausa) · dying · over */
let sel=0;                 /* opção selecionada no menu */
let theme=THEMES[0];

/* grade e escala */
let C=24,R=16;             /* colunas e linhas da grade */
let W=99,H=67;             /* tamanho da tela lógica em pixels (C*CELL+3 × R*CELL+3) */
let K=1;                   /* escala inteira: pixels físicos por pixel lógico */
let N=C*R;                 /* total de casas da partida atual */

/* cobra: buffer circular de casas; head = posição da cabeça no buffer, len = tamanho */
let body=new Int32Array(0),head=0,len=0;
let dir=1,queue=[];        /* direção atual e fila de curvas (até 3) */
let occ=new Uint8Array(0); /* quantos segmentos ocupam cada casa */
let walls=new Uint8Array(0),wallCells=[];
let food=-1,bonus=-1,bonusT=0,portalA=-1,portalB=-1;   /* -1 = não existe */

/* partida */
let score=0,eaten=0,speed=1,timeLeft=0,endReason='',newRecord=false,grace=false;

/* tempo e desenho */
let rafId=0,lastStep=0,lastFrame=0,dieAt=0;
let steps=0,lastSig=-1,changedAt=0;   /* assinatura do último quadro desenhado */

/* utilitários de casa */
const cellX=i=>i%C, cellY=i=>(i/C)|0;
const rnd=(a,b)=>a+Math.random()*(b-a);
const segAt=k=>body[(head+k)%N];      /* k-ésimo segmento (0 = cabeça) */

/* ================= 5. Som ================= */
/* bipes de onda quadrada, como os de celular antigo */
let audio=null;
function beep(freq,dur,delay=0){
  if(!cfg.snd)return;
  try{
    audio=audio||new (window.AudioContext||window.webkitAudioContext)();
    if(audio.state==='suspended')audio.resume();
    const osc=audio.createOscillator(),gain=audio.createGain(),t0=audio.currentTime+delay;
    osc.type='square';osc.frequency.value=freq;gain.gain.value=.035;
    osc.connect(gain).connect(audio.destination);osc.start(t0);osc.stop(t0+dur);
  }catch(e){}
}
const tones=list=>{for(const[f,d,w]of list)beep(f,d,w)};
const SFX={
  click:()=>beep(1500,.015),
  eat:()=>beep(900,.04),
  faster:()=>beep(1300,.04,.05),
  bonus:()=>tones([[1200,.05,0],[1600,.07,.06]]),
  portal:()=>tones([[600,.03,0],[1100,.04,.04]]),
  tick:()=>beep(1500,.02),
  go:()=>tones([[1200,.05,0],[1500,.06,.05]]),
  die:()=>tones([[440,.12,0],[330,.12,.13],[220,.25,.26]]),
  timeUp:()=>tones([[880,.1,0],[880,.1,.18],[660,.3,.36]])
};

/* ================= 6. Aparência (tema, estática, teclado) ================= */
function applyLook(){
  theme=THEMES[cfg.pal];
  const vars={
    '--lcd-fundo':theme.lcd,'--lcd-pixel':theme.px,
    '--corpo-1':theme.body[0],'--corpo-2':theme.body[1],'--corpo-3':theme.body[2],
    '--tecla-1':theme.key[0],'--tecla-2':theme.key[1],'--tecla-texto':theme.key[2],'--tecla-letras':theme.key[3],
    '--funcao-1':theme.soft[0],'--funcao-2':theme.soft[1],'--funcao-texto':theme.soft[2],
    '--ok-1':theme.ok[0],'--ok-2':theme.ok[1],'--ok-texto':theme.ok[2],
    '--icone':theme.icon,'--aro':theme.ring
  };
  const root=document.documentElement.style;
  for(const k in vars)root.setProperty(k,vars[k]);
  themeMeta.content=theme.body[1];
  lcdEl.classList.toggle('tela-lcd--sem-estatica',!cfg.fx);
  keypad.hidden=!cfg.kp;
  buildLayer();
}

/* ================= 7. Tamanho da tela ================= */
/* grade: casa-alvo ≈ 1/22 do menor lado da área (mín. 16 px); limites 14–48 × 10–36 */
function sizeGrid(){
  const w=playArea.clientWidth,h=playArea.clientHeight;if(!w||!h)return;
  const target=Math.max(16,Math.min(w,h)/22);
  C=Math.max(14,Math.min(48,Math.floor(w/target)));
  R=Math.max(10,Math.min(36,Math.floor(h/target)));
  W=C*CELL+3;H=R*CELL+3;
}
/* escala inteira em pixels físicos: todo pixel do LCD tem o mesmo tamanho (sem borrão) */
function fitCanvas(){
  const w=playArea.clientWidth,h=playArea.clientHeight;if(!w||!h)return;
  const dpr=window.devicePixelRatio||1;
  K=Math.max(1,Math.floor(Math.min(w*dpr/W,h*dpr/H)));
  canvas.width=layer.width=W*K;canvas.height=layer.height=H*K;
  canvas.style.width=W*K/dpr+'px';canvas.style.height=H*K/dpr+'px';
  lastSig=-1;                     /* o canvas foi limpo: força redesenho */
  buildLayer();
  if(state==='play'||state==='dying')startLoop();
}
/* a grade só muda fora da partida; durante o jogo apenas a escala se ajusta */
new ResizeObserver(()=>{if(state==='menu'||state==='help')sizeGrid();fitCanvas()}).observe(playArea);

/* ================= 8. Campo: blocos, largada, casas livres, portais ================= */
function addWall(x,y){
  if(x<0||y<0||x>=C||y>=R)return;
  const i=y*C+x;
  if(!walls[i]){walls[i]=1;wallCells.push(i)}
}
/* mapas do Labirinto, gerados a partir do tamanho atual da grade */
function buildWalls(){
  walls=new Uint8Array(N);wallCells=[];
  if(mode()!=='lab')return;
  const cx=C>>1,cy=R>>1;
  if(cfg.mp===0){                 /* Caixa: anel no meio, aberto no centro de cada lado */
    const x0=Math.floor(C*.24),x1=C-1-x0,y0=Math.floor(R*.26),y1=R-1-y0;
    const gx=Math.max(2,Math.floor((x1-x0)/4)),gy=Math.max(2,Math.floor((y1-y0)/4));
    for(let x=x0;x<=x1;x++)if(Math.abs(x-cx)>=gx/2+.5||x===x0||x===x1){addWall(x,y0);addWall(x,y1)}
    for(let y=y0;y<=y1;y++)if(Math.abs(y-cy)>=gy/2+.5||y===y0||y===y1){addWall(x0,y);addWall(x1,y)}
  }else if(cfg.mp===1){           /* Cruz com o centro livre */
    for(let y=2;y<R-2;y++)if(Math.abs(y-cy)>1)addWall(cx,y);
    for(let x=3;x<C-3;x++)if(Math.abs(x-cx)>2)addWall(x,cy);
  }else{                          /* Corredores: barras alternadas, presas em cima e embaixo */
    const stp=Math.max(6,Math.floor(C/5)),gap=Math.max(4,Math.floor(R/4));
    for(let k=1,x=stp;x<C-2;k++,x+=stp)for(let y=0;y<R;y++)if(k%2?y<R-gap:y>=gap)addWall(x,y);
  }
}
/* largada: casa mais perto do centro com o corpo inteiro + 4 casas livres à frente.
   Devolve [casa da cabeça, direção]. */
function findStart(){
  const order=new Int32Array(N);for(let i=0;i<N;i++)order[i]=i;
  const dist=i=>Math.abs(cellX(i)-C/2)+Math.abs(cellY(i)-R/2);
  order.sort((a,b)=>dist(a)-dist(b));
  for(const i of order){
    const x=cellX(i),y=cellY(i);
    for(const d of[1,2,3,0]){
      let ok=true;
      for(let k=-(START_LEN-1);k<=4&&ok;k++){
        const px=x+DX[d]*k,py=y+DY[d]*k;
        ok=px>=0&&py>=0&&px<C&&py<R&&!walls[py*C+px];
      }
      if(ok)return[i,d];
    }
  }
  return[(R>>1)*C+8,1];           /* reserva: na prática nunca acontece */
}
/* casa vazia: sem cobra, bloco, comida, bônus ou portal */
const isFree=i=>!occ[i]&&!walls[i]&&i!==food&&i!==bonus&&i!==portalA&&i!==portalB;
/* casa livre aleatória com margem opcional; se o sorteio falhar, varre o campo todo */
function freeCell(m=0){
  const w=C-2*m,h=R-2*m;
  for(let n=0;n<200;n++){
    const i=(m+Math.floor(Math.random()*h))*C+m+Math.floor(Math.random()*w);
    if(isFree(i))return i;
  }
  const all=[];
  for(let y=m;y<R-m;y++)for(let x=m;x<C-m;x++){const i=y*C+x;if(isFree(i))all.push(i)}
  return all.length?all[Math.floor(Math.random()*all.length)]:-1;
}
/* Portais: dois quadrados longe das bordas (margem 2) e longe um do outro */
function placePortals(){
  portalA=portalB=-1;
  if(mode()!=='por')return;
  const a=freeCell(2);if(a<0)return;
  let b=-1;
  for(let n=0;n<300;n++){
    b=freeCell(2);
    if(b>=0&&Math.abs(cellX(a)-cellX(b))+Math.abs(cellY(a)-cellY(b))>=(C+R)/3)break;
  }
  if(b>=0){portalA=a;portalB=b}
}

/* ================= 9. Partida ================= */
const stepMs=()=>SPEED_MS[(mode()==='acc'?speed:cfg.lvl)-1];
const pointsPerFood=()=>mode()==='acc'?speed:cfg.lvl;

/* cobra: pôr na frente (cabeça), pôr atrás (montagem inicial), tirar a cauda */
function pushHead(i){head=(head-1+N)%N;body[head]=i;len++;occ[i]++}
function pushTail(i){body[(head+len)%N]=i;len++;occ[i]++}
function popTail(){len--;occ[body[(head+len)%N]]--}

function startGame(){
  sizeGrid();N=C*R;fitCanvas();
  body=new Int32Array(N);head=0;len=0;occ=new Uint8Array(N);
  food=bonus=portalA=portalB=-1;
  buildWalls();buildLayer();
  /* cobra reta a partir da largada, cabeça na frente */
  const[start,d]=findStart();dir=d;
  for(let k=0;k<START_LEN;k++)pushTail(start-(DX[d]+DY[d]*C)*k);
  /* reserva o caminho à frente para portal e comida não nascerem na cara da cobra */
  const ahead=[];
  for(let k=1;k<=4;k++){const x=cellX(start)+DX[d]*k,y=cellY(start)+DY[d]*k;if(x>=0&&y>=0&&x<C&&y<R)ahead.push(y*C+x)}
  for(const i of ahead)occ[i]++;
  placePortals();food=freeCell();
  for(const i of ahead)occ[i]--;
  queue=[];score=0;eaten=0;speed=1;timeLeft=TIME_LIMIT;endReason='';newRecord=false;grace=false;steps=0;lastSig=-1;
  state='play';lastStep=lastFrame=performance.now();
  hideOverlay();updateScoreboard();startLoop();
}
/* pausa: o campo continua visível (cabeça piscando e próxima casa marcada);
   PAUSA no topo, instruções no rodapé */
function pauseGame(){
  state='pause';lastSig=-1;
  showOverlay('<div class="etiqueta-lcd pausa__titulo">PAUSA</div>'+
    '<div class="etiqueta-lcd pausa__dica">enter continua · esc menu</div>','pausa');
  startLoop();
}
/* sair da pausa (enter): a cobra continua parada até o jogador apertar uma direção */
function readyGame(){
  state='ready';lastSig=-1;
  showOverlay('<div class="etiqueta-lcd pausa__titulo">PRONTO</div>'+
    '<div class="etiqueta-lcd pausa__dica">aperte uma direção · esc volta</div>','pausa');
  startLoop();
}
/* volta ao jogo de fato */
function goPlay(){state='play';lastStep=lastFrame=performance.now();lastSig=-1;hideOverlay();SFX.go();startLoop()}
/* direção vinda de tecla ou deslize: no estado "pronto" ela também despausa
   (meia-volta é ignorada e não despausa) */
function steer(d){
  if(state!=='ready')return turn(d);
  const last=queue.length?queue[queue.length-1]:dir;
  if(d===(last+2)%4)return;
  turn(d);goPlay();
}

/* curva: ignora repetir a direção ou dar meia-volta; guarda até 3 curvas rápidas */
function turn(d){
  const last=queue.length?queue[queue.length-1]:dir;
  if(d===last||d===(last+2)%4||queue.length>=3)return;
  queue.push(d);
}

/* próxima casa da cabeça na direção d, sem alterar nada.
   Devolve a casa, ou -1 se for fatal (borda, bloco ou corpo).
   viaPortal indica teleporte; crossesEdge indica que vai atravessar a borda (modo Sem paredes). */
let viaPortal=false,crossesEdge=false;
function nextCell(d){
  viaPortal=crossesEdge=false;
  const h=segAt(0);
  let x=cellX(h)+DX[d],y=cellY(h)+DY[d];
  if(x<0||y<0||x>=C||y>=R){
    if(!cfg.wr)return-1;
    x=(x+C)%C;y=(y+R)%R;crossesEdge=true;
  }
  let i=y*C+x;
  if(i===portalA||i===portalB){   /* entra num portal e sai do outro, na mesma direção */
    const o=i===portalA?portalB:portalA;
    x=cellX(o)+DX[d];y=cellY(o)+DY[d];
    if(cfg.wr){x=(x+C)%C;y=(y+R)%R}
    else if(x<0||y<0||x>=C||y>=R)return-1;
    i=y*C+x;viaPortal=true;
  }
  if(walls[i])return-1;
  /* pode entrar na casa da cauda: ela sai neste mesmo passo (desde que não coma) */
  if(occ[i]&&!(occ[i]===1&&i!==food&&i===segAt(len-1)))return-1;
  return i;
}

/* um passo da cobra */
function step(){
  if(queue.length)dir=queue.shift();
  const next=nextCell(dir);
  if(next<0||crossesEdge){
    /* tolerância de último instante: antes de bater, ou de atravessar a borda no modo
       Sem paredes, espera metade de um passo (base mín. GRACE_MS) uma única vez.
       Uma curva nesse intervalo salva a cobra (ou evita a travessia). */
    if(!grace){grace=true;lastStep+=Math.max(stepMs(),GRACE_MS)/2-stepMs();return}
    if(next<0)return endGame();       /* travessia segue normalmente após a espera */
  }
  grace=false;
  if(viaPortal)SFX.portal();
  const eat=next===food;
  if(!eat)popTail();
  pushHead(next);
  if(eat){
    score+=pointsPerFood();eaten++;SFX.eat();
    if(mode()==='acc'&&eaten%3===0&&speed<MAX_LVL){speed++;SFX.faster()}
    food=freeCell();
    if(food<0)return endGame();                       /* campo cheio */
    if(eaten%5===0&&bonus<0){bonus=freeCell();bonusT=Math.round((C+R)*.6)}
  }
  if(bonus>=0){
    if(next===bonus){                                 /* bônus: vale mais quanto antes for pego */
      score+=pointsPerFood()*Math.max(1,bonusT);bonus=-1;SFX.bonus();
      if(mode()==='time')timeLeft+=TIME_BONUS;
    }else if(--bonusT<=0)bonus=-1;
  }
  steps++;updateScoreboard();
}

/* Cronômetro: desconta o tempo real entre quadros */
function updateClock(t){
  const before=Math.ceil(timeLeft/1000);
  timeLeft-=t-lastFrame;lastFrame=t;
  if(timeLeft<=0){timeLeft=0;updateScoreboard();return endGame('time')}
  if(Math.ceil(timeLeft/1000)!==before){updateScoreboard();if(timeLeft<=5000)SFX.tick()}
}

function endGame(reason=''){
  state='dying';dieAt=performance.now();endReason=reason;
  (reason==='time'?SFX.timeUp:SFX.die)();
  newRecord=score>record();
  if(newRecord){cfg.hi[recordKey()]=score;saveCfg()}
  updateScoreboard();
}
function showGameOver(){
  state='over';
  showOverlay(`<div class="sobreposicao__titulo">${endReason==='time'?'TEMPO!':'FIM DE JOGO'}</div><div>Pontos ${score}</div>`+
    `<small class="sobreposicao__dica">${newRecord?'Novo recorde!':'Recorde '+record()}</small>`+
    `<small class="sobreposicao__dica">enter jogar de novo</small><small class="sobreposicao__dica">esc menu</small>`,'status');
}

/* ================= 10. Desenho ================= */
/* camada fixa: moldura (contínua ou pontilhada) e blocos.
   Refeita só ao mudar grade, escala, tema ou bordas. */
function buildLayer(){
  if(!layer.width)return;
  const c=layerCtx;
  c.setTransform(K,0,0,K,0,0);c.clearRect(0,0,W,H);c.fillStyle=theme.px;c.beginPath();
  if(cfg.wr){
    for(let i=0;i<W;i+=2){c.rect(i,0,1,1);c.rect(i,H-1,1,1)}
    for(let i=0;i<H;i+=2){c.rect(0,i,1,1);c.rect(W-1,i,1,1)}
  }else{c.rect(0,0,W,1);c.rect(0,H-1,W,1);c.rect(0,0,1,H);c.rect(W-1,0,1,H)}
  /* blocos: casa cheia de 4 px (inclui o espaço), para vizinhos formarem parede contínua */
  for(const i of wallCells){
    const x=cellX(i),y=cellY(i);
    c.rect(2+x*CELL-(x>0),2+y*CELL-(y>0),x>0?4:3,y>0?4:3);
  }
  c.fill();
}
/* sprites 3×3 em pixels lógicos, somados ao caminho atual (desenhados no fill final) */
function addFood(i){const x=2+cellX(i)*CELL,y=2+cellY(i)*CELL;ctx.rect(x+1,y,1,1);ctx.rect(x,y+1,1,1);ctx.rect(x+2,y+1,1,1);ctx.rect(x+1,y+2,1,1)}
function addBonus(i){const x=2+cellX(i)*CELL,y=2+cellY(i)*CELL;ctx.rect(x,y,1,1);ctx.rect(x+2,y,1,1);ctx.rect(x+1,y+1,1,1);ctx.rect(x,y+2,1,1);ctx.rect(x+2,y+2,1,1)}
function addPortal(i,big){
  const x=2+cellX(i)*CELL,y=2+cellY(i)*CELL;
  if(big){ctx.rect(x-1,y-1,5,1);ctx.rect(x-1,y+3,5,1);ctx.rect(x-1,y,1,3);ctx.rect(x+3,y,1,3)}  /* pulso grande 5×5 */
  else{ctx.rect(x,y,3,1);ctx.rect(x,y+2,3,1);ctx.rect(x,y+1,1,1);ctx.rect(x+2,y+1,1,1)}         /* pulso pequeno 3×3 */
}
/* cobra: segmentos 3×3 ligados ao seguinte por uma ponte de 1 px quando são vizinhos
   (não liga através da borda nem de portal) */
function addSnake(skipHead){
  for(let k=0;k<len;k++){
    if(k===0&&skipHead){continue}
    const i=segAt(k),x=cellX(i),y=cellY(i),px=2+x*CELL,py=2+y*CELL;
    ctx.rect(px,py,3,3);
    if(k===len-1)continue;
    const n=segAt(k+1),dx=cellX(n)-x,dy=cellY(n)-y;
    if(dy===0&&dx===1)ctx.rect(px+3,py,1,3);
    else if(dy===0&&dx===-1)ctx.rect(px-1,py,1,3);
    else if(dx===0&&dy===1)ctx.rect(px,py+3,3,1);
    else if(dx===0&&dy===-1)ctx.rect(px,py-1,3,1);
  }
}
function draw(t){
  /* fundo: com estática ligada, apaga só em parte (rastro do LCD lento) */
  ctx.setTransform(1,0,0,1,0,0);
  const live=state==='play'||state==='dying';         /* pausado: quadro nítido, sem rastro */
  ctx.globalAlpha=cfg.fx&&live?GHOST:1;ctx.fillStyle=theme.lcd;ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.globalAlpha=1;ctx.drawImage(layer,0,0);
  /* tudo o que é escuro vai num único caminho e num único fill */
  ctx.setTransform(K,0,0,K,0,0);ctx.fillStyle=theme.px;ctx.beginPath();
  if(portalA>=0){const big=Math.floor(t/300)%2===1;addPortal(portalA,big);addPortal(portalB,big)}
  if(food>=0)addFood(food);
  if(bonus>=0&&(bonusT>6||Math.floor(t/120)%2))addBonus(bonus);   /* pisca perto de sumir */
  const blinkOff=state==='dying'&&Math.floor((t-dieAt)/160)%2===1; /* na morte a cobra pisca */
  const held=state==='pause'||state==='ready';
  const headOff=held&&Math.floor(t/BLINK_MS)%2===1;                /* na pausa a cabeça pisca */
  if(!blinkOff)addSnake(headOff);
  if(held)addNextMark();
  ctx.fill();
  /* olho: um pixel claro na cabeça, do lado para onde ela vai */
  if(!blinkOff&&!headOff){const h=segAt(0);ctx.fillStyle=theme.lcd;ctx.fillRect(2+cellX(h)*CELL+1+DX[dir],2+cellY(h)*CELL+1+DY[dir],1,1)}
}
/* pausa: pontos no centro das duas próximas casas, mostrando para onde a cobra vai
   (considera a curva já escolhida e a travessia de borda; para ao encontrar a borda com paredes) */
function addNextMark(){
  const d=queue.length?queue[0]:dir,h=segAt(0);
  let x=cellX(h),y=cellY(h);
  for(let k=0;k<2;k++){
    x+=DX[d];y+=DY[d];
    if(x<0||y<0||x>=C||y>=R){if(!cfg.wr)return;x=(x+C)%C;y=(y+R)%R}
    ctx.rect(2+x*CELL+1,2+y*CELL+1,1,1);
  }
}
/* só redesenha quando algo visível muda (passo, piscada, curva escolhida) ou enquanto o rastro assenta */
function render(t){
  /* assinatura do quadro: cada parte numa faixa própria de bits (sem colisão) */
  const held=state==='pause'||state==='ready';
  const sig=steps*4096
    +(held?1024*queue.length+256*(queue.length?queue[0]:dir)+128*(Math.floor(t/BLINK_MS)%2)+64:0)
    +(bonus>=0&&bonusT<=6?Math.floor(t/120)%2:0)*8
    +(portalA>=0?Math.floor(t/300)%2:0)*4
    +(state==='dying'?2+Math.floor((t-dieAt)/160)%2:0);
  if(sig!==lastSig){lastSig=sig;changedAt=t;draw(t)}
  else if(cfg.fx&&t-changedAt<GHOST_MS)draw(t);
}

/* ================= 11. Laço de animação ================= */
/* roda só durante a partida (jogo, pausa, pronto, morte); nos menus para sozinho (economiza CPU e bateria) */
function startLoop(){if(!rafId)rafId=requestAnimationFrame(loop)}
function loop(t){
  rafId=0;
  if(state==='play'){
    if(mode()==='time')updateClock(t);
    const ms=stepMs();
    if(state==='play'&&t-lastStep>=ms){
      lastStep+=ms;                 /* ritmo estável: não acumula atraso de quadro */
      if(t-lastStep>ms)lastStep=t;  /* depois de uma travada, não tenta "alcançar" passos perdidos */
      step();
    }
  }else if(state==='dying'&&t-dieAt>DIE_MS){showGameOver();return}
  if(state==='play'||state==='dying'||state==='pause'||state==='ready'){render(t);rafId=requestAnimationFrame(loop)}
}

/* ================= 12. Placar e sobreposições ================= */
/* só mexe no DOM quando o texto muda */
const setText=(el,s)=>{if(el.textContent!==s)el.textContent=s};
function updateScoreboard(){
  if(state==='menu'||state==='help'){setText(scoreLeft,'SNAKE');setText(scoreRight,'Recorde '+record());return}
  setText(scoreLeft,String(score).padStart(4,'0'));
  if(mode()==='time')setText(scoreRight,'T '+Math.ceil(timeLeft/1000));
  else if(bonus>=0)setText(scoreRight,'X '+String(bonusT).padStart(2,'0'));
  else setText(scoreRight,mode()==='acc'?'Vel '+speed:'Nível '+cfg.lvl);
}
/* kind: '' (menu/ajuda) · 'status' (fim de jogo, texto grande) · 'pausa' (campo visível) */
function showOverlay(html,kind=''){
  overlay.innerHTML=html;
  overlay.classList.toggle('sobreposicao--status',kind==='status');
  overlay.classList.toggle('sobreposicao--pausa',kind==='pausa');
  overlay.hidden=false;
}
function hideOverlay(){overlay.hidden=true}

/* opções do menu (Mapa só aparece no Labirinto; Tela cheia só se o navegador permitir) */
function menuItems(){
  const m=mode();
  return[
    {id:'start',label:'Novo jogo',value:''},
    {id:'mode',label:'Modo',value:MODES[cfg.md].name},
    {id:'wr',label:'Bordas',value:cfg.wr?'Sem paredes':'Paredes'},
    ...(m==='lab'?[{id:'map',label:'Mapa',value:'◄ '+MAPS[cfg.mp]+' ►'}]:[]),
    {id:'lvl',label:'Nível',value:m==='acc'?'Auto':'◄ '+cfg.lvl+' ►'},
    {id:'pal',label:'Tema',value:theme.name},
    {id:'fx',label:'Estática',value:cfg.fx?'Ligada':'Desligada'},
    {id:'snd',label:'Som',value:cfg.snd?'Ligado':'Desligado'},
    {id:'kp',label:'Teclado',value:cfg.kp?'Visível':'Oculto'},
    ...(canFullscreen?[{id:'fs',label:'Tela cheia',value:document.fullscreenElement?'Sim':'Não'}]:[]),
    {id:'help',label:'Ajuda',value:''}
  ];
}
function showMenu(){
  state='menu';
  const items=menuItems();sel=Math.min(sel,items.length-1);
  showOverlay(`<div class="sobreposicao__titulo">SNAKE</div><ul class="menu-opcoes">${items.map((it,k)=>
    `<li data-i="${k}"${k===sel?' class="selecionada"':''}><span>${it.label}</span><span>${it.value}</span></li>`).join('')}</ul>`);
  updateScoreboard();
}
/* d = -1/+1 muda o valor da opção; 0 confirma (ou avança o valor) */
function menuAction(d){
  const id=menuItems()[sel].id,cycle=(v,n)=>(v+(d<0?n-1:1))%n;
  switch(id){
    case'start':if(d===0)startGame();return;
    case'help':if(d===0)showHelp();return;
    case'lvl':if(mode()!=='acc')cfg.lvl=d?Math.min(MAX_LVL,Math.max(1,cfg.lvl+d)):cfg.lvl%MAX_LVL+1;break;
    case'mode':cfg.md=cycle(cfg.md,MODES.length);break;
    case'wr':cfg.wr=!cfg.wr;break;
    case'map':cfg.mp=cycle(cfg.mp,MAPS.length);break;
    case'pal':cfg.pal=cycle(cfg.pal,THEMES.length);break;
    case'fx':cfg.fx=!cfg.fx;break;
    case'snd':cfg.snd=!cfg.snd;break;
    case'kp':cfg.kp=!cfg.kp;break;
    case'fs':toggleFullscreen();break;
  }
  saveCfg();applyLook();showMenu();
}
function showHelp(){
  state='help';
  showOverlay(`<div class="sobreposicao__titulo">AJUDA</div><div class="ajuda">
    <div><b>Mover</b>: deslize, setas, WASD ou 2 4 6 8</div>
    <div><b>Pausa</b>: Enter; para voltar, Enter e uma direção · <b>Menu</b>: Esc · <b>Tela cheia</b>: F</div>
    <div><b>Pontos</b>: comida vale o nível; o X vale mais quanto antes pegar</div>
    <div><b>Bordas</b>: Paredes matam; Sem paredes atravessa (com pausa curta na borda)</div>
    <div><b>Labirinto</b>: desvie dos blocos · <b>Acelerando</b>: fica mais rápido a cada 3 comidas</div>
    <div><b>Cronômetro</b>: 60 s; o X dá +5 s · <b>Portais</b>: entre num □ e saia no outro</div></div>
    <small class="sobreposicao__dica">enter ou toque para voltar</small>`);
  updateScoreboard();
}
/* toque/clique na sobreposição: escolhe opção do menu ou fecha a ajuda */
overlay.addEventListener('click',e=>{
  if(state==='help')return showMenu();
  if(state==='pause')return readyGame();             /* toque na tela pausada: fica pronto para continuar */
  const li=state==='menu'&&e.target.closest('li');
  if(li){sel=+li.dataset.i;menuAction(0)}
});

/* ================= 13. Tela cheia ================= */
function toggleFullscreen(){
  try{
    if(document.fullscreenElement)document.exitFullscreen();
    else{const p=phone.requestFullscreen({navigationUI:'hide'});if(p&&p.catch)p.catch(()=>{})}
  }catch(e){}
}
fsButton.hidden=!canFullscreen;
fsButton.addEventListener('click',()=>{toggleFullscreen();fsButton.blur()});
document.addEventListener('fullscreenchange',()=>{if(state==='menu')showMenu()});

/* ================= 14. Entrada ================= */
/* toda tecla (do aparelho, física ou toque) passa por aqui; k é a tecla do aparelho */
function press(k){
  if(k==='p'){                    /* tecla de função Pausa */
    if(state==='play')return pauseGame();
    if(state==='pause')return readyGame();
    if(state==='ready')return pauseGame();
    k='*';
  }
  if(state!=='play'&&!(k in KEY_DIR&&(state==='pause'||state==='ready')))SFX.click();
  switch(state){
    case'menu':{
      const n=menuItems().length;
      if(k==='2'){sel=(sel+n-1)%n;showMenu()}
      else if(k==='8'){sel=(sel+1)%n;showMenu()}
      else if(k==='4')menuAction(-1);
      else if(k==='6')menuAction(1);
      else if(k==='5')menuAction(0);
      break;
    }
    case'help':if(k==='5'||k==='*')showMenu();break;
    case'play':if(k in KEY_DIR)turn(KEY_DIR[k]);else if(k==='5'||k==='*')pauseGame();break;
    case'pause':if(k in KEY_DIR)turn(KEY_DIR[k]);else if(k==='5')readyGame();else if(k==='*')showMenu();break;
    case'ready':if(k in KEY_DIR)steer(KEY_DIR[k]);else if(k==='*')pauseGame();break;
    case'over':if(k==='5')startGame();else if(k==='*')showMenu();break;
  }
}

/* monta o teclado do aparelho */
keypad.innerHTML=
  `<div class="teclado__funcao">${SOFT_KEYS.map(([k,label])=>
    `<button type="button" class="tecla tecla--funcao${k==='5'?' tecla--ok':''}" data-k="${k}" aria-label="${label}">${label}</button>`).join('')}</div>`+
  `<div class="teclado__numeros">${KEYS.map(([k,letters,arrow])=>
    `<button type="button" class="tecla${arrow?' tecla--direcao':''}" data-k="${k}" aria-label="Tecla ${k}">`+
    `<b class="tecla__numero">${k}${arrow?`<i class="tecla__seta">${arrow}</i>`:''}</b><span class="tecla__letras">${letters||'&nbsp;'}</span></button>`).join('')}</div>`;
/* durante o jogo responde já no toque (sem esperar o click);
   nos menus usa o click, que é o gesto que o navegador aceita para tela cheia */
keypad.addEventListener('pointerdown',e=>{
  const b=e.target.closest('.tecla');
  if(b&&state==='play'){e.preventDefault();b.dataset.done='1';press(b.dataset.k)}
});
keypad.addEventListener('click',e=>{
  const b=e.target.closest('.tecla');if(!b)return;
  if(b.dataset.done){delete b.dataset.done;return}  /* já tratado no pointerdown */
  press(b.dataset.k);if(e.detail)b.blur();
});

/* teclado físico: acende a tecla correspondente do aparelho */
function flashKey(k){
  const b=keypad.querySelector(`[data-k="${k}"]`);if(!b)return;
  b.classList.add('tecla--pressionada');setTimeout(()=>b.classList.remove('tecla--pressionada'),110);
}
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.target.closest&&e.target.closest('button')&&(e.code==='Enter'||e.code==='Space'))return; /* o botão focado já trata */
  if(e.code==='KeyF'){e.preventDefault();if(canFullscreen)toggleFullscreen();return}
  const k=KEYMAP[e.code];if(!k)return;
  e.preventDefault();
  if(e.repeat&&state!=='play')return;
  press(k);flashKey(k);
});

/* deslizar o dedo na tela: cada 14 px numa direção vira uma curva */
let swipeX=0,swipeY=0,swiping=false;
playArea.addEventListener('pointerdown',e=>{swipeX=e.clientX;swipeY=e.clientY;swiping=true},{passive:true});
playArea.addEventListener('pointermove',e=>{
  if(!swiping||!(state==='play'||state==='pause'||state==='ready'))return;
  const dx=e.clientX-swipeX,dy=e.clientY-swipeY;
  if(Math.max(Math.abs(dx),Math.abs(dy))<14)return;
  steer(Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0));
  swipeX=e.clientX;swipeY=e.clientY;
},{passive:true});
addEventListener('pointerup',()=>{swiping=false},{passive:true});
addEventListener('pointercancel',()=>{swiping=false},{passive:true});
/* trocar de aba pausa o jogo */
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(state==='play'||state==='ready'))pauseGame()});

/* ================= 15. Estática em rajadas ================= */
/* intervalo (2,2–9,5 s), espessura, velocidade e força sorteados; 70% das vezes a tela
   treme; 22% das vezes a faixa passa de novo logo em seguida (eco) */
function staticBurst(){
  if(!cfg.fx||reducedMotion.matches||document.hidden||!staticBand.animate)return;
  const h=rnd(22,42),dur=rnd(700,1900),op=rnd(.45,1);
  staticBand.style.height=h+'%';
  staticBand.animate(
    [{transform:'translateY(-100%)',opacity:op},{transform:`translateY(${Math.round(100/h*100)}%)`,opacity:op*rnd(.6,1)}],
    {duration:dur,easing:'cubic-bezier(.4,.1,.6,.9)'});
  if(Math.random()<.7){
    const shake=[{transform:'none'}];
    for(let k=0;k<4;k++)shake.push({transform:`translateX(${rnd(-1.6,1.6).toFixed(1)}px)`});
    shake.push({transform:'none'});
    for(const el of[playArea,scoreboard])el.animate(shake,{duration:dur*rnd(.25,.5),delay:dur*rnd(.1,.5),easing:'steps(4)'});
  }
  if(Math.random()<.22)setTimeout(staticBurst,dur+rnd(80,400));
}
(function scheduleStatic(){setTimeout(()=>{staticBurst();scheduleStatic()},rnd(2200,9500))})();
setTimeout(staticBurst,1200);

/* ================= 16. Início ================= */
sizeGrid();N=C*R;fitCanvas();applyLook();showMenu();
}
