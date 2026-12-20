/* ================= TRELIÇA PLANA BIAPOIADA =================
   Barras rotuladas e cargas aplicadas nos nós. Os esforços saem do equilíbrio de cada nó
   (treliça isostática); cada grupo de barras recebe o perfil mais leve que atende.
   N > 0 é tração e N < 0 é compressão. Unidades: m, tf, cm². */

const GRUPOS_TRELICA = {bs:"Banzo superior", bi:"Banzo inferior", di:"Diagonais", mo:"Montantes"};
const TIPOS_TRELICA = {pratt:"Pratt", howe:"Howe", warren:"Warren com montantes"};

// hApoio = 0 gera a treliça triangular (tesoura)
function geometriaTrelica(tipo, L, H, hApoio, N){
  const a = L/N, nos = [], barras = [], inf = [], sup = [];
  for(let i=0;i<=N;i++){ inf.push(nos.length); nos.push({x:i*a, y:0}); }
  for(let i=0;i<=N;i++){
    const y = hApoio + (H-hApoio)*(1-Math.abs(2*i/N-1));
    if(y < 1e-9) sup.push(inf[i]);
    else { sup.push(nos.length); nos.push({x:i*a, y}); }
  }
  const barra = (g, i, j)=>{
    const dx = nos[j].x-nos[i].x, dy = nos[j].y-nos[i].y;
    barras.push({g, i, j, L:Math.hypot(dx,dy), dx, dy});
  };
  for(let i=0;i<N;i++) barra("bs", sup[i], sup[i+1]);
  for(let i=0;i<N;i++) barra("bi", inf[i], inf[i+1]);
  for(let i=0;i<N;i++){
    if(sup[i] === inf[i] || sup[i+1] === inf[i+1]) continue;      // ponta da tesoura
    const esq = i < N/2, k = esq ? i : N-1-i;                     // a metade direita é espelhada
    const desce = tipo === "pratt" || (tipo === "warren" && k%2 === 1);
    if(desce === esq) barra("di", sup[i], inf[i+1]); else barra("di", inf[i], sup[i+1]);
  }
  for(let i=0;i<=N;i++) if(sup[i] !== inf[i]) barra("mo", inf[i], sup[i]);
  const cont = {};
  barras.forEach(b=>{ cont[b.g] = (cont[b.g]||0)+1; b.nome = {bs:"S",bi:"I",di:"D",mo:"M"}[b.g] + cont[b.g]; });
  return {tipo, L, H, hApoio, N, a, nos, barras, inf, sup};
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

const somaProd = (u, v)=> u.reduce((s,x,i)=> s + x*v[i], 0);

/* ent: {tipo,L,H,hApoio,N,qBaixo,qCima (tf/m),banzoCarga,lbSup,lbInf (m),limite,familia,fixos} */
function calcularTrelica(ent){
  const g = geometriaTrelica(ent.tipo, ent.L, ent.H, ent.hApoio, ent.N);
  const infl = influenciaTrelica(g), nNos = g.nos.length;
  const banzo = ent.banzoCarga === "inf" ? g.inf : g.sup;
  const unit = new Array(nNos).fill(0);                             // 1 tf/m no banzo carregado
  banzo.forEach((no,i)=>{ unit[no] += (i===0 || i===g.N) ? g.a/2 : g.a; });
  const fUnit = infl.map(l=> somaProd(l, unit));
  const meio = g.inf[g.N/2];
  const lista = [...FAMILIAS[ent.familia].lista()].sort((x,y)=> x.massa-y.massa);
  const grupos = Object.keys(GRUPOS_TRELICA).filter(k=> g.barras.some(b=>b.g===k));

  // comprimentos de flambagem: no plano, a própria barra; fora do plano, o travamento do banzo
  g.barras.forEach(b=>{
    b.Lx = b.L;
    b.Ly = b.g === "bs" ? ent.lbSup*b.L/g.a : b.g === "bi" ? ent.lbInf : b.L;
  });

  const esforcos = sec=>{
    const pp = new Array(nNos).fill(0);
    g.barras.forEach(b=>{ const w = sec[b.g] ? sec[b.g].massa*b.L/2000 : 0; pp[b.i] += w; pp[b.j] += w; });
    const fpp = infl.map(l=> somaProd(l, pp)), peso = pp.reduce((s,x)=>s+x, 0);
    // na sucção o peso próprio alivia: entra com fator 1,0, isto é, 1/1,5 no formato de serviço
    return {peso, N1: fUnit.map((f,k)=> f*ent.qBaixo + fpp[k]),
      N2: ent.qCima > 0 ? fUnit.map((f,k)=> -f*ent.qCima + fpp[k]/1.5) : null};
  };

  const cacheNc = new Map();
  const ncDe = (p, b)=>{
    const ch = p.bitola+"|"+b.Lx.toFixed(5)+"|"+b.Ly.toFixed(5);
    if(!cacheNc.has(ch)) cacheNc.set(ch, ncRdDetalhado(p, b.Lx*100, b.Ly*100));
    return cacheNc.get(ch);
  };
  const verificarGrupo = (k, p, es)=>{
    const NtRd = p.A*fyDe(p)/CAL;
    let comp = null, trac = null, esbC = null, esbT = null;
    g.barras.forEach((b,i)=>{
      if(b.g !== k) return;
      const ns = es.N2 ? [es.N1[i], es.N2[i]] : [es.N1[i]];
      const c = Math.max(0, ...ns.map(x=>-x)), t = Math.max(0, ...ns);
      const lam = Math.max(b.Lx*100/p.rx, b.Ly*100/p.ry);
      if(c > 1e-6){
        const nc = ncDe(p, b), u = c/nc.NcRd;
        if(!comp || u > comp.u+1e-9) comp = {b, N:c, nc, u};
        if(!esbC || lam > esbC.lam+1e-9) esbC = {b, lam};
      } else if(!esbT || lam > esbT.lam+1e-9) esbT = {b, lam};
      if(t > 1e-6 && (!trac || t > trac.N+1e-9)) trac = {b, N:t, u:t/NtRd};
    });
    const uso = Math.max(comp ? comp.u : 0, trac ? trac.u : 0);
    const okN = uso <= 1, okEsb = (!esbC || esbC.lam <= 200) && (!esbT || esbT.lam <= 300);
    return {k, perfil:p, NtRd, comp, trac, esbC, esbT, okN, okEsb, ok: okN && okEsb};
  };
  const flecha = (sec, Ns)=> g.barras.reduce((s,b,i)=> s + Ns[i]*infl[i][meio]*b.L*100/(E*sec[b.g].A), 0);

  const fixos = {};
  grupos.forEach(k=>{ const f = lista.find(p=>p.bitola === ent.fixos[k]); if(f) fixos[k] = f; });
  const areaMin = {bs:0, bi:0};
  const interna = k => k === "di" || k === "mo";
  const largMax = sec => Math.min(sec.bs.bf, sec.bi.bf);
  let sec = {...fixos}, falta = null, es;
  for(let it=0; it<80; it++){
    es = esforcos(sec);
    const novo = {...fixos};
    falta = null;
    for(const k of grupos){                // banzos primeiro: as barras internas não podem ser mais largas que eles
      if(novo[k]) continue;
      novo[k] = lista.find(p=> p.A >= (areaMin[k]||0) && (!interna(k) || p.bf <= largMax(novo)) && verificarGrupo(k, p, es).ok);
      if(!novo[k]){ falta = k; break; }
    }
    if(falta) break;
    const igual = grupos.every(k=> sec[k] === novo[k]);
    sec = novo;
    if(!igual) continue;
    if(!ent.limite) break;
    const d = Math.max(Math.abs(flecha(sec, es.N1)), es.N2 ? Math.abs(flecha(sec, es.N2)) : 0);
    const lim = ent.L*100/ent.limite;
    if(d <= lim) break;
    // flecha grande: engrossa os banzos que não foram fixados pelo usuário
    const livres = ["bs","bi"].filter(k=> !fixos[k] && lista.some(p=> p.A > sec[k].A*1.001));
    if(!livres.length) break;
    livres.forEach(k=>{ areaMin[k] = Math.min(sec[k].A*Math.max(1.001, Math.min(1.15, d/lim)), Math.max(...lista.map(p=>p.A))); });
  }
  if(falta) return {falha:falta, ent, g, es};

  es = esforcos(sec);
  const ver = {}; grupos.forEach(k=> ver[k] = verificarGrupo(k, sec[k], es));
  const f1 = flecha(sec, es.N1), f2 = es.N2 ? flecha(sec, es.N2) : 0;
  const flechaCm = Math.max(Math.abs(f1), Math.abs(f2)), flechaLimCm = ent.limite ? ent.L*100/ent.limite : null;
  const okFlecha = !flechaLimCm || flechaCm <= flechaLimCm;
  const okLargura = ["di","mo"].every(k=> !sec[k] || sec[k].bf <= largMax(sec));
  const R1 = (ent.qBaixo*ent.L + es.peso)/2, R2 = es.N2 ? (-ent.qCima*ent.L + es.peso/1.5)/2 : null;
  const angs = g.barras.filter(b=>b.g==="di").map(b=> Math.atan2(Math.abs(b.dy), Math.abs(b.dx))*180/Math.PI);
  const opcoes = {};
  grupos.forEach(k=>{
    opcoes[k] = lista.filter(p=> p === sec[k] || ((!interna(k) || p.bf <= largMax(sec)) && verificarGrupo(k, p, es).ok));
  });
  const massaTotal = es.peso*1000;
  return {trelica:true, ent, g, infl, es, sec, ver, grupos, opcoes, fixos, f1, f2, flechaCm, flechaLimCm, okFlecha, okLargura,
    R1, R2, angs, massaTotal, vaoM:ent.L,
    perfil:{bitola:`Treliça ${TIPOS_TRELICA[ent.tipo]} ${fmt(ent.L,1)} m`, massa:massaTotal/ent.L},
    ok: okFlecha && okLargura && grupos.every(k=>ver[k].ok)};
}

/* ---------------- desenho ---------------- */
function buildTrelicaSvg(r){
  const {g, ent, es} = r, X0 = 50, larg = 540, sx = larg/ent.L;
  const hMax = Math.max(ent.H, ent.hApoio), porBaixo = ent.banzoCarga === "inf";
  const altura = Math.min(190, Math.max(105, hMax*sx)), sy = altura/hMax, foraEscala = Math.abs(sy/sx-1) > 0.02;
  const temN = !r.falha;
  const casos = [["Carga para baixo + peso próprio", temN ? es.N1 : null, ent.qBaixo, 1, r.R1]];
  if(ent.qCima > 0) casos.push(["Sucção (carga para cima) − peso próprio", temN ? es.N2 : null, ent.qCima, -1, r.R2]);
  const carregados = porBaixo ? g.inf : g.sup;
  const comRotulo = g.a*sx >= 53;
  let s = "", y0 = 0;
  casos.forEach(([titulo, Ns, q, sinal, R])=>{
    const topo = y0+72, base = topo+altura;
    const px = no=> X0 + g.nos[no].x*sx, py = no=> base - g.nos[no].y*sy;
    s += `<text class="dg-label muted" x="${X0-30}" y="${y0+16}" font-size="12.5">${titulo}</text>`;
    s += `<text class="dg-label accent" x="${X0+larg+30}" y="${y0+16}" text-anchor="end" font-size="12.5">${fmt(q*g.a*KN_PER_TF,2)} kN por nó</text>`;
    g.barras.forEach((b,i)=>{
      const n = Ns ? Ns[i] : 0, zero = Math.abs(n) < 1e-4;
      const cl = zero ? "dg-dim" : n > 0 ? "dg-moment-line" : "dg-shear-line";
      s += `<line class="${cl}" x1="${px(b.i)}" y1="${py(b.i)}" x2="${px(b.j)}" y2="${py(b.j)}" stroke-width="${b.g==="bs"||b.g==="bi" ? 3.4 : 2.2}"${zero ? ' stroke-dasharray="4,3"' : ""}/>`;
    });
    if(q > 0) carregados.forEach(no=>{
      const x = px(no), y1 = porBaixo ? py(no)+6 : py(no)-32, y2 = porBaixo ? py(no)+28 : py(no)-6;
      const yp = sinal > 0 ? y2 : y1, d = sinal > 0 ? -7 : 7;
      s += `<line class="dg-load" x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke-width="1.8"/><path class="dg-load" d="M${x-3.5},${yp+d} L${x},${yp} L${x+3.5},${yp+d} Z"/>`;
    });
    g.nos.forEach((_,no)=>{ s += `<circle class="dg-support" cx="${px(no)}" cy="${py(no)}" r="3" stroke-width="1.2"/>`; });
    // a treliça e as cargas são simétricas: basta rotular a metade esquerda
    if(Ns && comRotulo) g.barras.forEach((b,i)=>{
      if((g.nos[b.i].x+g.nos[b.j].x)/2 > ent.L/2 + 1e-9) return;
      const kn = Ns[i]*KN_PER_TF, txt = fmtSinal(kn, Math.abs(kn) >= 100 ? 0 : 1);
      const x = (px(b.i)+px(b.j))/2;
      let y = (py(b.i)+py(b.j))/2 + 4;
      if(b.g === "bs") y -= 11; else if(b.g === "bi") y += 14; else if(b.g === "mo") y += (py(b.i)-py(b.j))*0.2 - (b.L*sy < 60 ? b.L*sy*0.3 : 0);
      s += `<text class="dg-label dg-halo ${kn > 0.05 ? "accent" : kn < -0.05 ? "oxide" : "muted"}" x="${x}" y="${y}" text-anchor="middle" font-size="11.5">${txt}</text>`;
    });
    [0, g.N].forEach(i=>{
      const x = px(g.inf[i]), desce = porBaixo ? 26 : 0;
      s += `<path class="dg-support" d="M${x-10},${base+20} L${x+10},${base+20} L${x},${base+4} Z" stroke-width="1.4"/>`;
      if(R != null) s += `<text class="dg-label good" x="${x}" y="${base+38+desce}" text-anchor="middle" font-size="12">R = ${fmtNeg(R*KN_PER_TF,1)}</text>`;
    });
    y0 = base + 70;
  });
  s += `<text class="dg-label accent" x="${X0-30}" y="${y0+8}" font-size="12">+ tração</text><text class="dg-label oxide" x="${X0+60}" y="${y0+8}" font-size="12">− compressão</text>`;
  s += `<text class="dg-label muted" x="${X0+larg+30}" y="${y0+8}" text-anchor="end" font-size="12">valores em kN${foraEscala ? " · altura fora de escala" : ""}</text>`;
  const desc = `Treliça ${TIPOS_TRELICA[ent.tipo]}, vão ${fmt(ent.L,2)} m, altura ${fmt(ent.H,2)} m, ${g.N} painéis, com o esforço em cada barra. Os valores estão na tabela de esforços do memorial.`;
  return `<svg viewBox="0 0 640 ${y0+20}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${desc}">${s}</svg>`;
}

/* ---------------- memorial ---------------- */
function modeloTrelica(r){
  const {ent, g, es, ver} = r, kn = (v,d=2)=> `${fmtNeg(v*KN_PER_TF,d)} kN`, sit = ok=> ok ? "ATENDE" : "NÃO ATENDE";
  const p0 = r.sec.bs, info = "informado pelo usuário";
  const entradas = [
    ["—", "Tipo de treliça", TIPOS_TRELICA[ent.tipo] + (ent.hApoio < 1e-9 ? ", triangular" : ""), "selecionado pelo usuário"],
    ["L", "Vão entre apoios", `${fmt(ent.L,2)} m`, info],
    ["H", "Altura no meio do vão", `${fmt(ent.H,2)} m`, info],
    ["H_0", "Altura no apoio", `${fmt(ent.hApoio,2)} m`, info],
    ["n", "Número de painéis", String(g.N), info],
    ["q_1", "Carga distribuída para baixo", `${fmt(ent.qBaixo*KN_PER_TF,2)} kN/m`, info],
    ["q_2", "Carga distribuída para cima (sucção)", `${fmt(ent.qCima*KN_PER_TF,2)} kN/m`, info],
    ["—", "Banzo que recebe a carga", ent.banzoCarga === "inf" ? "inferior" : "superior", "selecionado pelo usuário"],
    ["L_b,s", "Travamento lateral do banzo superior", `${fmt(ent.lbSup,2)} m`, info],
    ["L_b,i", "Travamento lateral do banzo inferior", `${fmt(ent.lbInf,2)} m`, info],
    ["δ_lim", "Limite de deslocamento", ent.limite ? `L/${ent.limite}` : "não verificado", "escolhido pelo usuário"],
  ];
  const constantes = [
    ...(p0.tubo ? constantesTubo(p0) : [["f_y", "Resistência ao escoamento do aço", "3,45 tf/cm² = 345 MPa", "ASTM A572 Gr.50"]]),
    ["E", "Módulo de elasticidade do aço", "2000 tf/cm² ≈ 200 GPa", "NBR 8800:2008"],
    ["CAL", "Coeficiente de segurança global", "1,65 = 1,10 × 1,50", "cargas informadas sem majorar"],
    ["K", "Coeficiente de flambagem das barras", "1,00", "nós tratados como rótulas"],
    ["λ_lim", "Esbeltez máxima", "200 na compressão; 300 na tração", "NBR 8800:2008"],
  ];
  const props = r.grupos.map(k=>{ const p = r.sec[k];
    return [GRUPOS_TRELICA[k], `${p.bitola} — ${fmt(p.massa,1)} kg/m`, `A = ${fmt(p.A,2)} cm²; r_x = ${fmt(p.rx,2)} cm; r_y = ${fmt(p.ry,2)} cm`]; });

  const secoes = [{titulo:"Geometria, cargas nos nós e reações", passos:[
    {id:"a", t:"Comprimento do painel", f:"a = L / n", s:`a = ${fmt(ent.L,2)} / ${g.N}`, r:`a = ${fmt(g.a,3)} m`},
    {id:"P", t:"Carga em cada nó interno", f:"P = q · a   (metade nos nós das pontas)",
     s:`P_1 = ${fmt(ent.qBaixo*KN_PER_TF,2)} × ${fmt(g.a,3)}` + (es.N2 ? `     P_2 = ${fmt(ent.qCima*KN_PER_TF,2)} × ${fmt(g.a,3)}` : ""),
     r:`P_1 = ${kn(ent.qBaixo*g.a)}` + (es.N2 ? `     P_2 = ${kn(ent.qCima*g.a)} para cima` : ""),
     n:"A carga precisa chegar nos nós (terças ou vigas apoiadas neles). Carga no meio da barra causa flexão no banzo, que não é verificada aqui."},
    {id:"pp", t:"Peso próprio da treliça", f:"G = Σ massa · comprimento", s:"soma de todas as barras, com metade do peso de cada uma em cada nó da ponta",
     r:`G = ${fmt(r.massaTotal,0)} kg = ${kn(es.peso)}`, n:"Sem chapas de nó, soldas e parafusos."},
    {id:"R", t:"Reações nos apoios", f:"R_1 = (q_1·L + G)/2" + (es.N2 ? "      R_2 = (−q_2·L + G/1,5)/2" : ""),
     s:`R_1 = (${fmt(ent.qBaixo*ent.L*KN_PER_TF,2)} + ${fmt(es.peso*KN_PER_TF,2)})/2` + (es.N2 ? `     R_2 = (−${fmt(ent.qCima*ent.L*KN_PER_TF,2)} + ${fmt(es.peso/1.5*KN_PER_TF,2)})/2` : ""),
     r:`R_1 = ${kn(r.R1)}` + (es.N2 ? `     R_2 = ${kn(r.R2)}` : ""),
     n: es.N2 ? "Na sucção o peso próprio alivia, por isso entra com fator 1,0 enquanto a sucção leva 1,5: no formato de serviço, G/1,5." + (r.R2 < 0 ? " Reação negativa: a treliça tende a levantar e o apoio precisa ser ancorado." : "") : undefined},
    {id:"N", t:"Esforços nas barras", f:"Σ F_x = 0   e   Σ F_y = 0   em cada nó",
     s:`${g.nos.length} nós, ${g.barras.length} barras e 3 reações: ${2*g.nos.length} equações e ${g.barras.length+3} incógnitas`,
     r:"valores na tabela de esforços, logo antes do resumo das saídas", n:"N > 0 é tração e N < 0 é compressão."},
  ]}];

  const resumo = [], saidas = [];
  r.grupos.forEach(k=>{
    const v = ver[k], p = v.perfil, fy = fyDe(p), nome = GRUPOS_TRELICA[k], passos = [];
    if(v.comp){
      const {b, N, nc, u} = v.comp;
      passos.push(
        {id:"C1"+k, t:`Barra comprimida que governa — ${b.nome}`, f:"L_x = comprimento da barra      L_y = distância entre travamentos laterais",
         s:`N_sd = ${kn(N)}`, r:`L_x = ${fmt(b.Lx,2)} m     L_y = ${fmt(b.Ly,2)} m`},
        {id:"C2"+k, t:"Flambagem local e carga crítica", f:"N_e = menor π²·E·I/(K·L)²      λ₀ = √(Q·A·f_y/N_e)",
         s:`Q = ${fmt(nc.Q,3)}     N_e = ${fmt(nc.Ne,2)} tf (eixo ${nc.eixoGovernante})`, r:`λ₀ = ${fmt(nc.lambda0,3)}     χ = ${fmt(nc.chi,4)}`,
         n:"χ = 0,658^(λ₀²) até λ₀ = 1,5; acima disso, χ = 0,877/λ₀²."},
        {id:"C3"+k, t:"Verificação à compressão", f:"N_c,Rd = χ·Q·A·f_y/1,65 ≥ N_sd",
         s:`N_c,Rd = ${fmt(nc.chi,4)} × ${fmt(nc.Q,3)} × ${fmt(p.A,2)} × ${fmt(fy,2)} / 1,65`,
         r:`N_c,Rd = ${kn(nc.NcRd)}   →  aproveitamento ${fmt(u*100,1)} %`, ok:u<=1});
      resumo.push([`${nome} — compressão`, `N_sd = ${kn(N)}`, `N_c,Rd = ${kn(nc.NcRd)}`, `${fmt(u*100,1)} %`, sit(u<=1)]);
    }
    if(v.trac){
      const {b, N, u} = v.trac;
      passos.push({id:"T"+k, t:`Verificação à tração — barra ${b.nome}`, f:"N_t,Rd = A·f_y/1,65 ≥ N_sd",
        s:`N_t,Rd = ${fmt(p.A,2)} × ${fmt(fy,2)} / 1,65     N_sd = ${kn(N)}`,
        r:`N_t,Rd = ${kn(v.NtRd)}   →  aproveitamento ${fmt(u*100,1)} %`, ok:u<=1,
        n:"Escoamento da seção bruta. A ruptura na seção líquida depende da ligação e deve ser verificada com ela."});
      resumo.push([`${nome} — tração`, `N_sd = ${kn(N)}`, `N_t,Rd = ${kn(v.NtRd)}`, `${fmt(u*100,1)} %`, sit(u<=1)]);
    }
    const e = [[v.esbC, 200], [v.esbT, 300]].filter(([x])=>x).map(([x,lim])=>({nome:x.b.nome, lam:x.lam, lim}));
    const uE = Math.max(...e.map(x=>x.lam/x.lim));
    passos.push({id:"E"+k, t:"Esbeltez", f:"λ = maior entre L_x/r_x e L_y/r_y", s:"barras comprimidas: 200; barras só tracionadas: 300",
      r:e.map(x=>`${x.nome}: ${fmt(x.lam,1)} (limite ${x.lim})`).join("   ·   "), ok:v.okEsb});
    resumo.push([`${nome} — esbeltez`, e.map(x=>fmt(x.lam,1)).join(" ; "), e.map(x=>x.lim).join(" ; "), `${fmt(uE*100,1)} %`, sit(v.okEsb)]);
    secoes.push({titulo:`${nome} — ${p.bitola}`, passos});
    saidas.push([nome, `Perfil ${p.bitola}`, [v.comp && `−${kn(v.comp.N)}`, v.trac && `+${kn(v.trac.N)}`].filter(Boolean).join(" / ") || "0", `Seção ${secoes.length}`]);
  });

  secoes.push({titulo:"Flecha no meio do vão", passos:[
    {id:"fl", t:"Princípio dos trabalhos virtuais", f:"δ = Σ N·n·L/(E·A)",
     s:"n = esforço em cada barra para uma carga unitária no nó central do banzo inferior",
     r:`δ = ${fmt(Math.abs(r.f1),3)} cm para baixo` + (es.N2 ? `     ${fmt(Math.abs(r.f2),3)} cm ${r.f2 < 0 ? "para cima" : "para baixo"} na sucção` : "")
       + (ent.limite ? `     δ_lim = L/${ent.limite} = ${fmt(r.flechaLimCm,3)} cm` : ""),
     ok: ent.limite ? r.okFlecha : undefined, n:"Com a carga total informada mais o peso próprio, sem descontar contraflecha."},
  ]});
  if(ent.limite) resumo.push(["Flecha", `δ = ${fmt(r.flechaCm,3)} cm`, `δ_lim = ${fmt(r.flechaLimCm,3)} cm (L/${ent.limite})`, `${fmt(r.flechaCm/r.flechaLimCm*100,1)} %`, sit(r.okFlecha)]);
  if(!r.okLargura) resumo.push(["Largura das barras internas", "maior que a do banzo", "até a largura do banzo", "—", "NÃO ATENDE"]);

  const numeros = numerarPassos(secoes);
  saidas.push(["R", "Reação por apoio", `${kn(r.R1)}${es.N2 ? ` / ${kn(r.R2)}` : ""}`, `Passo ${numeros.R}`],
    ["δ", "Flecha máxima", `${fmt(r.flechaCm,3)} cm`, `Passo ${numeros.fl}`],
    ["G", "Aço nas barras", `${fmt(r.massaTotal,0)} kg = ${fmt(r.perfil.massa,1)} kg/m de vão`, `Passo ${numeros.pp}`]);

  const metade = g.barras.map((b,i)=>({b,i})).filter(({b})=> (g.nos[b.i].x+g.nos[b.j].x)/2 <= ent.L/2 + 1e-9);
  return {
    modo:"trelica", titulo:"Memorial de cálculo — treliça plana biapoiada", perfil:r.perfil, rotuloPerfil:"Estrutura",
    tituloProps:"Perfis de cada grupo de barras", fonte:FAMILIAS[ent.familia].fonte,
    subtitulo:`NBR 8800:2008 · L = ${fmt(ent.L,2)} m · H = ${fmt(ent.H,2)} m · ${g.N} painéis · ${FAMILIAS[ent.familia].nome}`,
    entradas, constantes, props, resumo, secoes, saidas, ok:r.ok,
    tabelas:[{titulo:"Esforços nas barras (metade esquerda; a direita é simétrica)",
      cab:["Barra","Grupo","Comprimento", "N para baixo", ...(es.N2 ? ["N na sucção"] : [])],
      linhas: metade.map(({b,i})=>[b.nome, GRUPOS_TRELICA[b.g], `${fmt(b.L,2)} m`, `${fmtSinal(es.N1[i]*KN_PER_TF,2)} kN`, ...(es.N2 ? [`${fmtSinal(es.N2[i]*KN_PER_TF,2)} kN`] : [])]),
      classes:["sym","","val","val","val"], larguras: es.N2 ? [1100,2738,1800,2000,2000] : [1300,3238,2300,2800]}],
    conclusao: r.ok ? "A treliça atende às verificações de tração, compressão, esbeltez e flecha para os dados informados. Ligações, ruptura na seção líquida e estabilidade do conjunto devem ser verificadas à parte."
      : "A treliça NÃO atende a todas as verificações para os dados informados.",
    legendaDiagrama:`Treliça ${TIPOS_TRELICA[ent.tipo]} — cargas nos nós, reações e esforço normal em cada barra (kN)`,
  };
}

/* ---------------- tela ---------------- */
function avisosTrelica(r){
  const av = [];
  if(!r.okFlecha) av.push("A flecha passa do limite com estes banzos. Aumente a altura da treliça ou volte os banzos para automático.");
  if(!r.okLargura) av.push("Há diagonal ou montante mais largo que o banzo: a ligação soldada direta fica inviável.");
  if(r.angs.some(x=> x < 30 || x > 60)) av.push(`Há diagonais com inclinação entre ${fmt(Math.min(...r.angs),0)}° e ${fmt(Math.max(...r.angs),0)}°. O ideal é de 30° a 60°: ajuste a altura ou o número de painéis.`);
  if(r.R2 != null && r.R2 < 0) av.push(`A sucção levanta a treliça: ancore cada apoio para ${fmt(-r.R2*KN_PER_TF,1)} kN.`);
  av.push("Cargas só nos nós. Ligações entre barras, ruptura na seção líquida e estabilidade do conjunto não são verificadas.");
  return av;
}

function renderTrelica(r){
  els.moreBtn.hidden = true;
  if(r.falha){
    currentResults = []; sincronizarSelecao();
    els.resMeta.textContent = "";
    els.cards.innerHTML = `<div class="empty"><h3>Nenhum perfil atende</h3>
      <p>Nenhum dos ${FAMILIAS[r.ent.familia].nome} da base atende para este grupo: ${GRUPOS_TRELICA[r.falha].toLowerCase()}.</p>
      <ul><li>Aumente a altura da treliça, ou</li><li>Reduza a distância entre travamentos laterais, ou</li><li>Reduza a carga ou use outro tipo de perfil.</li></ul></div>`;
    return;
  }
  currentResults = [r];
  els.resMeta.textContent = `${fmt(r.massaTotal,0)} kg de aço nas barras (${fmt(r.perfil.massa,1)} kg/m de vão)`;
  const pill = ok=> `<span class="pill ${ok?'ok':'fail'}">${ok?'OK':'Falha'}</span>`;
  const cartao = (cls, nome, sub, corpo)=> `<div class="card ${cls}"><div class="card-top"><div class="card-name"><h3 class="bitola">${nome}</h3><span class="massa">${sub}</span></div>
      <button class="card-min-btn" type="button" title="Minimizar este perfil" aria-label="Minimizar este perfil" aria-expanded="true">⌄</button></div>${corpo}</div>`;
  const geral = `<div class="checks"><div class="check"><div class="label">Flecha</div><div class="value">${fmt(r.flechaCm)}${r.flechaLimCm ? ` / ${fmt(r.flechaLimCm)}` : ""} cm</div>${r.flechaLimCm ? pill(r.okFlecha) : ""}</div>
      <div class="check"><div class="label">Reação por apoio</div><div class="value">${fmtNeg(r.R1*KN_PER_TF,1)} kN</div>${r.R2 != null ? `<div class="sub">sucção: ${fmtNeg(r.R2*KN_PER_TF,1)} kN</div>` : ""}</div></div>
      ${avisosTrelica(r).map(t=>`<div class="flt-note"><span aria-hidden="true">⚠</span><span>${t}</span></div>`).join("")}`;
  const grupos = r.grupos.map(k=>{
    const v = r.ver[k], p = v.perfil, c = v.comp, t = v.trac;
    const ops = `<option value="">Automático (mais leve)</option>` + r.opcoes[k].map(o=>
      `<option value="${o.bitola}"${r.fixos[k] === o ? " selected" : ""}>${o.bitola} — ${fmt(o.massa,1)} kg/m</option>`).join("");
    return cartao("", GRUPOS_TRELICA[k], `${p.bitola} · ${fmt(p.massa,1)} kg/m`, `
      <div class="profile-fig">${buildProfileSvg(p)}</div>
      <div class="checks">
        ${c ? `<div class="check"><div class="label">Compressão</div><div class="value">${fmt(c.N*KN_PER_TF,1)} / ${fmt(c.nc.NcRd*KN_PER_TF,1)} kN</div><div class="sub">barra ${c.b.nome} (χ=${fmt(c.nc.chi,3)})</div>${pill(c.u<=1)}</div>` : ""}
        ${t ? `<div class="check"><div class="label">Tração</div><div class="value">${fmt(t.N*KN_PER_TF,1)} / ${fmt(v.NtRd*KN_PER_TF,1)} kN</div><div class="sub">barra ${t.b.nome}</div>${pill(t.u<=1)}</div>` : ""}
        <div class="check"><div class="label">Esbeltez</div><div class="value">${[[v.esbC,200],[v.esbT,300]].filter(([x])=>x).map(([x,l])=>`${fmt(x.lam,0)} / ${l}`).join(" · ")}</div>${pill(v.okEsb)}</div>
      </div>
      <div class="field tre-escolha"><label for="tre_${k}">Perfil deste grupo</label><select id="tre_${k}" data-grupo="${k}">${ops}</select></div>`);
  }).join("");
  els.cards.innerHTML = cartao("best", r.perfil.bitola, `${fmt(r.massaTotal,0)} kg`, geral) + grupos +
    `<div class="card"><details class="memorial" data-midx="0" open><summary>Ver memorial de cálculo completo — entradas, passo a passo e saídas</summary>
      <div class="memorial-body">${renderModeloHtml(modeloTrelica(r), 0)}</div></details></div>`;
  refreshDownloadButtons();
  sincronizarSelecao();
}
