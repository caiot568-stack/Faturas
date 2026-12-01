/* ===== 1. CONFIGURAÇÃO DO FIREBASE ===== */
const FIREBASE_CONFIG={
  apiKey:"AIzaSyDk8FofZ516-sy_hdG7WB8yTfPUu91_Zvc",
  authDomain:"faturas-f8cdc.firebaseapp.com",
  projectId:"faturas-f8cdc",
  storageBucket:"faturas-f8cdc.firebasestorage.app",
  messagingSenderId:"696161254208",
  appId:"1:696161254208:web:e6d169f7d827600ac8d8a5"
};

/* ===== 2. FUNÇÕES AUXILIARES ===== */
const $=id=>document.getElementById(id);
const brl=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fd=s=>{if(!s)return'-';const[a,m,d]=s.split('-');return`${d}/${m}/${a}`};
const total=f=>f.itens.reduce((s,i)=>s+i.q*i.p,0);
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const COLS=[{k:'preparo',n:'Em preparo',c:'#e0a526'},{k:'concluida',n:'Concluídas',c:'#1f6f5c'}];
const TAGCOL=n=>norm(n)==='atencao'?'#d9534f':`hsl(${[...n].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,7)} 55% 42%)`;
const chip=t=>`<span class="tg" style="background:${TAGCOL(t)}">${esc(t)}</span>`;
const allTags=()=>{const s=new Set(['Atenção']);F.forEach(f=>(f.tags||[]).forEach(t=>s.add(t)));return[...s]};
const me=Math.random().toString(36).slice(2);

/* ===== 3. ESTADO (dados em memória) ===== */
let F=new Map(),P=new Map(),cur=null,coll=null,pcoll=null,timers={},Q='',MORE={};

/* ===== 4. QUADRO DE FATURAS ===== */
function board(){
$('cols').innerHTML=COLS.map(c=>{
const all=[...F.entries()].filter(([,f])=>f.status===c.k&&norm(f.cli+' '+(f.tags||[]).join(' ')).includes(norm(Q))).sort((a,b)=>(b[1].moved||b[1].created)-(a[1].moved||a[1].created));
const n=MORE[c.k]||5;const l=Q?all:all.slice(0,n);
return`<div class="col" data-k="${c.k}" style="--c:${c.c}"><h2>${c.n} (${all.length})</h2><div class="sum">${brl(all.reduce((s,[,f])=>s+total(f),0))}</div>
${l.map(([id,f])=>`<div class="card" draggable="true" data-id="${id}"><div class="ch"><b>${esc(f.cli||'Sem cliente')}</b><span class="tags">${(f.tags||[]).map(chip).join('')}</span></div><span class="v">${brl(total(f))}</span><br><small>${fd(f.data)}${f.ven?' · vence '+fd(f.ven):''}</small>
<div class="act"><button data-mv="${id}" type="button">${c.k==='preparo'?'Concluir →':'← Reabrir'}</button><button data-aten="${id}" type="button">${(f.tags||[]).some(x=>norm(x)==='atencao')?'Tirar atenção':'⚠ Atenção'}</button></div></div>`).join('')||`<div class="empty">${Q?'Nenhuma fatura encontrada':'Arraste uma fatura para cá'}</div>`}
${!Q&&all.length>n?`<div style="display:flex;gap:8px"><button data-more="${c.k}" type="button" style="flex:1">Ver mais (+10)</button><button data-all="${c.k}" type="button" style="flex:1">Ver tudo (${all.length})</button></div>`:''}${!Q&&n>5&&all.length>5?`<button data-less="${c.k}" type="button" style="width:100%;margin-top:6px">Ver menos</button>`:''}</div>`}).join('');
}
function persist(id,now){
const f=F.get(id);if(!f||!coll)return;
f.by=me;clearTimeout(timers[id]);
const go=async()=>{try{await coll.doc(id).set({...f});$('st').textContent='Sincronizado'}catch(e){$('st').textContent='Erro ao salvar (confira as regras do Firestore)'}};
if(now)go();else timers[id]=setTimeout(go,400);
}
function move(id,k){const f=F.get(id);if(!f||f.status===k)return;f.status=k;f.moved=Date.now();persist(id,true);board();if(cur===id)edHead()}

/* ===== 5. EDIÇÃO DA FATURA ===== */
function edHead(){const f=F.get(cur);$('mover').textContent=f.status==='preparo'?'Concluir fatura →':'← Reabrir fatura'}
function sheet(){
const f=F.get(cur);if(!f)return;
$('sheet').innerHTML=`<div class="hd"><h1>FATURA</h1><div class="meta"><div>Data: ${fd(f.data)}</div><div>Vencimento: ${fd(f.ven)}</div></div></div>
<div class="cli"><h4>Cliente</h4><div class="n">${esc(f.cli||'-')}</div>${f.cnpj?`<div>CNPJ: ${esc(f.cnpj)}</div>`:''}</div>
<table><thead><tr><th>Descrição</th><th class="r">Qtd</th><th class="r">Preço unit.</th><th class="r">Total</th></tr></thead><tbody>
${f.itens.map(i=>`<tr><td>${esc(i.d)}</td><td class="r">${i.q}</td><td class="r">${brl(i.p)}</td><td class="r">${brl(i.q*i.p)}</td></tr>`).join('')}</tbody></table>
<div class="tot"><span>Total</span><span>${brl(total(f))}</span></div>${f.obs?`<div class="notes"><h4>Observações</h4>${esc(f.obs)}</div>`:''}`;
}
function list(){
const f=F.get(cur);
$('itens').innerHTML=f.itens.map((it,i)=>`<div class="item"><div class="ln"><div class="ac"><label>Descrição</label><input autocomplete="off" data-i="${i}" data-k="d" value="${esc(it.d)}"><div class="sug"></div></div><button class="x" data-del="${i}" type="button" aria-label="Remover item">✕</button></div>
<div class="row"><div><label>Qtd</label><input type="number" min="0" step="any" data-i="${i}" data-k="q" value="${it.q}"></div><div><label>Preço unit. (R$)</label><input type="number" min="0" step="0.01" data-i="${i}" data-k="p" value="${it.p}"></div></div></div>`).join('');
}
function fill(){
const f=F.get(cur);
for(const k of ['cli','cnpj','data','ven','obs'])if(document.activeElement!==$(k))$(k).value=f[k]||'';
if($('itens').children.length!==f.itens.length)list();
else document.querySelectorAll('#itens input').forEach(e=>{if(e!==document.activeElement)e.value=f.itens[e.dataset.i][e.dataset.k]});
}
function open(id){cur=id;$('ed').classList.add('on');list();fill();sheet();edHead();tagsUI()}
function close(){cur=null;$('ed').classList.remove('on');board()}
function create(){
const id=Date.now().toString(36)+Math.random().toString(36).slice(2,5);
F.set(id,{cli:'',cnpj:'',data:new Date().toISOString().slice(0,10),ven:'',obs:'',itens:[{d:'',q:1,p:0}],status:'preparo',tags:[],created:Date.now()});
persist(id,true);open(id);
}
function edit(){sheet();persist(cur)}

/* ===== 6. PRODUTOS (catálogo) ===== */
function prodList(){
const q=norm($('pbusca').value);
const l=[...P.entries()].filter(([,p])=>norm(p.nome).includes(q)).sort((a,b)=>a[1].nome.localeCompare(b[1].nome));
$('plist').innerHTML=l.map(([id,p])=>`<div class="prow"><span class="pn">${esc(p.nome)}</span><input type="number" min="0" step="0.01" value="${p.preco}" data-pid="${id}" aria-label="Preço"><button class="x" data-pdel="${id}" type="button" aria-label="Excluir produto">✕</button></div>`).join('')||'<div class="empty">Nenhum produto</div>';
}
function prodAdd(){
const nome=$('pnome').value.trim(),preco=parseFloat($('ppreco').value)||0;
if(!nome){$('pnome').focus();return}
const ex=[...P.entries()].find(([,p])=>norm(p.nome)===norm(nome));
const id=ex?ex[0]:Date.now().toString(36)+Math.random().toString(36).slice(2,5);
const p={nome,preco,created:ex?ex[1].created:Date.now()};
P.set(id,p);if(pcoll)pcoll.doc(id).set(p).catch(()=>{});
$('pnome').value='';$('ppreco').value='';prodList();$('pnome').focus();
}

/* ===== 6B. ETIQUETAS ===== */
function tagsUI(){
const t=F.get(cur).tags||[];
$('tags').innerHTML=t.map((x,i)=>`<span class="tg" style="background:${TAGCOL(x)}">${esc(x)}<button class="tgx" data-tgdel="${i}" type="button" aria-label="Remover etiqueta">✕</button></span>`).join('')||'<small style="color:var(--mute)">Nenhuma etiqueta</small>';
$('tagsug').innerHTML=allTags().filter(x=>!t.some(y=>norm(y)===norm(x))).map(x=>`<button class="tgs" data-tgadd="${esc(x)}" type="button">+ ${esc(x)}</button>`).join('');
}
function tagAdd(name){
const f=F.get(cur);name=String(name||'').trim();if(!name)return;
f.tags=f.tags||[];if(f.tags.some(x=>norm(x)===norm(name)))return;
f.tags.push(name);tagsUI();edit();
}

/* ===== 6C. BUSCA DE PRODUTOS (sem acento / maiúscula) ===== */
function showSug(el){
const box=el.closest('.ac').querySelector('.sug'),q=norm(el.value);
const l=[...P.entries()].filter(([,p])=>norm(p.nome).includes(q)).sort((a,b)=>a[1].nome.localeCompare(b[1].nome)).slice(0,8);
box.innerHTML=(l.length===1&&norm(l[0][1].nome)===q)?'':l.map(([id,p])=>`<button type="button" data-pick="${id}" data-i="${el.dataset.i}"><span>${esc(p.nome)}</span><span>${brl(p.preco)}</span></button>`).join('');
}

/* ===== 7. EVENTOS ===== */
document.addEventListener('input',e=>{
const t=e.target,f=F.get(cur);if(!f)return;
if(['cli','cnpj','data','ven','obs'].includes(t.id))f[t.id]=t.value;
else if(t.dataset.k){
const i=+t.dataset.i,it=f.itens[i],k=t.dataset.k;
it[k]=k==='d'?t.value:(parseFloat(t.value)||0);
if(k==='d'){ /* auto-preenchimento do preço */
const m=[...P.entries()].find(([,p])=>norm(p.nome)===norm(t.value));
if(m){if(it.pid!==m[0]){it.pid=m[0];it.p=m[1].preco;const pi=document.querySelector(`#itens input[data-i="${i}"][data-k="p"]`);if(pi)pi.value=m[1].preco}}
else delete it.pid;
showSug(t);
}
}else return;
edit();
});
document.addEventListener('change',e=>{
const t=e.target;
if(t.dataset.pid){const p=P.get(t.dataset.pid);if(!p)return;p.preco=parseFloat(t.value)||0;if(pcoll)pcoll.doc(t.dataset.pid).set(p).catch(()=>{})}
});
document.addEventListener('click',e=>{
const t=e.target;
const pk=t.closest('[data-pick]');
if(!pk)document.querySelectorAll('.sug').forEach(x=>x.innerHTML='');
if(pk){const p=P.get(pk.dataset.pick),it=F.get(cur).itens[+pk.dataset.i];if(p&&it){it.d=p.nome;it.p=p.preco;it.pid=pk.dataset.pick;list();edit()}return}
if(t.dataset.tgdel!==undefined){F.get(cur).tags.splice(+t.dataset.tgdel,1);tagsUI();edit();return}
if(t.dataset.tgadd){tagAdd(t.dataset.tgadd);return}
if(t.dataset.aten){const f=F.get(t.dataset.aten);f.tags=f.tags||[];const i=f.tags.findIndex(x=>norm(x)==='atencao');if(i<0)f.tags.push('Atenção');else f.tags.splice(i,1);persist(t.dataset.aten,true);board();return}
if(t.dataset.del!==undefined){F.get(cur).itens.splice(+t.dataset.del,1);list();edit();return}
if(t.dataset.pdel){P.delete(t.dataset.pdel);if(pcoll)pcoll.doc(t.dataset.pdel).delete().catch(()=>{});prodList();return}
if(t.dataset.more){MORE[t.dataset.more]=(MORE[t.dataset.more]||5)+10;board();return}
if(t.dataset.all){MORE[t.dataset.all]=Infinity;board();return}
if(t.dataset.less){MORE[t.dataset.less]=5;board();return}
if(t.dataset.mv){const f=F.get(t.dataset.mv);move(t.dataset.mv,f.status==='preparo'?'concluida':'preparo');return}
const c=t.closest('.card');if(c&&!t.closest('button'))open(c.dataset.id);
});
$('nova').onclick=create;$('fechar').onclick=close;$('print').onclick=()=>window.print();
$('busca').oninput=e=>{Q=e.target.value;board()};
$('prods').onclick=()=>{$('prod').classList.add('on');prodList()};
$('pfechar').onclick=()=>$('prod').classList.remove('on');
$('padd').onclick=prodAdd;$('pbusca').oninput=prodList;
$('tagadd').onclick=()=>{tagAdd($('tagin').value);$('tagin').value=''};
$('tagin').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('tagadd').click()}};
document.addEventListener('focusin',e=>{const t=e.target;if(t.dataset&&t.dataset.k==='d')showSug(t)});
$('add').onclick=()=>{F.get(cur).itens.push({d:'',q:1,p:0});list();edit()};
$('mover').onclick=()=>{const f=F.get(cur);move(cur,f.status==='preparo'?'concluida':'preparo');close()};
$('del').onclick=async()=>{if(!confirm('Excluir esta fatura?'))return;const id=cur;F.delete(id);close();try{if(coll)await coll.doc(id).delete()}catch(e){}};
document.addEventListener('dragstart',e=>{const c=e.target.closest&&e.target.closest('.card');if(c)e.dataTransfer.setData('text/plain',c.dataset.id)});
document.addEventListener('dragover',e=>{const c=e.target.closest&&e.target.closest('.col');if(c){e.preventDefault();c.classList.add('over')}});
document.addEventListener('dragleave',e=>{const c=e.target.closest&&e.target.closest('.col');if(c)c.classList.remove('over')});
document.addEventListener('drop',e=>{const c=e.target.closest&&e.target.closest('.col');if(!c)return;e.preventDefault();const id=e.dataTransfer.getData('text/plain');move(id,c.dataset.k)});

/* ===== 8. CONEXÃO COM O FIREBASE ===== */
board();
(()=>{
try{
if(!window.firebase){$('st').textContent='Firebase não carregou (modo local)';return}
firebase.initializeApp(FIREBASE_CONFIG);
const db=firebase.firestore();
coll=db.collection('faturas');pcoll=db.collection('produtos');
$('st').textContent='Conectando...';
const lim=setTimeout(()=>{$('st').textContent='Modo local (sem conexão)'},10000);
coll.onSnapshot(snap=>{
clearTimeout(lim);
const ids=new Set();
snap.docs.forEach(d=>{
const x=d.data();ids.add(d.id);
if(d.id===cur&&x.by===me)return;
F.set(d.id,{cli:x.cli||'',cnpj:x.cnpj||'',data:x.data||'',ven:x.ven||'',obs:x.obs||'',itens:Array.isArray(x.itens)&&x.itens.length?x.itens:[{d:'',q:1,p:0}],status:x.status==='concluida'?'concluida':'preparo',created:x.created||0,moved:x.moved||0,tags:Array.isArray(x.tags)?x.tags:[],by:x.by});
});
[...F.keys()].forEach(k=>{if(!ids.has(k)&&k!==cur)F.delete(k)});
if(cur&&!F.has(cur))close();
board();if(cur){fill();sheet();edHead();tagsUI()}
$('st').textContent='Sincronizado';
},()=>{clearTimeout(lim);$('st').textContent='Erro de conexão (confira as regras do Firestore)'});
pcoll.onSnapshot(snap=>{
P=new Map();
snap.docs.forEach(d=>{const x=d.data();P.set(d.id,{nome:x.nome||'',preco:+x.preco||0,created:x.created||0})});

if(!$('plist').contains(document.activeElement))prodList();
},()=>{$('st').textContent='Erro nos produtos (atualize as regras do Firestore)'});
}catch(e){$('st').textContent='Erro na configuração do Firebase'}
})();
