/* ================= TRELIÇA PLANA BIAPOIADA =================
   Barras rotuladas e cargas aplicadas nos nós. Os esforços saem do equilíbrio de cada nó
   (treliça isostática) para cada ação, e as combinações somam as ações com os coeficientes.
   Cada grupo de barras recebe o perfil mais leve que atende, ou o que o usuário escolher.
   N > 0 é tração e N < 0 é compressão. Unidades: m, tf, cm². */

const GRUPOS_TRELICA = {bs:"Banzo superior", bi:"Banzo inferior", di:"Diagonais", mo:"Montantes"};
const TIPOS_TRELICA = {pratt:"Pratt", howe:"Howe", warren:"Warren com montantes", warrenk:"Warren em K sem montantes"};
const ACOES = {PP:"Peso próprio", G:"Permanente", Q:"Sobrecarga", V1:"Vento sucção", V2:"Vento pressão"};
const GAMA_A1 = 1.10;

/* ---------------- combinações e edição (estado da tela) ---------------- */
// coeficientes usuais da NBR 8800:2008 (Tabelas 1 e 2); todos podem ser trocados na tela
function combosPadrao(){
  return [
    {nome:"Permanente + sobrecarga", tipo:"ELU", PP:1.25, G:1.5, Q:1.5, V1:0, V2:0},
    {nome:"Sobrecarga + vento de pressão", tipo:"ELU", PP:1.25, G:1.5, Q:1.5, V1:0, V2:0.84},
    {nome:"Vento de pressão + sobrecarga", tipo:"ELU", PP:1.25, G:1.5, Q:1.2, V1:0, V2:1.4},
    {nome:"Vento de sucção", tipo:"ELU", PP:1, G:1, Q:0, V1:1.4, V2:0},
    {nome:"Serviço: cargas para baixo", tipo:"ELS", PP:1, G:1, Q:1, V1:0, V2:0.3},
    {nome:"Serviço: vento de sucção", tipo:"ELS", PP:0, G:0, Q:0, V1:1, V2:0},
  ];
}
let treCombos = combosPadrao();
function novaEdicao(){ return {x:null, h:null, diag:null, extras:[]}; }
let treEdit = novaEdicao();

// posição dos nós, alturas e diagonais: o modelo escolhido, ou o que o usuário editou
// nós que recebem as cargas concentradas: os mais próximos do meio, dos terços ou dos quartos do vão
let trePontos = [];
function pontosPadrao(n, N){
  return Array.from({length:n}, (_,i)=>{
    const k = i+1, esq = 2*k <= n+1;                               // o lado direito é espelhado
    const no = Math.round(N*(esq ? k : n+1-k)/(n+1));
    return esq ? no : N-no;
  });
}
function montarPontosTrelica(x, existe){
  const campos = [...els.trePontos.querySelectorAll("select")], n = Number(els.treCarga.value), N = x.length-1;
  const texto = i => `Nó ${i} (${isFinite(x[i]) ? fmt(x[i],2) : "—"} m)`;
  if(campos.length === n && (!n || campos[0].options.length === N+1))      // só atualiza, para não perder o foco
    campos.forEach((c,j)=>{ [...c.options].forEach((o,i)=>{ o.text = texto(i); o.disabled = !existe[i]; }); c.value = trePontos[j]; });
  else els.trePontos.innerHTML = trePontos.map((no,j)=>`<div class="field"><label for="trePonto${j}">${n > 1 ? `Posição da carga ${j+1}` : "Posição da carga"}</label><select id="trePonto${j}" data-ponto="${j}">${x.map((_,i)=>`<option value="${i}"${i===no ? " selected" : ""}${existe[i] ? "" : " disabled"}>${texto(i)}</option>`).join("")}</select></div>`).join("");
  els.trussFields.querySelectorAll("[data-uni]").forEach(u=>{ u.textContent = n ? "kN" : "kN/m"; });
  els.treCargaAjuda.textContent = n ? `Valores em kN${n > 1 ? ", de cada carga" : ""}. A carga entra sempre em um nó; troque o nó se precisar.`
    : "Valores por metro de treliça, em kN/m.";
  const cada = n > 1 ? " (cada uma)" : "";
  [["treG","Carga permanente","Carga pontual permanente"],["treQ","Sobrecarga (variável)","Carga pontual variável"]].forEach(([id,dist,pont])=>{
    document.querySelector(`label[for="${id}"]`).textContent = n ? pont+cada : dist;
  });
}

function formaTrelica(b, ed){
  const x = ed.x || Array.from({length:b.N+1}, (_,i)=> +(i*b.L/b.N).toFixed(6));
  const h = ed.h || Array.from({length:b.N+1}, (_,i)=> b.hApoio + (b.H-b.hApoio)*(1-Math.abs(2*i/b.N-1)));
  // sem montantes as diagonais se alternam; começam de modo a haver nó no meio do banzo carregado, ou na cumeeira
  if(b.tipo === "warrenk"){
    const topo = b.banzoCarga !== "inf" || Math.abs(b.H-b.hApoio) > 1e-9;
    return {x, h, diag:ed.diag || Array.from({length:b.N}, (_,i)=>{
      const k = i < b.N/2 ? b.N/2-1-i : i-b.N/2;                    // painéis contados a partir do meio
      return (i < b.N/2) === ((k%2 === 0) === topo) ? "sobe" : "desce";
    })};
  }
  const diag = ed.diag || Array.from({length:b.N}, (_,i)=>{
    const esq = i < b.N/2, k = esq ? i : b.N-1-i;                 // a metade direita é espelhada
    const desce = b.tipo === "pratt" || (b.tipo === "warren" && k%2 === 1);
    return desce === esq ? "desce" : "sobe";
  });
  return {x, h, diag};
}
/* Quais posições têm nó em cada banzo. Com montantes, todas; sem, só onde chega diagonal, e as pontas. */
function nosDosBanzos(e){
  const tem = (a, b)=> e.x.map((_,i)=> e.tipo !== "warrenk" || i === 0 || i === e.N || e.diag[i-1] === a || e.diag[i] === b);
  return {sup:tem("sobe","desce"), inf:tem("desce","sobe")};
}
function noMaisPerto(i, existe, N){
  for(let d=0; d<=N; d++){ const s = i < N/2 ? d : -d; if(existe[i+s]) return i+s; if(existe[i-s]) return i-s; }     // no empate, vai para o meio
  return i;
}
const media = v => v.reduce((s,x)=>s+x, 0)/v.length;
/* inclinação de cada diagonal com a horizontal, em graus, na treliça sem edição */
function angulosDiagonais(b, N){
  const f = formaTrelica({...b, N}, {}), passo = b.L/N;
  return f.diag.map((d,i)=> Math.min(f.h[i], f.h[i+1]) > 1e-9 ? f.h[d === "desce" ? i : i+1] : 0).filter(h=> h > 0).map(h=> Math.atan2(h, passo)*180/Math.PI);
}
function textoAngulos(angs){
  const a = Math.min(...angs), b = Math.max(...angs);
  return b-a < 0.05 ? `a ${fmt(a,1)}°` : `de ${fmt(a,1)}° a ${fmt(b,1)}°`;
}
function validarTrelica(e){
  if(!(e.L > 0) || !(e.H > 0)) return "Vão e altura no meio precisam ser maiores que zero.";
  if(!(e.lbSup > 0) || !(e.lbInf > 0)) return "Os travamentos laterais precisam ser maiores que zero.";
  if(e.x.some(v=>!isFinite(v)) || e.h.some(v=>!isFinite(v))) return "Há posição ou altura em branco na edição da treliça.";
  for(let i=1;i<=e.N;i++) if(e.x[i]-e.x[i-1] < 0.05) return `O nó ${i} precisa ficar pelo menos 0,05 m à direita do nó ${i-1}.`;
  for(let i=0;i<=e.N;i++){
    const ponta = i === 0 || i === e.N;
    if(e.h[i] < 0.1 && !(ponta && Math.abs(e.h[i]) < 1e-9)) return ponta ? `A altura no apoio (nó ${i}) pode ser 0 ou a partir de 0,10 m.` : `A altura no nó ${i} precisa ser de pelo menos 0,10 m.`;
  }
  const existe = nosDosBanzos(e)[e.banzoCarga], solto = e.extras.findIndex((x,i)=> i <= e.N && x && (x.G || x.Q) && !existe[i]);
  if(solto >= 0) return `Há carga extra no nó ${solto}, mas sem montantes o banzo carregado não tem nó ali. Passe a carga para o nó ${solto-1} ou ${solto+1}.`;
  if(!e.combos.some(c=>c.tipo === "ELU")) return "Inclua pelo menos uma combinação do tipo resistência (ELU).";
  return null;
}

/* ---------------- geometria e equilíbrio ---------------- */
function geometriaTrelica(e){
  const {N, x, h, diag} = e, nos = [], barras = [], inf = [], sup = [], existe = nosDosBanzos(e);      // null = sem nó ali
  for(let i=0;i<=N;i++){ if(!existe.inf[i]){ inf.push(null); continue; } inf.push(nos.length); nos.push({x:x[i], y:0}); }
  for(let i=0;i<=N;i++){
    if(!existe.sup[i]){ sup.push(null); continue; }
    if(h[i] < 1e-9) sup.push(inf[i]);                              // ponta da treliça triangular
    else { sup.push(nos.length); nos.push({x:x[i], y:h[i]}); }
  }
  const barra = (g, i, j)=>{
    const dx = nos[j].x-nos[i].x, dy = nos[j].y-nos[i].y;
    barras.push({g, i, j, L:Math.hypot(dx,dy), dx, dy});
  };
  [["bs",sup],["bi",inf]].forEach(([g,v])=>{ const r = v.filter(no=>no !== null); r.slice(1).forEach((no,i)=> barra(g, r[i], no)); });
  for(let i=0;i<N;i++){
    if(sup[i] === inf[i] || sup[i+1] === inf[i+1]) continue;
    if(diag[i] === "desce") barra("di", sup[i], inf[i+1]); else barra("di", inf[i], sup[i+1]);
  }
  for(let i=0;i<=N;i++) if(sup[i] !== null && inf[i] !== null && sup[i] !== inf[i]) barra("mo", inf[i], sup[i]);
  const cont = {};
  barras.forEach(b=>{ cont[b.g] = (cont[b.g]||0)+1; b.nome = {bs:"S",bi:"I",di:"D",mo:"M"}[b.g] + cont[b.g]; });
  return {N, L:x[N], nos, barras, inf, sup};
}

// infl[b][n] = esforço na barra b para uma carga unitária para baixo no nó n
function influenciaTrelica(g){
  const n = g.nos.length, m = g.barras.length, T = 2*n;
  if(m+3 !== T) throw new Error("treliça não isostática");
  const M = Array.from({length:T}, ()=> new Float64Array(T+n));
  g.barras.forEach((b,k)=>{
    const c = b.dx/b.L, s = b.dy/b.L;
    M[2*b.i][k] = c; M[2*b.i+1][k] = s; M[2*b.j][k] = -c; M[2*b.j+1][k] = -s;
  });
  M[2*g.inf[0]][m] = 1; M[2*g.inf[0]+1][m+1] = 1; M[2*g.inf[g.N]+1][m+2] = 1;
  for(let k=0;k<n;k++) M[2*k+1][T+k] = 1;
  for(let c=0;c<T;c++){
    let p = c;
    for(let l=c+1;l<T;l++) if(Math.abs(M[l][c]) > Math.abs(M[p][c])) p = l;
    if(Math.abs(M[p][c]) < 1e-10) throw new Error("treliça instável");
    [M[c], M[p]] = [M[p], M[c]];
    for(let l=0;l<T;l++){
      if(l === c || M[l][c] === 0) continue;
      const f = M[l][c]/M[c][c];
      for(let k=c;k<T+n;k++) M[l][k] -= f*M[c][k];
    }
  }
  return g.barras.map((_,k)=> Array.from({length:n}, (_,j)=> M[k][T+j]/M[k][k]));
}
/* Pontas soldadas: os nós dos dois banzos nas pontas não andam para nenhum lado. Os esforços passam a depender das áreas,
   então o cálculo é pelo método dos deslocamentos. cargas = lista de vetores (tf para baixo em cada nó). Devolve o esforço nas barras. */
function esforcosSoldada(g, area, cargas){
  const presos = new Set([g.inf[0], g.sup[0], g.inf[g.N], g.sup[g.N]]), gl = [];
  g.nos.forEach((_,no)=>{ if(!presos.has(no)) gl.push(2*no, 2*no+1); });
  const pos = new Map(gl.map((x,i)=>[x,i])), T = gl.length, C = cargas.length;
  const M = Array.from({length:T}, ()=> new Float64Array(T+C));
  const vetor = b => [[2*b.i, -b.dx/b.L], [2*b.i+1, -b.dy/b.L], [2*b.j, b.dx/b.L], [2*b.j+1, b.dy/b.L]];     // alongamento
  g.barras.forEach(b=>{
    const k = area(b)/b.L, v = vetor(b).filter(([x])=>pos.has(x));
    v.forEach(([x,a])=> v.forEach(([y,c])=>{ M[pos.get(x)][pos.get(y)] += k*a*c; }));
  });
  gl.forEach((x,i)=>{ if(x%2) cargas.forEach((c,j)=>{ M[i][T+j] = -c[(x-1)/2]; }); });
  for(let c=0;c<T;c++){                                              // matriz simétrica positiva: dispensa troca de linhas
    if(M[c][c] < 1e-12) throw new Error("treliça instável");
    for(let l=0;l<T;l++){
      if(l === c || M[l][c] === 0) continue;
      const f = M[l][c]/M[c][c];
      for(let k=c;k<T+C;k++) M[l][k] -= f*M[c][k];
    }
  }
  const u = (x, j)=> pos.has(x) ? M[pos.get(x)][T+j]/M[pos.get(x)][pos.get(x)] : 0;
  return cargas.map((_,j)=> g.barras.map(b=> area(b)/b.L*vetor(b).reduce((s,[x,a])=> s + a*u(x,j), 0)));
}
/* Forças nas pontas soldadas: H > 0 puxa a solda do banzo, H < 0 empurra; V = reação vertical total da ponta. */
function forcasNasPontas(g, N, P){
  const ponta = (i, dir)=>{
    const no = n => g.barras.reduce((f,b,k)=>{
      const s = b.i === n ? 1 : b.j === n ? -1 : 0;
      return [f[0] + dir*s*N[k]*b.dx/b.L, f[1] - s*N[k]*b.dy/b.L];
    }, [0, P[n]]);
    const a = no(g.sup[i]), b = g.sup[i] === g.inf[i] ? null : no(g.inf[i]);
    return {Hs:a[0], Hi:b ? b[0] : null, V:a[1] + (b ? b[1] : 0)};
  };
  return [ponta(0, 1), ponta(g.N, -1)];
}
const APOIOS_TRELICA = {livre:"apoiada, uma ponta livre para deslizar", soldada:"soldada nas duas pontas, em apoio rígido", ambas:"soldada nas duas pontas, conferida também como apoiada"};
const somaProd = (u, v)=> u.reduce((s,x,i)=> s + x*v[i], 0);

// tipo de perfil de cada grupo: o da treliça ou o escolhido para o grupo ("Ud" = U deitado, "Up" = U em pé)
const TIPOS_PERFIL = {ret:"Tubo quadrado ou retangular", tq:"Tubo quadrado", tr:"Tubo retangular", circ:"Tubo circular", w:"W / HP laminado",
  Ud:"Perfil U deitado (alma horizontal)", Up:"Perfil U em pé (alma vertical)", U:"Perfil U", L:"Cantoneira simples", "2L":"Cantoneira dupla, costas com costas", "2LU":"Cantoneira dupla, formando U", Ch:"Chapa (barra chata)"};
// a regra da cantoneira simples (E.1.4) é para barra ligada nas pontas: não vale para banzo contínuo
const TIPOS_BANZO = ["tq","tr","ret","circ","w","Ud","Up","2L","2LU","Ch"], TIPOS_INTERNA = ["tq","tr","ret","circ","w","U","L","2L","2LU","Ch"];
let treFamilias = {bs:"", bi:"", di:"", mo:""};                    // "" = o tipo de perfil do painel
function familiaGrupo(ent, k){ const c = (ent.familias || {})[k]; return !c ? ent.familia : c[0] === "U" ? "U" : c; }
function listaGrupo(ent, k){ return [...FAMILIAS[familiaGrupo(ent, k)].lista()].sort((x,y)=> x.massa-y.massa); }
function giroU(ent, k){ return (ent.familias || {})[k] === "Ud" ? (k === "bs" ? "baixo" : "cima") : ""; }
function secaoSvgGrupo(r, k){ return buildProfileSvg(r.sec[k], giroU(r.ent, k) || (r.sec[k].emU && k === "bs" ? "vira" : "")); }
function nomePosicao(ent, k){ return {Ud:"U deitado", Up:"U em pé"}[(ent.familias || {})[k]] || ""; }

/* ---------------- cálculo ---------------- */
function calcularTrelica(ent){
  GRUPOS_TRELICA.mo = ent.tipo === "warrenk" ? "Montantes das pontas" : "Montantes";
  const g = geometriaTrelica(ent), infl = influenciaTrelica(g), nNos = g.nos.length, N = g.N;
  const banzo = ent.banzoCarga === "inf" ? g.inf : g.sup;
  const grupos = Object.keys(GRUPOS_TRELICA).filter(k=> g.barras.some(b=>b.g===k));
  const listas = {}; grupos.forEach(k=>{ listas[k] = listaGrupo(ent, k); });
  const interna = k => k === "di" || k === "mo";

  // carga de cada ação nos nós: largura de influência × carga linear, ou carga em kN nos pontos escolhidos, + cargas extras
  const nodais = {};
  Object.keys(ent.cargas).forEach(a=>{
    const v = nodais[a] = new Array(nNos).fill(0);
    const pos = banzo.map((_,i)=>i).filter(i=>banzo[i] !== null);      // posições com nó
    pos.forEach((i,q)=>{
      const no = banzo[i], faixa = ((q > 0 ? ent.x[i]-ent.x[pos[q-1]] : 0) + (q < pos.length-1 ? ent.x[pos[q+1]]-ent.x[i] : 0))/2;
      const vezes = ent.pontos ? ent.pontos.filter(p=>p===i).length : faixa;
      v[no] += ent.cargas[a]*vezes + ((ent.extras[i] && ent.extras[i][a]) || 0);
    });
  });

  // comprimentos de flambagem: no plano, a própria barra; fora do plano, o travamento do banzo
  g.barras.forEach(b=>{
    b.Lx = b.L;
    b.Ly = b.g === "bs" ? ent.lbSup*b.L/b.dx : b.g === "bi" ? ent.lbInf : b.L;
  });

  const fAcao = {};
  Object.keys(nodais).forEach(a=>{ fAcao[a] = infl.map(l=> somaProd(l, nodais[a])); });
  const modos = ent.apoio === "ambas" ? ["soldada","livre"] : [ent.apoio || "livre"];
  const esforcos = sec=>{
    const pp = new Array(nNos).fill(0);
    g.barras.forEach(b=>{ const w = sec[b.g] ? sec[b.g].massa*b.L/2000 : 0; pp[b.i] += w; pp[b.j] += w; });
    const nd = {...nodais, PP:pp}, acoes = Object.keys(ACOES), f = {livre:{...fAcao, PP:infl.map(l=> somaProd(l, pp))}};
    if(modos[0] === "soldada"){
      const Ns = esforcosSoldada(g, b=> sec[b.g] ? sec[b.g].A : 1, acoes.map(a=>nd[a]));
      f.soldada = Object.fromEntries(acoes.map((a,j)=>[a, Ns[j]]));
    }
    const casos = modos.flatMap((modo,im)=> ent.combos.map((c0,j)=>{
      const i = im*ent.combos.length + j, c = modos.length > 1 ? {...c0, nome:`${c0.nome} (${modo === "livre" ? "apoiada" : "soldada"})`} : c0;
      const somar = v => v[0].map((_,k)=> Object.keys(ACOES).reduce((s,a,j)=> s + c[a]*v[j][k], 0));
      const P = somar(Object.keys(ACOES).map(a=>nd[a]));
      const RB = P.reduce((s,p,k)=> s + p*g.nos[k].x, 0)/g.L, RA = P.reduce((s,p)=>s+p, 0) - RB;
      const Nb = somar(acoes.map(a=>f[modo][a]));
      if(modo === "livre") return {i, c, N:Nb, P, RA, RB};
      const pontas = forcasNasPontas(g, Nb, P);
      return {i, c, N:Nb, P, RA:pontas[0].V, RB:pontas[1].V, pontas};
    }));
    return {peso:pp.reduce((s,x)=>s+x, 0), pp, casos, elu:casos.filter(x=>x.c.tipo === "ELU"), els:casos.filter(x=>x.c.tipo === "ELS")};
  };

  const cacheNc = new Map();
  // comprimentos na ordem dos eixos x e y do perfil: no U deitado o eixo y é que trabalha no plano da treliça
  const eixos = b => giroU(ent, b.g) ? [b.Ly*100, b.Lx*100] : [b.Lx*100, b.Ly*100];
  const ncDe = (p, b)=>{
    const [kx, ky] = eixos(b), ch = p.bitola+"|"+kx.toFixed(3)+"|"+ky.toFixed(3);
    if(!cacheNc.has(ch)){
      const nc = ncRdDetalhado(p, kx, ky);
      cacheNc.set(ch, {...nc, NcRd:nc.Nn/(p.gamaC || GAMA_A1)});                // esforços já vêm majorados
    }
    return cacheNc.get(ch);
  };
  const verificarGrupo = (k, p, es)=>{
    const NtRd = p.aberto && interna(k) ? ntAberto(p) : p.A*fyDe(p)/GAMA_A1;
    let comp = null, trac = null, esbC = null, esbT = null;
    g.barras.forEach((b,i)=>{
      if(b.g !== k) return;
      let c = 0, t = 0, cc = null, ct = null;
      es.elu.forEach(x=>{ if(-x.N[i] > c+1e-9){ c = -x.N[i]; cc = x; } if(x.N[i] > t+1e-9){ t = x.N[i]; ct = x; } });
      const [kx, ky] = eixos(b);
      let lam = p.aberto === "L" ? Math.max(kx, ky)/p.rz : Math.max(kx/p.rx, ky/p.ry);
      if(c > 1e-6){
        const nc = ncDe(p, b), u = c/nc.NcRd;
        if(p.aberto === "L") lam = nc.esbeltezMax;
        if(!comp || u > comp.u+1e-9) comp = {b, N:c, nc, u, caso:cc};
        if(!esbC || lam > esbC.lam+1e-9) esbC = {b, lam};
      } else if(!esbT || lam > esbT.lam+1e-9) esbT = {b, lam};
      if(t > 1e-6 && (!trac || t > trac.N+1e-9)) trac = {b, N:t, u:t/NtRd, caso:ct};
    });
    const okN = (!comp || comp.u <= 1) && (!trac || trac.u <= 1);
    const okEsb = (!esbC || esbC.lam <= 200) && (!esbT || esbT.lam <= 300);
    return {k, perfil:p, NtRd, comp, trac, esbC, esbT, okN, okEsb, ok: okN && okEsb};
  };
  // maior flecha entre os nós do banzo inferior
  const flechaCaso = (sec, caso)=>{
    let pior = {cm:0, no:0};
    g.inf.forEach((inf,i)=>{
      const no = inf === null ? g.sup[i] : inf;
      const d = g.barras.reduce((s,b,j)=> s + caso.N[j]*infl[j][no]*b.L*100/(E*sec[b.g].A), 0);
      if(Math.abs(d) > Math.abs(pior.cm)+1e-9) pior = {cm:d, no:i};
    });
    return {...pior, caso};
  };
  const piorFlecha = (sec, es)=> es.els.map(c=>flechaCaso(sec, c)).reduce((a,b)=> !a || Math.abs(b.cm) > Math.abs(a.cm) ? b : a, null);

  const fixos = {};
  grupos.forEach(k=>{ const f = listas[k].find(p=>p.bitola === ent.fixos[k]); if(f) fixos[k] = f; });
  const areaMin = {bs:0, bi:0}, largMin = {bs:0, bi:0}, areaMax = k => Math.max(...listas[k].map(p=>p.A));
  // largura da barra interna e espaço no banzo. U e cantoneira entram por chapa de nó e não disputam largura;
  // no U deitado e nas cantoneiras em U a barra entra entre as abas; no U em pé ela encosta na face da alma
  const largInt = p => p.aberto ? 0 : p.bf;
  const vaga = (k, p)=> !p.aberto ? p.bf : giroU(ent, k) ? p.d-2*p.tf : p.emU ? p.bf-2*p.t : Infinity;
  const largMax = sec => Math.min(vaga("bs", sec.bs), vaga("bi", sec.bi));
  const limCm = ent.limite ? g.L*100/ent.limite : null;
  let sec = {...fixos}, falta = null, es, semFlecha = false;
  for(let it=0; it<80; it++){
    es = esforcos(sec);
    const novo = {...fixos};
    falta = null;
    // depois de 30 voltas só engrossa: evita alternar entre dois perfis por causa do peso próprio
    for(const k of grupos){                // banzos primeiro: as barras internas não podem ser mais largas que eles
      if(novo[k]) continue;
      novo[k] = listas[k].find(p=> p.A >= (areaMin[k]||0) && (it < 30 || !sec[k] || p.massa >= sec[k].massa) && vaga(k, p) >= (largMin[k]||0) && (!interna(k) || largInt(p) <= largMax(novo)) && verificarGrupo(k, p, es).ok);
      if(!novo[k]){ falta = k; break; }
    }
    if(falta){
      // a barra interna que serve é mais larga que o banzo: alarga os banzos automáticos
      const q = interna(falta) && listas[falta].find(p=> verificarGrupo(falta, p, es).ok);
      const estreitos = q ? ["bs","bi"].filter(k=> !fixos[k] && largMin[k] < largInt(q) && vaga(k, novo[k]) < largInt(q)) : [];
      if(!estreitos.length) break;
      estreitos.forEach(k=>{ largMin[k] = largInt(q); });
      continue;
    }
    const igual = grupos.every(k=> sec[k] === novo[k]);
    sec = novo;
    if(!igual) continue;
    if(!limCm || !es.els.length || semFlecha) break;
    const d = Math.abs(piorFlecha(sec, es).cm);
    if(d <= limCm) break;
    // flecha grande: engrossa os banzos que não foram fixados pelo usuário
    const livres = ["bs","bi"].filter(k=> !fixos[k] && sec[k].A < areaMax(k)*0.999);
    if(!livres.length){
      if(!fixos.bs && !fixos.bi) break;
      areaMin.bs = areaMin.bi = 0; semFlecha = true;               // o banzo escolhido não deixa: não adianta exagerar o outro
      continue;
    }
    livres.forEach(k=>{ areaMin[k] = Math.min(sec[k].A*Math.max(1.001, Math.min(1.15, d/limCm)), areaMax(k)); });
  }
  const angs = g.barras.filter(b=>b.g==="di").map(b=> Math.atan2(Math.abs(b.dy), Math.abs(b.dx))*180/Math.PI);
  if(falta) return {falha:falta, ent, g, es, angs};

  es = esforcos(sec);
  const ver = {}; grupos.forEach(k=> ver[k] = verificarGrupo(k, sec[k], es));
  const fl = piorFlecha(sec, es);
  const okFlecha = !limCm || !fl || Math.abs(fl.cm) <= limCm;
  const okLargura = ["di","mo"].every(k=> !sec[k] || largInt(sec[k]) <= largMax(sec));
  const opcoes = {};
  grupos.forEach(k=>{ opcoes[k] = listas[k].map(p=>({p, ok:(!interna(k) || largInt(p) <= largMax(sec)) && verificarGrupo(k, p, es).ok})); });
  const reacoes = es.elu.flatMap(c=>[{R:c.RA, lado:"esquerdo", c}, {R:c.RB, lado:"direito", c}]);
  const massaTotal = es.peso*1000;
  const simetrica = es.casos.every(c=> Math.abs(c.RA-c.RB) < 1e-9*(1+Math.abs(c.RA))) &&
    ent.x.every((x,i)=> Math.abs(x + ent.x[N-i] - g.L) < 1e-6 && Math.abs(ent.h[i]-ent.h[N-i]) < 1e-6) &&
    ent.diag.every((d,i)=> d !== ent.diag[N-1-i]) &&
    banzo.every((no,i)=> no === null || Object.keys(nodais).every(a=> Math.abs(nodais[a][no]-nodais[a][banzo[N-i]]) < 1e-9));
  // maiores forças horizontais nas soldas das pontas, de cálculo
  let solda = null;
  es.elu.filter(c=>c.pontas).forEach(c=> c.pontas.forEach((p,j)=> [["Hs","banzo superior"],["Hi","banzo inferior"]].forEach(([h,nome])=>{
    if(p[h] === null) return;
    solda = solda || {puxa:{H:0}, empurra:{H:0}};
    const x = {H:p[h], nome, c, lado:j ? "direito" : "esquerdo"};
    if(x.H > solda.puxa.H+1e-9) solda.puxa = x;
    if(x.H < solda.empurra.H-1e-9) solda.empurra = x;
  })));
  return {trelica:true, solda, ent, g, infl, es, sec, ver, grupos, opcoes, fixos, fl, flechaCm: fl ? Math.abs(fl.cm) : 0, flechaLimCm:limCm, okFlecha, okLargura,
    Rmax:reacoes.reduce((a,b)=> b.R > a.R+1e-9 ? b : a), Rmin:reacoes.reduce((a,b)=> b.R < a.R-1e-9 ? b : a), simetrica, angs, massaTotal, vaoM:g.L,
    perfil:{bitola:`Treliça ${ent.editada ? "editada" : TIPOS_TRELICA[ent.tipo]} ${fmt(g.L,1)} m`, massa:massaTotal/g.L},
    ok: okFlecha && okLargura && grupos.every(k=>ver[k].ok)};
}

/* ---------------- desenho ---------------- */
function buildTrelicaSvg(r, iCaso){
  const {g, ent, es} = r, X0 = 50, larg = 540, sx = larg/g.L;
  const caso = es.casos[iCaso] || es.casos[0], Ns = r.falha ? null : caso.N;
  const hMax = Math.max(...ent.h), porBaixo = ent.banzoCarga === "inf", toda = !r.simetrica;
  const altura = Math.min(200, Math.max(115, hMax*sx)), sy = altura/hMax, foraEscala = Math.abs(sy/sx-1) > 0.02;
  const painelMin = Math.min(...ent.x.slice(1).map((x,i)=>x-ent.x[i]));
  const comRotulo = painelMin*sx >= 48;
  const base = 112+altura, px = no=> X0 + g.nos[no].x*sx, py = no=> base - g.nos[no].y*sy;
  let s = `<text class="dg-label muted" x="${X0-30}" y="16" font-size="12.5">${xmlEscape(`${iCaso+1}. ${caso.c.nome}`)}</text>`;
  s += `<text class="dg-label muted" x="${X0+larg+30}" y="16" text-anchor="end" font-size="12.5">${caso.c.tipo === "ELU" ? "valores de cálculo" : "valores de serviço"}</text>`;
  const cotas = cotasDaTrelica(r, {X0, X1:X0+larg, base, sy, yR:base+(porBaixo ? 64 : 42)});
  s += cotas.svg;
  g.barras.forEach((b,i)=>{
    const n = Ns ? Ns[i] : 0, zero = Math.abs(n) < 1e-4;
    const cl = zero ? "dg-dim" : n > 0 ? "dg-moment-line" : "dg-shear-line";
    s += `<line class="${cl}" x1="${px(b.i)}" y1="${py(b.i)}" x2="${px(b.j)}" y2="${py(b.j)}" stroke-width="${b.g==="bs"||b.g==="bi" ? 3.4 : 2.2}"${zero ? ' stroke-dasharray="4,3"' : ""}/>`;
  });
  // cargas nos nós sem o peso próprio das barras
  const raio = Math.min(9, painelMin*sx/2-0.5);
  (porBaixo ? g.inf : g.sup).forEach((no,i)=>{
    if(no === null) return;
    const P = caso.P[no] - caso.c.PP*es.pp[no];
    if(Math.abs(P) < 1e-6) return;
    const x = px(no), y1 = porBaixo ? py(no)+11 : py(no)-32, y2 = porBaixo ? py(no)+32 : py(no)-(g.inf[i] === null ? raio+2 : 6);
    const yp = P > 0 ? y2 : y1, d = P > 0 ? -7 : 7;
    s += `<line class="dg-load" x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke-width="1.8"/><path class="dg-load" d="M${x-3.5},${yp+d} L${x},${yp} L${x+3.5},${yp+d} Z"/>`;
    if(comRotulo || ent.pontos) s += `<text class="dg-label dg-halo accent" x="${x}" y="${porBaixo ? y2+13 : y1-4}" text-anchor="middle" font-size="11.5">${fmt(Math.abs(P)*KN_PER_TF,1)}</text>`;
  });
  g.nos.forEach((_,no)=>{ s += `<circle class="dg-support" cx="${px(no)}" cy="${py(no)}" r="3" stroke-width="1.2"/>`; });
  // treliça e cargas simétricas: basta rotular a metade esquerda
  if(Ns && comRotulo) g.barras.forEach((b,i)=>{
    if(!toda && (g.nos[b.i].x+g.nos[b.j].x)/2 > g.L/2 + 1e-6) return;
    const kn = Ns[i]*KN_PER_TF, txt = fmtSinal(kn, Math.abs(kn) >= 100 ? 0 : 1);
    const x = (px(b.i)+px(b.j))/2;
    let y = (py(b.i)+py(b.j))/2 + 4;
    if(b.g === "bs") y -= 11; else if(b.g === "bi") y += 16; else if(b.g === "mo") y = b.L*sy < 60 ? y-b.L*sy*0.1 : base-20;
    s += `<text class="dg-label dg-halo ${kn > 0.05 ? "accent" : kn < -0.05 ? "oxide" : "muted"}" x="${x}" y="${y}" text-anchor="middle" font-size="11.5">${txt}</text>`;
  });
  // número do nó, o mesmo da tabela de edição
  g.inf.forEach((inf,i)=>{ const no = inf === null ? g.sup[i] : inf; s += `<circle class="dg-support" cx="${px(no)}" cy="${py(no)}" r="${raio}" stroke-width="1.2"/><text class="dg-label ink" x="${px(no)}" y="${py(no)+4}" text-anchor="middle" font-size="11.5">${i}</text>`; });
  const yr = base + (porBaixo ? 64 : 42);
  [[0, caso.RA], [g.N, caso.RB]].forEach(([i, R])=>{
    const x = px(g.inf[i]);
    if(caso.pontas){                                                 // parede: a ponta inteira está soldada
      const dir = i ? 1 : -1, xw = x+dir*10, y1 = py(g.sup[i])-9, y2 = base+14;
      s += `<line class="dg-beam" x1="${xw}" y1="${y1}" x2="${xw}" y2="${y2}" stroke-width="2.2"/>`;
      for(let y=y1+6; y<=y2; y+=7) s += `<line class="dg-hatch" x1="${xw}" y1="${y-5}" x2="${xw+dir*6}" y2="${y}" stroke-width="1"/>`;
    } else s += `<path class="dg-support" d="M${x-10},${base+24} L${x+10},${base+24} L${x},${base+9} Z" stroke-width="1.4"/>`;
    if(Ns) s += `<text class="dg-label good" x="${x}" y="${yr}" text-anchor="middle" font-size="12">R = ${fmtNeg(R*KN_PER_TF,1)}</text>`;
  });
  const yl = yr+82;
  s += `<text class="dg-label accent" x="${X0-30}" y="${yl}" font-size="12">+ tração</text><text class="dg-label oxide" x="${X0+60}" y="${yl}" font-size="12">− compressão</text>`;
  s += `<text class="dg-label muted" x="${X0+larg+30}" y="${yl}" text-anchor="end" font-size="12">valores em kN${foraEscala ? " · altura fora de escala" : ""}</text>`;
  // de onde sai a carga desenhada: coeficiente da combinação × valor digitado
  const [rot, soma] = contaDaCarga(ent, caso.c);
  s += `<text class="dg-label muted" x="${X0-30}" y="${yl+26}" font-size="12">${rot}</text><text class="dg-label accent" x="${X0-30}" y="${yl+44}" font-size="12">${soma}</text>`;
  let hSolda = "";
  if(Ns && caso.pontas){
    const n = v=> v === null ? "" : fmtSinal(v*KN_PER_TF,1), par = p=> p.Hi === null ? n(p.Hs) : `superior ${n(p.Hs)}, inferior ${n(p.Hi)}`;
    hSolda = r.simetrica ? `Força horizontal em cada ponta: ${par(caso.pontas[0])}` : `Horizontal: esq. ${par(caso.pontas[0])} · dir. ${par(caso.pontas[1])}`;
    s += `<text class="dg-label ink" x="${X0-30}" y="${yl+66}" font-size="12">${hSolda}</text><text class="dg-label muted" x="${X0-30}" y="${yl+84}" font-size="12">na solda: + puxa, − empurra</text>`;
    hSolda += ". ";
  }
  const desc = `Treliça ${caso.pontas ? "soldada nas duas pontas" : "apoiada"}, com ${cotas.texto}, na combinação ${xmlEscape(caso.c.nome)}, com o esforço em cada barra. ${rot} ${soma}. ${hSolda}Os valores estão na tabela de esforços do memorial.`;
  return `<svg viewBox="0 0 ${cotas.largura} ${yl+(hSolda ? 96 : 56)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${desc}">${s}</svg>`;
}

/* Cotas com as medidas digitadas: vão e painéis embaixo, altura no apoio à esquerda, altura no meio à direita;
   travamento lateral do banzo superior em cima e do inferior embaixo, contado a partir do apoio esquerdo. */
function cotasDaTrelica(r, {X0, X1, base, sy, yR}){
  const {g, ent} = r, N = g.N, m = v=> `${fmt(v, Math.abs(v*100-Math.round(v*100)) > 1e-6 ? 3 : 2)} m`;
  const iMax = ent.h.indexOf(Math.max(...ent.h)), iMeio = ent.x.findIndex(x=>Math.abs(x-g.L/2) < 1e-6);
  const noMeio = iMeio >= 0 && (!ent.editada || ent.h[iMeio] >= ent.h[iMax]-1e-9), iC = noMeio ? iMeio : iMax;
  const paralela = ent.h.every(h=>Math.abs(h-ent.h[0]) < 1e-9), apoiosDif = Math.abs(ent.h[0]-ent.h[N]) > 1e-9;
  let svg = "";
  const traco = (x1,y1,x2,y2,tr)=>{ svg += `<line class="dg-dim" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="1"${tr ? ' stroke-dasharray="2,4"' : ""}/>`; };
  const vertical = (i, x, nome, dir)=>{
    const topo = base - ent.h[i]*sy, xIni = X0 + ent.x[i]/g.L*(X1-X0), alt = base-topo, xt = dir > 0 ? x+14 : x-6;
    if(alt > 0.5){
      traco(paralela && dir > 0 ? X1+6 : xIni+dir*6, topo, x+dir*4, topo, true);
      traco(x, topo, x, base); traco(x-4, topo+4, x+4, topo-4); traco(x-4, base+4, x+4, base-4);
    }
    traco(dir > 0 ? X1+12 : X0-12, base, x+dir*4, base, true);
    // altura pequena: o texto começa na base e passa do fim da cota
    const cabe = alt >= 100, yt = cabe ? (topo+base)/2 : base;
    svg += `<text class="dg-label ink" transform="rotate(-90 ${xt} ${yt})" x="${xt}" y="${yt}" text-anchor="${cabe ? "middle" : "start"}" font-size="12">${nome} ${m(ent.h[i])}</text>`;
  };
  vertical(0, X0-26, "apoio", -1);
  if(apoiosDif) vertical(N, X1+24, "apoio", 1);
  vertical(iC, X1+(apoiosDif ? 50 : 24), noMeio ? "meio" : "máx.", 1);
  const passo = ent.x[1]-ent.x[0], iguais = ent.x.every((x,i)=>Math.abs(x-i*passo) < 1e-6);
  const vao = `vão ${m(g.L)}`, pain = `${N} painéis${iguais ? ` de ${m(passo)}` : ""}${r.angs && r.angs.length ? ` · diagonais ${textoAngulos(r.angs)}` : ""}`;
  const horizontal = (y, marcas, txt)=>{
    traco(X0, y, X1, y);
    marcas.forEach(x=>{ traco(x, y-4, x, y+6); traco(x-4, y+4, x+4, y-4); });
    svg += `<text class="dg-label ink" x="${(X0+X1)/2}" y="${y-8}" text-anchor="middle" font-size="12">${txt}</text>`;
  };
  const trava = (y, nome, lb)=>{
    const d = lb*(X1-X0)/g.L, marcas = [X0, X1], passaVao = lb > g.L+1e-6;
    if(d >= 9) for(let x=X0+d; x<X1-1; x+=d) marcas.push(x);          // muito juntos: só as pontas
    const txt = `banzo ${nome} travado a cada ${m(lb)}${passaVao ? " (maior que o vão)" : ""}`;
    horizontal(y, marcas, txt);
    return txt;
  };
  const ts = trava(48, "superior", ent.lbSup), ti = trava(yR+24, "inferior", ent.lbInf);
  horizontal(yR+54, [X0, X1], `${vao} · ${pain}`);
  const alturas = `altura ${apoiosDif ? `nos apoios ${m(ent.h[0])} e ${m(ent.h[N])}` : `no apoio ${m(ent.h[0])}`} e ${noMeio ? "no meio" : "máxima"} ${m(ent.h[iC])}`;
  return {svg, largura: apoiosDif ? 666 : 640, texto:`${vao}, ${pain}, ${alturas}, ${ts}, ${ti}`};
}

function contaDaCarga(ent, c){
  const nomes = {G:"permanente", Q:"variável", V1:"sucção", V2:"pressão"}, n = v=> v < 0 ? `(${fmtNeg(v,2)})` : fmt(v,2);
  const termos = Object.keys(nomes).filter(a=> c[a] && ent.cargas[a]);
  const total = termos.reduce((s,a)=> s + c[a]*ent.cargas[a]*KN_PER_TF, 0), uni = ent.pontos ? "kN" : "kN/m";
  const extra = ent.extras.some(x=> x && (x.G || x.Q)) ? " + cargas extras" : "";
  return [`${!ent.pontos ? "Carga distribuída" : ent.pontos.length > 1 ? "Cada carga pontual" : "Carga pontual"} nesta combinação (coeficiente × valor digitado)${extra}:`,
    (termos.map(a=>`${fmt(c[a],2)}×${n(ent.cargas[a]*KN_PER_TF)} ${nomes[a]}`).join(" + ") || "sem carga") + ` = ${fmtNeg(total,2)} ${uni}`];
}

function montarVerCombos(r){
  const atual = Math.min(Number(els.treVer.value) || 0, r.es.casos.length-1);
  els.treVer.innerHTML = r.es.casos.map(({c,i})=>`<option value="${i}"${i===atual ? " selected" : ""}>${i+1}. ${xmlEscape(c.nome)}</option>`).join("");
}

/* ---------------- editor na tela ---------------- */
function numCampo(v){ return String(+(+v).toFixed(3)); }
function montarEditorTrelica(){
  const abertos = [...els.treEditor.querySelectorAll("details")].map(d=>d.open);
  const e = lerTrelica(), n1 = (attrs, v, rot)=>`<input type="number" step="any" ${attrs} value="${numCampo(v)}" aria-label="${rot}">`;
  const nos = Array.from({length:e.N+1}, (_,i)=>{
    const ex = treEdit.extras[i] || {G:0, Q:0};
    return `<tr><th scope="row">${i}</th>
      <td>${i===0 || i===e.N ? fmt(e.x[i],2) : n1(`data-ed="x" data-i="${i}"`, e.x[i], `Posição do nó ${i} em metros`)}</td>
      <td>${n1(`data-ed="h" data-i="${i}" min="0"`, e.h[i], `Altura no nó ${i} em metros`)}</td>
      <td>${n1(`data-ed="G" data-i="${i}"`, ex.G, `Carga permanente extra no nó ${i} em kN`)}</td>
      <td>${n1(`data-ed="Q" data-i="${i}"`, ex.Q, `Sobrecarga extra no nó ${i} em kN`)}</td>
      <td>${i===e.N ? "—" : `<select data-ed="diag" data-i="${i}" aria-label="Diagonal entre os nós ${i} e ${i+1}"><option value="desce"${e.diag[i]==="desce" ? " selected" : ""}>╲ desce</option><option value="sobe"${e.diag[i]==="sobe" ? " selected" : ""}>╱ sobe</option></select>`}</td></tr>`;
  }).join("");
  const combos = treCombos.map((c,i)=>`<tr><th scope="row">${i+1}</th>
      <td><input type="text" data-co="nome" data-i="${i}" maxlength="50" value="${xmlEscape(c.nome)}" aria-label="Nome da combinação ${i+1}"></td>
      <td><select data-co="tipo" data-i="${i}" aria-label="Tipo da combinação ${i+1}"><option value="ELU"${c.tipo==="ELU" ? " selected" : ""}>Resistência</option><option value="ELS"${c.tipo==="ELS" ? " selected" : ""}>Flecha</option></select></td>
      ${Object.keys(ACOES).map(a=>`<td>${n1(`data-co="${a}" data-i="${i}"`, c[a], `${ACOES[a]} na combinação ${i+1}`)}</td>`).join("")}
      <td><button class="ed-btn" type="button" data-remover="${i}" aria-label="Remover a combinação ${i+1}">Remover</button></td></tr>`).join("");
  els.treEditor.innerHTML = `
    <details${abertos[0] ? " open" : ""}><summary>Editar a treliça: nós, alturas, diagonais e cargas</summary>
      <p class="help">Os números dos nós são os do desenho. Altura 0 na ponta junta os dois banzos. As cargas extras somam às cargas do painel, no banzo que recebe a carga; valor negativo age para cima. A diagonal é a do painel à direita do nó.</p>
      <div class="ed-wrap" tabindex="0" role="region" aria-label="Editar os nós da treliça"><table class="ed-tab"><thead><tr><th scope="col">Nó</th><th scope="col">Posição (m)</th><th scope="col">Altura (m)</th><th scope="col">Permanente extra (kN)</th><th scope="col">Sobrecarga extra (kN)</th><th scope="col">Diagonal</th></tr></thead><tbody>${nos}</tbody></table></div>
      <button class="ed-btn" type="button" data-acao="forma">Voltar ao modelo padrão</button>
    </details>
    <details${abertos[1] ? " open" : ""}><summary>Editar as combinações de carga</summary>
      <p class="help">Cada coluna é o coeficiente que multiplica a carga. "Resistência" verifica as barras; "Flecha" verifica o deslocamento. Os valores iniciais são os usuais da NBR 8800:2008; confira com o tipo de carga e de uso do seu projeto.</p>
      <div class="ed-wrap" tabindex="0" role="region" aria-label="Editar as combinações de carga"><table class="ed-tab"><thead><tr><th scope="col">Nº</th><th scope="col">Nome</th><th scope="col">Verifica</th>${Object.values(ACOES).map(a=>`<th scope="col">${a}</th>`).join("")}<th scope="col">Ação</th></tr></thead><tbody>${combos}</tbody></table></div>
      <button class="ed-btn" type="button" data-acao="nova">Adicionar combinação</button><button class="ed-btn" type="button" data-acao="combos">Voltar às combinações padrão</button>
    </details>`;
}
function ligarEditorTrelica(){
  const ler = ev=>{
    const t = ev.target, i = Number(t.dataset.i), num = parseFloat(t.value);
    if(t.dataset.ed){
      const k = t.dataset.ed;
      if(k === "G" || k === "Q"){
        for(let j=0;j<=Number(els.treN.value);j++) treEdit.extras[j] = treEdit.extras[j] || {G:0, Q:0};
        treEdit.extras[i][k] = num || 0;
      } else {
        treEdit[k] = [...lerTrelica()[k]];
        // sem montantes as diagonais precisam se alternar: trocar uma troca todas
        if(k === "diag" && els.treTipo.value === "warrenk") treEdit.diag = treEdit.diag.map((_,j)=> (j-i)%2 === 0 ? t.value : t.value === "sobe" ? "desce" : "sobe");
        treEdit[k][i] = k === "diag" ? t.value : num;                 // em branco vira NaN e é apontado ao usuário
      }
    } else if(t.dataset.co){
      const k = t.dataset.co;
      treCombos[i][k] = k === "nome" || k === "tipo" ? t.value : num || 0;
    } else return;
    recalc();
    if(t.dataset.ed === "diag" && els.treTipo.value === "warrenk"){
      montarEditorTrelica();
      els.treEditor.querySelector(`[data-ed="diag"][data-i="${i}"]`).focus({preventScroll:true});
    }
  };
  els.treEditor.addEventListener("input", ler);
  els.treEditor.addEventListener("click", ev=>{
    const b = ev.target.closest("button");
    if(!b) return;
    const foco = b.dataset.acao;
    if(b.dataset.remover !== undefined) treCombos.splice(Number(b.dataset.remover), 1);
    else if(foco === "forma") treEdit = novaEdicao();
    else if(foco === "combos") treCombos = combosPadrao();
    else if(foco === "nova") treCombos.push({nome:`Combinação ${treCombos.length+1}`, tipo:"ELU", PP:1.25, G:1.5, Q:1.5, V1:0, V2:0});
    montarEditorTrelica();
    recalc();
    const volta = els.treEditor.querySelector(foco ? `[data-acao="${foco}"]` : '[data-acao="nova"]');
    if(volta) volta.focus({preventScroll:true});
  });
}

/* ---------------- memorial ---------------- */
function unidadeCarga(ent){ return !ent.pontos ? "kN/m" : ent.pontos.length > 1 ? "kN em cada ponto" : "kN"; }
function descreveCarga(ent){
  return !ent.pontos ? "distribuída" : `${ent.pontos.length > 1 ? ent.pontos.length+" cargas concentradas" : "1 carga concentrada"}: ` +
    ent.pontos.map(i=>`nó ${i} (${fmt(ent.x[i],2)} m)`).join(", ");
}
function textoSolda(r, f){
  return [["puxa","puxa até"],["empurra","empurra até"]].filter(([k])=> Math.abs(r.solda[k].H) > 1e-6).map(([k,t])=> `${t} ${f(Math.abs(r.solda[k].H), r.solda[k])}`);
}
/* O que é preciso saber para montar a treliça calculada: vai no começo do PDF, do Word e do memorial. */
function detalheTrelica(r){
  const {ent, g} = r, N = g.N, mm = v=> `${fmt(v*1000,0)} mm`, mesmos = v => Math.max(...v)-Math.min(...v) < 5e-4;
  const faixa = v => mesmos(v) ? mm(v[0]) : `${mm(Math.min(...v))} a ${mm(Math.max(...v))}`;
  const paineis = ent.x.slice(1).map((x,i)=>x-ent.x[i]), dist = k =>{
    const v = g.barras.filter(b=>b.g===k).map(b=>Math.abs(b.dx)), meio = v.slice(1,-1);
    return !mesmos(v) && meio.length && mesmos(meio) && mesmos([v[0], v[v.length-1]]) ? `${mm(meio[0])} (${mm(v[0])} nas pontas)` : faixa(v);
  };
  const comp = k =>{ const v = g.barras.filter(b=>b.g===k).map(b=>b.L); return `${v.length} ${v.length > 1 ? "peças" : "peça"} de ${faixa(v)}, de nó a nó`; };
  const abre = {baixo:"deitado, abertura para baixo", cima:"deitado, abertura para cima"};
  const perfil = k =>{
    const p = r.sec[k];
    if(p.aberto === "2L") return `2 cantoneiras L ${p.bitola.replace(/^2L( em U)? /, "")} (${p.pol}), ${p.emU ? "formando U" : "costas com costas"}, afastadas ${fmt(vao2L,0)} mm`;
    const pos = p.aberto !== "U" ? "" : abre[giroU(ent, k)] || "em pé";
    return `${p.aberto === "L" ? "1 cantoneira " : ""}${nomeCompleto(p)}${pos ? `, ${pos}` : ""}`;
  };
  const semMo = ent.tipo === "warrenk";
  return [
    ["Tipo", `${TIPOS_TRELICA[ent.tipo]}${ent.editada ? " (editada)" : ""}`],
    ["Vão", mm(g.L)],
    ["Altura", mesmos(ent.h) ? `${mm(ent.h[0])}, constante, entre os eixos dos banzos` : `${mm(ent.h[0])} e ${mm(ent.h[N])} nas pontas, ${mm(Math.max(...ent.h))} no ponto mais alto, entre os eixos dos banzos`],
    ["Painel", `${N} painéis de ${faixa(paineis)} (distância horizontal de cada diagonal)`],
    ["Nós dos banzos", `superior: a cada ${dist("bs")}; inferior: a cada ${dist("bi")}`],
    ...(r.sec.di ? [["Ângulo das diagonais", `${textoAngulos(r.angs).replace(/^a /, "")} com a horizontal`]] : []),
    ["Banzo superior", perfil("bs")],
    ["Banzo inferior", perfil("bi")],
    ["Reforço nos banzos", "nenhum: cada banzo é só o perfil acima, sem cantoneira soldada em cima"],
    ...(r.sec.di ? [["Diagonais", `${perfil("di")}; ${comp("di")}`]] : []),
    ["Montantes", !r.sec.mo ? "nenhum" : `${semMo ? "só nas duas pontas: " : ""}${perfil("mo")}; ${comp("mo")}`],
    ["Apoio das pontas", APOIOS_TRELICA[ent.apoio]],
    ["Travamento lateral", `banzo superior a cada ${mm(ent.lbSup)}, banzo inferior a cada ${mm(ent.lbInf)}`],
  ];
}
function modeloTrelica(r){
  const {ent, g, es, ver} = r, kn = (v,d=2)=> `${fmtNeg(v*KN_PER_TF,d)} kN`, sit = ok=> ok ? "ATENDE" : "NÃO ATENDE";
  const usados = [...new Set(r.grupos.map(k=>familiaGrupo(ent, k)))], perfis = r.grupos.map(k=>r.sec[k]), info = "informado pelo usuário", comb = c=> `comb. ${c.i+1}`;
  const linear = v => `${fmt(v*KN_PER_TF,2)} ${unidadeCarga(ent)}`;
  const entradas = [
    ["—", "Tipo de treliça", (ent.editada ? "Editada, a partir de " : "") + TIPOS_TRELICA[ent.tipo], "selecionado pelo usuário"],
    ["L", "Vão entre apoios", `${fmt(g.L,2)} m`, info],
    ["H", "Altura máxima / nos apoios", `${fmt(Math.max(...ent.h),2)} m / ${fmt(ent.h[0],2)} e ${fmt(ent.h[g.N],2)} m`, info],
    ["n", "Número de painéis", String(g.N), info],
    ...(r.angs.length ? [["θ", "Ângulo das diagonais com a horizontal", textoAngulos(r.angs).replace(/^a /, ""), "calculado pela altura e pelo painel"]] : []),
    ["—", "Apoio das pontas", APOIOS_TRELICA[ent.apoio], "selecionado pelo usuário"],
    ["—", "Forma da carga", descreveCarga(ent), "selecionado pelo usuário"],
    ["G", "Carga permanente", linear(ent.cargas.G), info],
    ["Q", "Sobrecarga", linear(ent.cargas.Q), info],
    ["V1", "Vento de sucção (para cima)", linear(-ent.cargas.V1), info],
    ["V2", "Vento de pressão (para baixo)", linear(ent.cargas.V2), info],
    ["—", "Banzo que recebe a carga", ent.banzoCarga === "inf" ? "inferior" : "superior", "selecionado pelo usuário"],
    ["L_b,s", "Travamento lateral do banzo superior", `${fmt(ent.lbSup,2)} m`, info],
    ["L_b,i", "Travamento lateral do banzo inferior", `${fmt(ent.lbInf,2)} m`, info],
    ...(perfis.some(p=>p.aberto === "2L") ? [["—", "Afastamento das cantoneiras duplas", `${fmt(vao2L,0)} mm`, info]] : []),
    ["δ_lim", "Limite de deslocamento", ent.limite ? `L/${ent.limite}` : "não verificado", "escolhido pelo usuário"],
  ];
  const constantes = [
    ...["ret","circ"].flatMap(t=>{ const p = perfis.find(x=>x.tubo === t); return p ? constantesTubo(p) : []; }),
    ...(perfis.some(p=>!p.tubo && !p.aberto) ? [["f_y", "Resistência ao escoamento do aço dos W/HP", "3,45 tf/cm² = 345 MPa", "ASTM A572 Gr.50"]] : []),
    ...(perfis.some(p=>p.aberto) ? [["f_y ; f_u", "Escoamento e ruptura do aço dos U, cantoneiras e chapas", `${fmt(ACOS_ABERTO[acoAberto].fy*100,0)} e ${fmt(ACOS_ABERTO[acoAberto].fu*100,0)} MPa`, ACOS_ABERTO[acoAberto].nome],
      ["G", "Módulo de elasticidade transversal", "770 tf/cm² ≈ 77 GPa", "NBR 8800:2008"]] : []),
    ["E", "Módulo de elasticidade do aço", "2000 tf/cm² ≈ 200 GPa", "NBR 8800:2008"],
    ["γ_a1", "Coeficiente de ponderação da resistência", "1,10", "NBR 8800:2008"],
    ...(perfis.some(p=>p.dobrado) ? [["γ", "Coeficiente do U de chapa dobrada", "1,20 na compressão; 1,65 na ruptura", "NBR 14762:2010"]] : []),
    ["K", "Coeficiente de flambagem das barras", "1,00", "nós tratados como rótulas"],
    ["λ_lim", "Esbeltez máxima", "200 na compressão; 300 na tração", "NBR 8800:2008"],
  ];
  const props = r.grupos.map(k=>{ const p = r.sec[k];
    return [GRUPOS_TRELICA[k], `${nomeCompleto(p)}${nomePosicao(ent, k) ? `, ${nomePosicao(ent, k)}` : ""} — ${fmt(p.massa,1)} kg/m${r.fixos[k] ? " (escolhido pelo usuário)" : ""}`, `A = ${fmt(p.A,2)} cm²; r_x = ${fmt(p.rx,2)} cm; r_y = ${fmt(p.ry,2)} cm` + (p.aberto === "L" ? `; r_z = ${fmt(p.rz,2)} cm` : "")]; });

  const secoes = [{titulo:"Cargas nos nós, reações e esforços", passos:[
    {id:"P", t:"Carga em cada nó do banzo carregado", f: ent.pontos ? "P = carga concentrada + carga extra do nó" : "P = q · (a_esq + a_dir)/2 + carga extra do nó",
     s: ent.pontos ? descreveCarga(ent) : "a_esq e a_dir são os painéis dos dois lados do nó; nas pontas só existe um", r:"uma parcela para cada ação: permanente, sobrecarga e vento",
     n:"A carga precisa chegar nos nós (terças ou vigas apoiadas neles). Carga no meio da barra causa flexão no banzo, que não é verificada aqui."},
    {id:"pp", t:"Peso próprio da treliça", f:"PP = Σ massa · comprimento", s:"metade do peso de cada barra em cada nó da ponta",
     r:`PP = ${fmt(r.massaTotal,0)} kg = ${kn(es.peso)}`, n:"Sem chapas de nó, soldas e parafusos."},
    ...(ent.apoio !== "livre" ? [{id:"Nf", t:"Esforços nas barras com as pontas soldadas", f:"K · u = P      N = (E·A/L) · alongamento de cada barra",
     s:"os nós dos dois banzos, nas duas pontas, não andam na horizontal nem na vertical", r:"resolvido pelo método dos deslocamentos, com a área dos perfis escolhidos",
     n:"N > 0 é tração e N < 0 é compressão. Supõe apoio que não cede. Variação de temperatura e recalque não estão na conta."}] : []),
    ...(ent.apoio === "soldada" ? [] : [{id:"N", t:`Esforços nas barras${ent.apoio === "ambas" ? " como apoiada" : ""}`, f:"Σ F_x = 0   e   Σ F_y = 0   em cada nó",
     s:`${g.nos.length} nós, ${g.barras.length} barras e 3 reações: ${2*g.nos.length} equações e ${g.barras.length+3} incógnitas`,
     r:"resolvido para cada ação e somado com os coeficientes de cada combinação", n:"N > 0 é tração e N < 0 é compressão."}]),
    {id:"R", t:"Reações extremas", f:"maior e menor reação entre as combinações de resistência", s:es.elu.map(c=>`${comb(c)}: ${kn(c.RA,1)} e ${kn(c.RB,1)}`).join("   ·   "),
     r:`R_max = ${kn(r.Rmax.R)} (${comb(r.Rmax.c)})     R_min = ${kn(r.Rmin.R)} (${comb(r.Rmin.c)})`,
     n: r.Rmin.R < -1e-6 ? "Reação negativa: a treliça tende a levantar e o apoio precisa ser ancorado." : undefined},
    ...(r.solda ? [{id:"H", t:"Força horizontal nas soldas das pontas", f:"H = soma das componentes horizontais das barras que chegam no nó soldado",
     s:textoSolda(r, (v,x)=>`${kn(v)} (${comb(x.c)}, ${x.nome}, apoio ${x.lado})`).join("     "), r:"use estas forças, junto com a reação vertical, para dimensionar a solda e o apoio"}] : []),
  ]}];

  const resumo = [], saidas = [];
  r.grupos.forEach(k=>{
    const v = ver[k], p = v.perfil, fy = fyDe(p), nome = GRUPOS_TRELICA[k], passos = [];
    if(v.comp){
      const {b, N, nc, u, caso} = v.comp;
      passos.push(
        {id:"C1"+k, t:`Barra comprimida que governa — ${b.nome}, ${comb(caso)}`, f:"L_x = comprimento da barra      L_y = distância entre travamentos laterais",
         s:`N_sd = ${kn(N)}`, r:`L_x = ${fmt(b.Lx,2)} m     L_y = ${fmt(b.Ly,2)} m`,
         n: giroU(ent, k) ? "U deitado: no plano da treliça a barra flamba em torno do eixo y do perfil; fora do plano, em torno do x." : undefined},
        ...(p.aberto ? passosNeAberto(p, nc).map((x,i)=>({id:"P"+i+k, ...x})) : []),
        {id:"C2"+k, t:"Flambagem local e carga crítica", f:"N_e = menor carga crítica elástica      λ₀ = √(Q·A·f_y/N_e)",
         s:`Q = ${fmt(nc.Q,3)}     N_e = ${fmt(nc.Ne,2)} tf (eixo ${nc.eixoGovernante})`, r:`λ₀ = ${fmt(nc.lambda0,3)}     χ = ${fmt(nc.chi,4)}`,
         n:"χ = 0,658^(λ₀²) até λ₀ = 1,5; acima disso, χ = 0,877/λ₀²."},
        {id:"C3"+k, t:"Verificação à compressão", f:`N_c,Rd = χ·Q·A·f_y/${fmt(p.gamaC || GAMA_A1,2)} ≥ N_sd`,
         s:`N_c,Rd = ${fmt(nc.chi,4)} × ${fmt(nc.Q,3)} × ${fmt(p.A,2)} × ${fmt(fy,2)} / ${fmt(p.gamaC || GAMA_A1,2)}`,
         r:`N_c,Rd = ${kn(nc.NcRd)}   →  aproveitamento ${fmt(u*100,1)} %`, ok:u<=1});
      resumo.push([`${nome} — compressão`, `N_sd = ${kn(N)} (${comb(caso)})`, `N_c,Rd = ${kn(nc.NcRd)}`, `${fmt(u*100,1)} %`, sit(u<=1)]);
    }
    if(v.trac){
      const {b, N, u, caso} = v.trac, lig = p.aberto && (k === "di" || k === "mo"), ct = lig && fmt(ctAberto(p),2);
      passos.push({id:"T"+k, t:`Verificação à tração — barra ${b.nome}, ${comb(caso)}`, 
        f: lig ? `N_t,Rd = mín(A·f_y/1,10 ; ${ct}·A·f_u/${fmt(gamaRuptura(p),2)}) ≥ N_sd` : "N_t,Rd = A·f_y/1,10 ≥ N_sd",
        s:(lig ? `mín(${fmt(p.A,2)} × ${fmt(fy,2)}/1,10 ; ${ct} × ${fmt(p.A,2)} × ${fmt(p.fu,2)}/${fmt(gamaRuptura(p),2)})` : `N_t,Rd = ${fmt(p.A,2)} × ${fmt(fy,2)} / 1,10`) + `     N_sd = ${kn(N)}`,
        r:`N_t,Rd = ${kn(v.NtRd)}   →  aproveitamento ${fmt(u*100,1)} %`, ok:u<=1,
        n: lig ? `C_t = ${ct} é o menor valor aceito pela norma (${p.dobrado ? "NBR 14762" : "5.2.5"}) para este tipo de ligação. ${p.aberto === "Ch" ? "Solda nos dois lados, com comprimento de pelo menos a largura da chapa" : "Ligação soldada"}; com furos, verificar a seção líquida.`
          : "Escoamento da seção bruta. A ruptura na seção líquida depende da ligação e deve ser verificada com ela."});
      resumo.push([`${nome} — tração`, `N_sd = ${kn(N)} (${comb(caso)})`, `N_t,Rd = ${kn(v.NtRd)}`, `${fmt(u*100,1)} %`, sit(u<=1)]);
    }
    const e = [[v.esbC, 200], [v.esbT, 300]].filter(([x])=>x).map(([x,lim])=>({nome:x.b.nome, lam:x.lam, lim}));
    const uE = Math.max(...e.map(x=>x.lam/x.lim));
    passos.push({id:"E"+k, t:"Esbeltez", f: p.aberto === "L" ? "compressão: KL/r equivalente      tração: L/r_z" : "λ = maior L/r entre os dois eixos", s:"barras comprimidas: 200; barras só tracionadas: 300",
      r:e.map(x=>`${x.nome}: ${fmt(x.lam,1)} (limite ${x.lim})`).join("   ·   "), ok:v.okEsb});
    resumo.push([`${nome} — esbeltez`, e.map(x=>fmt(x.lam,1)).join(" ; "), e.map(x=>x.lim).join(" ; "), `${fmt(uE*100,1)} %`, sit(v.okEsb)]);
    secoes.push({titulo:`${nome} — ${nomeCompleto(p)}`, passos});
    saidas.push([nome, `Perfil ${nomeCompleto(p)}`, [v.comp && `−${kn(v.comp.N)}`, v.trac && `+${kn(v.trac.N)}`].filter(Boolean).join(" / ") || "0", `Seção ${secoes.length}`]);
  });

  if(r.fl){
    secoes.push({titulo:"Flecha", passos:[
      {id:"fl", t:"Princípio dos trabalhos virtuais", f:"δ = Σ N·n·L/(E·A)",
       s:"n = esforço em cada barra para uma carga unitária no nó em que se mede a flecha",
       r:`δ = ${fmt(r.flechaCm,3)} cm ${r.fl.cm < 0 ? "para cima" : "para baixo"}, no nó ${r.fl.no} (${comb(r.fl.caso)})` + (r.flechaLimCm ? `     δ_lim = L/${ent.limite} = ${fmt(r.flechaLimCm,3)} cm` : ""),
       ok: r.flechaLimCm ? r.okFlecha : undefined, n:"Maior valor entre os nós do banzo inferior e as combinações de flecha, sem descontar contraflecha."},
    ]});
    if(r.flechaLimCm) resumo.push(["Flecha", `δ = ${fmt(r.flechaCm,3)} cm (${comb(r.fl.caso)})`, `δ_lim = ${fmt(r.flechaLimCm,3)} cm (L/${ent.limite})`, `${fmt(r.flechaCm/r.flechaLimCm*100,1)} %`, sit(r.okFlecha)]);
  } else if(ent.limite) resumo.push(["Flecha", "—", `L/${ent.limite}`, "—", "SEM COMBINAÇÃO"]);
  if(!r.okLargura) resumo.push(["Largura das barras internas", "maior que a do banzo", "até a largura do banzo", "—", "NÃO ATENDE"]);

  const numeros = numerarPassos(secoes);
  saidas.push(["R", "Maior reação / menor reação", `${kn(r.Rmax.R)} / ${kn(r.Rmin.R)}`, `Passo ${numeros.R}`]);
  if(r.solda) saidas.push(["H", "Força horizontal nas soldas das pontas", textoSolda(r, v=>kn(v)).join(" / "), `Passo ${numeros.H}`]);
  if(r.fl) saidas.push(["δ", "Flecha máxima", `${fmt(r.flechaCm,3)} cm`, `Passo ${numeros.fl}`]);
  saidas.push(["PP", "Aço nas barras", `${fmt(r.massaTotal,0)} kg = ${fmt(r.perfil.massa,1)} kg/m de vão`, `Passo ${numeros.pp}`]);

  const barras = g.barras.map((b,i)=>({b,i})).filter(({b})=> !r.simetrica || (g.nos[b.i].x+g.nos[b.j].x)/2 <= g.L/2 + 1e-6);
  const extremo = (i, s)=>{
    const c = es.elu.reduce((a,x)=> s*x.N[i] > s*a.N[i]+1e-9 ? x : a);
    return s*c.N[i] > 1e-6 ? `${fmtSinal(c.N[i]*KN_PER_TF,2)} kN (${c.i+1})` : "—";
  };
  const tabelas = [
    {titulo:"Combinações de carga", cab:["Nº","Nome","Verifica",...Object.keys(ACOES)],
     linhas:es.casos.map(({c,i})=>[String(i+1), xmlEscape(c.nome), c.tipo === "ELU" ? "resistência" : "flecha", ...Object.keys(ACOES).map(a=>fmt(c[a],2))]),
     classes:["sym","","","val","val","val","val","val"], larguras:[600,3138,1400,900,900,900,900,900]},
    {titulo:"Nós da treliça", cab:["Nó","Posição","Altura","Permanente extra","Sobrecarga extra","Diagonal à direita"],
     linhas:ent.x.map((x,i)=>{ const ex = ent.extras[i] || {G:0,Q:0}; return [String(i), `${fmt(x,2)} m`, `${fmt(ent.h[i],2)} m`, kn(ex.G), kn(ex.Q), i === g.N ? "—" : ent.diag[i]]; }),
     classes:["sym","val","val","val","val",""], larguras:[700,1600,1600,1900,1900,1938]},
    {titulo:`Esforços nas barras, valores de cálculo${r.simetrica ? " (metade esquerda; a direita é simétrica)" : ""}`,
     cab:["Barra","Grupo","Comprimento","Maior compressão (comb.)","Maior tração (comb.)"],
     linhas:barras.map(({b,i})=>[b.nome, GRUPOS_TRELICA[b.g], `${fmt(b.L,2)} m`, extremo(i,-1), extremo(i,1)]),
     classes:["sym","","val","val","val"], larguras:[1100,2438,1700,2200,2200]},
  ];
  return {
    modo:"trelica", titulo:`Memorial de cálculo — treliça plana ${ent.apoio === "livre" ? "biapoiada" : "soldada nas duas pontas"}`, perfil:r.perfil, rotuloPerfil:"Estrutura",
    tituloProps:"Perfis de cada grupo de barras", fonte:[...new Set(usados.map(f=>FAMILIAS[f].fonte))].join("; "),
    subtitulo:`NBR 8800:2008 · L = ${fmt(g.L,2)} m · ${g.N} painéis · ${ent.combos.length} combinações · ${usados.map(f=>FAMILIAS[f].nome).join(", ")}`,
    detalhe:detalheTrelica(r), entradas, constantes, props, resumo, secoes, saidas, tabelas, ok:r.ok,
    conclusao: r.ok ? "A treliça atende às verificações feitas para os dados informados. Ligações, ruptura na seção líquida e estabilidade do conjunto devem ser verificadas à parte."
      : "A treliça NÃO atende a todas as verificações para os dados informados.",
    legendaDiagrama:"Treliça — cargas nos nós, reações e esforço normal em cada barra (kN), na combinação indicada no desenho",
  };
}

/* ---------------- tela ---------------- */
function avisosTrelica(r){
  const av = [];
  if(!r.okFlecha) av.push("A flecha passa do limite com estes banzos. Aumente a altura da treliça ou volte os banzos para automático.");
  if(r.ent.limite && !r.fl) av.push("Não há combinação do tipo flecha: o deslocamento não foi verificado.");
  if(!r.okLargura) av.push("Há diagonal ou montante mais largo que o banzo: a ligação soldada direta fica inviável.");
  if(r.ent.cargas.V1 < 0 && !r.es.elu.some(c=>c.c.V1 > 0)) av.push("Há vento de sucção informado, mas nenhuma combinação de resistência o considera.");
  if(r.ent.cargas.V2 > 0 && !r.es.elu.some(c=>c.c.V2 > 0)) av.push("Há vento de pressão informado, mas nenhuma combinação de resistência o considera.");
  if(r.angs.some(x=> x < 30 || x > 60)) av.push(`Há diagonais com inclinação entre ${fmt(Math.min(...r.angs),0)}° e ${fmt(Math.max(...r.angs),0)}°. O ideal é de 30° a 60°: ajuste a altura ou os painéis.`);
  if(r.Rmin.R < -1e-6) av.push(`A treliça tende a levantar: ancore o apoio para ${fmt(-r.Rmin.R*KN_PER_TF,1)} kN (valor de cálculo, apoio ${r.Rmin.lado}).`);
  if(r.solda){
    const t = textoSolda(r, (v,x)=>`${fmt(v*KN_PER_TF,1)} kN (${x.nome})`);
    av.push(`Pontas soldadas: ${t.length ? `a treliça ${t.join(" e ")} em cada ponta. ` : ""}A solda, o pilar ou a parede precisam aguentar essa força, junto com a reação vertical.`);
    if(r.ent.apoio === "soldada") av.push("A conta supõe apoio que não cede. Se o pilar for flexível, a treliça trabalha mais perto de apoiada: confira com a opção que calcula dos dois jeitos.");
    av.push("Com as duas pontas presas, o aço não dilata livre: cada 10 °C geram até 24 MPa a mais nos banzos. Isso não está na conta.");
  }
  const ab = k => r.sec[k] && r.sec[k].aberto, int = ["di","mo"];
  if(["bs","bi"].some(k=>(r.ent.familias || {})[k] === "Up")) av.push("U em pé: a ligação só pela alma fica fora do centro do perfil. Esse momento não está na conta.");
  if(int.some(k=>ab(k) === "U")) av.push("Diagonal ou montante em U: a conta supõe a carga no centro do perfil, com as duas abas ligadas. Se ligar só pela alma, verifique o momento à parte.");
  if(int.some(k=>ab(k) === "L")) av.push("Cantoneira simples: ligue a mesma aba nas duas pontas, com solda ou pelo menos dois parafusos.");
  if(["bs","bi"].some(k=>ab(k) === "Ch")) av.push("Banzo em chapa: diagonais soldadas na face ficam fora do centro da chapa. Esse momento não está na conta.");
  if(r.grupos.some(k=>r.sec[k].dobrado)) av.push("U dobrado: calculado pela NBR 14762, com raio de dobra igual à espessura. Confirme com o fornecedor o aço e a largura das abas.");
  const duplas = r.grupos.filter(k=>ab(k) === "2L"), emU = duplas.filter(k=>r.sec[k].emU);
  const presas = " Entre duas dessas peças, L/r<sub>z</sub> de cada cantoneira deve ser no máximo metade da esbeltez do conjunto.";
  if(duplas.length > emU.length) av.push(`Cantoneira dupla costas com costas: afastada ${fmt(vao2L,0)} mm (a espessura da chapa de nó) e presa por espaçadores ao longo da barra.${presas}`);
  if(emU.length) av.push(`Cantoneiras formando U: só trabalham juntas se forem unidas por travessas soldadas ao longo da barra.${presas}`);
  av.push("Cargas só nos nós. Ligações entre barras, ruptura na seção líquida e estabilidade do conjunto não são verificadas.");
  return av;
}

function renderTrelica(r){
  els.moreBtn.hidden = true;
  // dois campos por grupo: o tipo de perfil e, dentro dele, a medida
  const escolha = (k, ops, fixo, atual)=>{
    const nome = GRUPOS_TRELICA[k].toLowerCase(), tipo = r.ent.familias[k] || r.ent.familia;
    return `<div class="tre-escolha"><div class="field"><label for="tip_${k}">Tipo de perfil: ${nome}</label><select id="tip_${k}" data-tipo="${k}">${(k === "bs" || k === "bi" ? TIPOS_BANZO : TIPOS_INTERNA).map(t=>
        `<option value="${t}"${t === tipo ? " selected" : ""}>${TIPOS_PERFIL[t]}</option>`).join("")}</select></div>
      <div class="field"><label for="tre_${k}">Medida: ${nome}</label><select id="tre_${k}" data-grupo="${k}"><option value="">Automático${atual ? `: ${atual}` : " (mais leve que passa)"}</option>${ops.map(o=>
        `<option value="${o.p.bitola}"${fixo === o.p.bitola ? " selected" : ""}>${o.ok === undefined ? "" : o.ok ? "✓ " : "✗ "}${nomeCompleto(o.p)} — ${fmt(o.p.massa,1)} kg/m</option>`).join("")}</select></div></div>`;
  };
  if(r.falha){
    currentResults = []; sincronizarSelecao();
    els.resMeta.textContent = "";
    // mantém as listas na tela: a falha pode vir de um perfil escolhido à mão
    const listaDe = k => listaGrupo(r.ent, k).map(p=>({p}));
    const grupos = Object.keys(GRUPOS_TRELICA).filter(k=> r.g.barras.some(b=>b.g === k));
    els.cards.innerHTML = `<div class="empty"><h3>Nenhum perfil atende</h3>
      <p>Nenhum item da lista de ${FAMILIAS[familiaGrupo(r.ent, r.falha)].nome} atende para este grupo: ${GRUPOS_TRELICA[r.falha].toLowerCase()}.</p>
      <ul><li>Aumente a altura da treliça, ou</li><li>Reduza a distância entre travamentos laterais, ou</li><li>Reduza a carga, ou</li><li>Troque o tipo de perfil ou a medida, abaixo.</li></ul>
      ${grupos.map(k=>escolha(k, listaDe(k), r.ent.fixos[k])).join("")}</div>`;
    return;
  }
  currentResults = [r];
  els.resMeta.textContent = `${fmt(r.massaTotal,0)} kg de aço nas barras (${fmt(r.perfil.massa,1)} kg/m de vão)`;
  const pill = ok=> `<span class="pill ${ok?'ok':'fail'}">${ok?'OK':'Falha'}</span>`;
  const selo = ok=> `<span class="badge ${ok ? "passa" : "nao-passa"}">${ok ? "✓ Passa" : "✗ Não passa"}</span>`;
  const cartao = (cls, nome, sub, ok, corpo)=> `<div class="card ${cls}"><div class="card-top"><div class="card-name"><h3 class="bitola">${nome}</h3><span class="massa">${sub}</span></div>${selo(ok)}
      <button class="card-min-btn" type="button" title="Minimizar este perfil" aria-label="Minimizar este perfil" aria-expanded="true">⌄</button></div>${corpo}</div>`;
  const geral = `<div class="checks">${r.fl ? `<div class="check"><div class="label">Flecha</div><div class="value">${fmt(r.flechaCm)}${r.flechaLimCm ? ` / ${fmt(r.flechaLimCm)}` : ""} cm</div><div class="sub">combinação ${r.fl.caso.i+1}</div>${r.flechaLimCm ? pill(r.okFlecha) : ""}</div>` : ""}
      <div class="check"><div class="label">Reação de cálculo</div><div class="value">máx. ${fmtNeg(r.Rmax.R*KN_PER_TF,1)} kN</div><div class="sub">mín. ${fmtNeg(r.Rmin.R*KN_PER_TF,1)} kN</div></div></div>
      ${avisosTrelica(r).map(t=>`<div class="flt-note"><span aria-hidden="true">⚠</span><span>${t}</span></div>`).join("")}`;
  const grupos = r.grupos.map(k=>{
    const v = r.ver[k], p = v.perfil, c = v.comp, t = v.trac;
    return cartao("", GRUPOS_TRELICA[k], `${nomeCompleto(p)}${nomePosicao(r.ent, k) ? ` (${nomePosicao(r.ent, k)})` : ""} · ${fmt(p.massa,1)} kg/m`, v.ok, `
      ${escolha(k, r.opcoes[k], r.fixos[k] ? p.bitola : "", r.fixos[k] ? "" : nomeCompleto(p))}
      <div class="profile-fig">${secaoSvgGrupo(r, k)}</div>
      <div class="checks">
        ${c ? `<div class="check"><div class="label">Compressão</div><div class="value">${fmt(c.N*KN_PER_TF,1)} / ${fmt(c.nc.NcRd*KN_PER_TF,1)} kN</div><div class="sub">${fmt(c.u*100,0)}% · barra ${c.b.nome}, combinação ${c.caso.i+1}</div>${pill(c.u<=1)}</div>` : ""}
        ${t ? `<div class="check"><div class="label">Tração</div><div class="value">${fmt(t.N*KN_PER_TF,1)} / ${fmt(v.NtRd*KN_PER_TF,1)} kN</div><div class="sub">${fmt(t.u*100,0)}% · barra ${t.b.nome}, combinação ${t.caso.i+1}</div>${pill(t.u<=1)}</div>` : ""}
        <div class="check"><div class="label">Esbeltez</div><div class="value">${[[v.esbC,200],[v.esbT,300]].filter(([x])=>x).map(([x,l])=>`${fmt(x.lam,0)} / ${l}`).join(" · ")}</div>${pill(v.okEsb)}</div>
      </div>`);
  }).join("");
  els.cards.innerHTML = cartao("best", r.perfil.bitola, `${fmt(r.massaTotal,0)} kg`, r.ok, geral) + grupos +
    `<div class="card"><details class="memorial" data-midx="0" open><summary>Ver memorial de cálculo completo — entradas, passo a passo e saídas</summary>
      <div class="memorial-body">${renderModeloHtml(modeloTrelica(r), 0)}</div></details></div>`;
  refreshDownloadButtons();
  sincronizarSelecao();
}
