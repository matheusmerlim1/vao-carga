/* ================= TUBOS ESTRUTURAIS =================
   Seções quadradas, retangulares e circulares. As propriedades são calculadas a partir das
   dimensões nominais, com a espessura de cálculo 0,93·t (tubo com costura) e, nos tubos
   quadrados e retangulares, raio externo do canto igual a 2·t.
   Unidades como no resto da página: mm nas dimensões, cm nas propriedades, tf e cm nas contas.
   Carregado antes de script.js: as constantes E, CAL etc. só são lidas na hora do cálculo. */

// [altura, largura, [espessuras]] em mm
const TUBOS_RET = [
  [40,40,[2,2.65,3]], [50,50,[2,2.65,3,3.75]], [60,60,[2,2.65,3,3.75,4.75]], [70,70,[2.65,3,3.75,4.75]],
  [80,80,[2.65,3,3.75,4.75,6.3]], [90,90,[3,3.75,4.75,6.3]], [100,100,[3,3.75,4.75,6.3,8]],
  [120,120,[3.75,4.75,6.3,8]], [150,150,[4.75,6.3,8,9.5]], [180,180,[6.3,8,9.5]],
  [200,200,[6.3,8,9.5,12.5]], [250,250,[6.3,8,9.5,12.5]], [300,300,[8,9.5,12.5]],
  [60,40,[2,2.65,3]], [80,40,[2,2.65,3,3.75]], [100,50,[2.65,3,3.75,4.75]], [100,60,[3,3.75,4.75]],
  [120,60,[3,3.75,4.75,6.3]], [120,80,[3,3.75,4.75,6.3]], [150,50,[3,3.75,4.75]], [150,100,[3.75,4.75,6.3,8]],
  [200,100,[4.75,6.3,8,9.5]], [200,150,[6.3,8,9.5]], [250,100,[6.3,8,9.5]], [250,150,[6.3,8,9.5]],
  [300,100,[6.3,8,9.5]], [300,150,[8,9.5,12.5]], [300,200,[8,9.5,12.5]], [350,250,[9.5,12.5]], [400,200,[9.5,12.5]],
];
const TUBOS_CIRC = [
  [42.4,[2.65,3]], [48.3,[2.65,3,3.75]], [60.3,[2.65,3,3.75,4.75]], [73,[3,3.75,4.75]], [88.9,[3,3.75,4.75,6.3]],
  [101.6,[3,3.75,4.75,6.3]], [114.3,[3.75,4.75,6.3,8]], [141.3,[4.75,6.3,8]], [168.3,[4.75,6.3,8,9.5]],
  [219.1,[6.3,8,9.5,12.5]], [273,[6.3,8,9.5,12.5]], [323.8,[6.3,8,9.5,12.5]], [355.6,[8,9.5,12.5]], [406.4,[9.5,12.5]],
];
const ACOS_TUBO = {
  B:{nome:"ASTM A500 Gr. B", ret:315, circ:290},
  C:{nome:"ASTM A500 Gr. C", ret:345, circ:315},
};
const T_CALC = 0.93;

// retângulo cheio h×b com cantos de raio r (cm): área, inércias e módulo plástico
function retanguloArredondado(h, b, r){
  const q = Math.PI*r*r/4, cg = 4*r/(3*Math.PI), iq = r**4*(Math.PI/16 - 4/(9*Math.PI));
  const inercia = (a, l)=>       // a = altura na direção da flexão, l = largura
    l*a**3/12 - 4*(r**4/12 + r*r*(a/2-r/2)**2) + 4*(iq + q*(a/2-r+cg)**2);
  const plastico = (a, l)=> l*a*a/4 - 4*(r*r*(a/2-r/2)) + 4*q*(a/2-r+cg);
  return {A:b*h - (4-Math.PI)*r*r, Ix:inercia(h,b), Iy:inercia(b,h), Zx:plastico(h,b), Zy:plastico(b,h)};
}
function rotuloMm(v){ return String(v).replace(".", ","); }

function tuboRetangular(h, b, tn){
  const t = tn*T_CALC, H = h/10, B = b/10, T = t/10;
  const secao = esp=>{
    const e = retanguloArredondado(H, B, 2*esp), i = retanguloArredondado(H-2*esp, B-2*esp, esp);
    const s = {}; Object.keys(e).forEach(k=> s[k] = e[k]-i[k]); return s;
  };
  const s = secao(T), rm = 1.5*T;
  const Am = (B-T)*(H-T) - rm*rm*(4-Math.PI), per = 2*((B-T)+(H-T)) - 2*rm*(4-Math.PI);
  return {tubo:"ret", bitola:`${h===b ? "TQ" : "TR"} ${h} x ${b} x ${rotuloMm(tn)}`, d:h, bf:b, tn, t,
    ...s, Wx:s.Ix/(H/2), Wy:s.Iy/(B/2), rx:Math.sqrt(s.Ix/s.A), ry:Math.sqrt(s.Iy/s.A),
    J:4*Am*Am*T/per, massa:secao(tn/10).A*0.785};
}
function tuboCircular(D, tn){
  const t = tn*T_CALC, De = D/10, Di = De - 2*t/10, Dn = De - 2*tn/10;
  const A = Math.PI*(De*De-Di*Di)/4, I = Math.PI*(De**4-Di**4)/64, Z = (De**3-Di**3)/6, r = Math.sqrt(I/A);
  return {tubo:"circ", bitola:`TC ${rotuloMm(D)} x ${rotuloMm(tn)}`, d:D, bf:D, tn, t, A, Ix:I, Iy:I, Zx:Z, Zy:Z,
    Wx:I/(De/2), Wy:I/(De/2), rx:r, ry:r, J:2*I, massa:Math.PI*(De*De-Dn*Dn)/4*0.785};
}
const TUBOS = [
  ...TUBOS_RET.flatMap(([h,b,ts])=> ts.map(t=>tuboRetangular(h,b,t))),
  ...TUBOS_CIRC.flatMap(([D,ts])=> ts.map(t=>tuboCircular(D,t))),
];

let acoTubo = "B";
function definirAcoTubo(codigo){
  acoTubo = codigo;
  TUBOS.forEach(p=>{ p.fy = ACOS_TUBO[codigo][p.tubo]/100; });   // tf/cm², mesma conversão dos W/HP
}
definirAcoTubo("B");

const FONTE_TUBO = "propriedades calculadas a partir das dimensões nominais, com espessura de cálculo 0,93·t";
const FAMILIAS = {
  w:   {nome:"perfis W/HP", fonte:"Tabela de Vãos e Cargas GERDAU, 5ª ed. 2018", lista:()=>PERFIS},
  ret: {nome:"tubos quadrados e retangulares", fonte:FONTE_TUBO, lista:()=>TUBOS.filter(p=>p.tubo==="ret")},
  tq:  {nome:"tubos quadrados", fonte:FONTE_TUBO, lista:()=>TUBOS.filter(p=>p.tubo==="ret" && p.d===p.bf)},
  tr:  {nome:"tubos retangulares", fonte:FONTE_TUBO, lista:()=>TUBOS.filter(p=>p.tubo==="ret" && p.d!==p.bf)},
  circ:{nome:"tubos circulares", fonte:FONTE_TUBO, lista:()=>TUBOS.filter(p=>p.tubo==="circ")},
};
function familiaDe(p){ return FAMILIAS[p.tubo || "w"]; }
function fyDe(p){ return p.fy || FY; }

/* ---------------- flexão (Anexo G) ---------------- */
function mrdTubo(p, LbCm){
  const fy = p.fy, e = Math.sqrt(E/fy), Mpl = fy*p.Zx, My = fy*p.Wx;
  const interp = (l, lp, lr, Mr)=> Mpl - (Mpl-Mr)*(l-lp)/(lr-lp);
  let det;
  if(p.tubo === "circ"){
    const lam = p.d/p.t, lamP = 0.07*E/fy, lamR = 0.31*E/fy;
    const Mloc = lam <= lamP ? Mpl : lam <= lamR ? Math.min(Mpl, (0.021*E/lam + fy)*p.Wx) : 0.33*E/lam*p.Wx;
    det = {lam, lamP, lamR, Mloc, Mflt:Mpl, Mfla:Mpl};
  } else {
    const lam = (p.bf-3*p.t)/p.t, lamP = 1.12*e, lamR = 1.40*e;
    let Mloc = Mpl;
    if(lam > lamR){
      const T = p.t/10, plano = (p.bf-3*p.t)/10, perda = plano - Math.min(plano, 1.92*T*e*(1-0.38/lam*e));
      const Wef = (p.Ix - 2*perda*T*((p.d-p.t)/20)**2)/(p.d/20);
      Mloc = Wef*Wef*fy/p.Wx;
    } else if(lam > lamP) Mloc = interp(lam, lamP, lamR, My);
    const lamA = (p.d-3*p.t)/p.t, lamAp = 2.42*e, lamAr = 5.70*e;
    const Mfla = lamA <= lamAp ? Mpl : interp(lamA, lamAp, lamAr, My);
    // FLT só existe com flexão em torno do eixo de maior inércia
    const raiz = Math.sqrt(p.J*p.A), Mr = 0.7*fy*p.Wx;
    const lamT = LbCm/p.ry, lamTp = 0.13*E*raiz/Mpl, lamTr = 2*E*raiz/Mr;
    const Mflt = p.d <= p.bf || lamT <= lamTp ? Mpl : lamT <= lamTr ? interp(lamT, lamTp, lamTr, Mr) : 2*E*raiz/lamT;
    det = {lam, lamP, lamR, Mloc, lamA, lamAp, lamAr, Mfla, lamT, lamTp, lamTr, Mflt};
  }
  const Mn = Math.min(Mpl, det.Mloc, det.Mfla, det.Mflt, 1.5*My);
  const governa = Mn === Mpl ? "plastificação total da seção" : Mn === det.Mloc ? "flambagem local da parede comprimida"
    : Mn === det.Mfla ? "flambagem local da alma" : Mn === det.Mflt ? "flambagem lateral com torção" : "limite 1,5·W·f_y";
  return {...det, Mpl:Mpl/100, Mloc:det.Mloc/100, Mfla:det.Mfla/100, Mflt:det.Mflt/100,
    Mn:Mn/100, governa, Mrd:Mn/100/CAL};
}

/* ---------------- cortante (5.4.3) ---------------- */
function vrdTubo(p){
  const fy = p.fy;
  if(p.tubo === "circ"){
    const lam = p.d/p.t, tau = Math.min(0.6*fy, 0.78*E/lam**1.5), Aw = p.A/2;
    return {Aw, lam, tau, Vrd:tau*Aw/CAL};
  }
  const hw = p.d-3*p.t, lam = hw/p.t, Aw = 2*hw*p.t/100;
  const lamP = 1.10*Math.sqrt(5*E/fy), lamR = 1.37*Math.sqrt(5*E/fy);
  const tau = 0.6*fy*(lam <= lamP ? 1 : lam <= lamR ? lamP/lam : 1.24*(lamP/lam)**2);
  return {Aw, lam, tau, Vrd:tau*Aw/CAL};
}

/* ---------------- flambagem local na compressão (Anexo F) ---------------- */
function qTubo(p){
  const fy = p.fy, e = Math.sqrt(E/fy);
  if(p.tubo === "circ"){
    const lam = p.d/p.t, lamR = 0.11*E/fy;
    const Q = lam <= lamR ? 1 : 0.038*E/(fy*lam) + 2/3;
    return {lam, lamR, Qa:Q, Aef:Q*p.A};
  }
  const lamR = 1.40*e, T = p.t/10;
  let Aef = p.A, lam = 0;
  [p.bf, p.d].forEach(lado=>{
    const plano = (lado-3*p.t)/10, l = plano/T;
    lam = Math.max(lam, l);
    if(l > lamR) Aef -= 2*(plano - Math.min(plano, 1.92*T*e*(1-0.38/l*e)))*T;
  });
  return {lam, lamR, Qa:Aef/p.A, Aef};
}

/* ---------------- trechos do memorial ---------------- */
function constantesTubo(p){
  return [
    ["f_y", "Resistência ao escoamento do aço", `${fmt(p.fy,2)} tf/cm² = ${fmt(p.fy*100,0)} MPa`, `${ACOS_TUBO[acoTubo].nome}, tubo ${p.tubo==="circ" ? "circular" : "quadrado/retangular"}`],
    ["t", "Espessura de cálculo da parede", "0,93 · t nominal", "adotado para tubo com costura (critério do AISC 360, B4.2)"],
  ];
}
function propsTubo(p){
  const circ = p.tubo === "circ";
  return [
    ...(circ ? [["D", "Diâmetro externo", `${fmt(p.d,1)} mm`]]
      : [["h", "Altura externa", `${fmt(p.d,0)} mm`], ["b", "Largura externa", `${fmt(p.bf,0)} mm`]]),
    ["t_nom", "Espessura nominal da parede", `${fmt(p.tn,2)} mm`],
    ["t", "Espessura de cálculo", `${fmt(p.t,2)} mm`],
    ["A", "Área da seção", `${fmt(p.A,2)} cm²`],
    ["I_x", "Momento de inércia — x-x", `${fmt(p.Ix,1)} cm⁴`],
    ["W_x", "Módulo elástico — x-x", `${fmt(p.Wx,1)} cm³`],
    ["Z_x", "Módulo plástico — x-x", `${fmt(p.Zx,1)} cm³`],
    ["r_x", "Raio de giração — x-x", `${fmt(p.rx,2)} cm`],
    ["I_y", "Momento de inércia — y-y", `${fmt(p.Iy,1)} cm⁴`],
    ["r_y", "Raio de giração — y-y", `${fmt(p.ry,2)} cm`],
    ["J", "Constante de torção", `${fmt(p.J,1)} cm⁴`],
    ["massa", "Massa linear (espessura nominal)", `${fmt(p.massa,1)} kg/m`],
  ];
}
function passosFlexaoTubo(r){
  const p = r.perfil, m = r.mrdDet;
  const passos = [
    {id:"Mpl", t:"Momento de plastificação", f:"M_pl = f_y · Z_x",
     s:`M_pl = ${fmt(p.fy,2)} × ${fmt(p.Zx,1)} / 100`, r:`M_pl = ${fmt(m.Mpl,3)} tf·m`},
  ];
  if(p.tubo === "circ"){
    passos.push({id:"Mloc", t:"Flambagem local da parede",
      f:"λ = D/t      λ_p = 0,07·E/f_y      λ_r = 0,31·E/f_y",
      s:`λ = ${fmt(p.d,1)}/${fmt(p.t,2)} = ${fmt(m.lam,1)}     λ_p = ${fmt(m.lamP,1)}     λ_r = ${fmt(m.lamR,1)}`,
      r:`M_n = ${fmt(m.Mloc,3)} tf·m ${m.lam<=m.lamP ? "(seção compacta, sem redução)" : "(reduzido)"}`,
      n:"Entre λ_p e λ_r: M_n = (0,021·E/λ + f_y)·W. Tubo circular não sofre flambagem lateral com torção."});
  } else {
    passos.push(
      {id:"Mloc", t:"Flambagem local da mesa comprimida",
       f:"λ = (b − 3t)/t      λ_p = 1,12·√(E/f_y)      λ_r = 1,40·√(E/f_y)",
       s:`λ = ${fmt(m.lam,1)}     λ_p = ${fmt(m.lamP,1)}     λ_r = ${fmt(m.lamR,1)}`,
       r:`M_n,FLM = ${fmt(m.Mloc,3)} tf·m ${m.lam<=m.lamP ? "(sem redução)" : "(reduzido)"}`,
       n:"Entre λ_p e λ_r o momento cai em linha reta de M_pl até f_y·W. Acima de λ_r usa-se o módulo da seção efetiva."},
      {id:"Mfla", t:"Flambagem local da alma",
       f:"λ = (h − 3t)/t      λ_p = 2,42·√(E/f_y)",
       s:`λ = ${fmt(m.lamA,1)}     λ_p = ${fmt(m.lamAp,1)}`,
       r:`M_n,FLA = ${fmt(m.Mfla,3)} tf·m ${m.lamA<=m.lamAp ? "(sem redução)" : "(reduzido)"}`},
      {id:"Mflt", t:"Flambagem lateral com torção (FLT)",
       f:"λ = L_b/r_y      λ_p = 0,13·E·√(J·A)/M_pl      λ_r = 2·E·√(J·A)/(0,7·f_y·W_x)",
       s:`λ = ${fmt(r.LbM*100,0)}/${fmt(p.ry,2)} = ${fmt(m.lamT,1)}     λ_p = ${fmt(m.lamTp,1)}     λ_r = ${fmt(m.lamTr,1)}`,
       r:`M_n,FLT = ${fmt(m.Mflt,3)} tf·m ${p.d<=p.bf ? "(não se aplica: h ≤ b)" : m.lamT<=m.lamTp ? "(sem redução)" : "(reduzido)"}`,
       n:"Calculada com C_b = 1, a favor da segurança. Por ser fechada, a seção é muito rígida à torção e perde pouca resistência por FLT."});
  }
  passos.push(
    {id:"Mrd", t:"Momento fletor resistente", f:"M_rd = mín(M_n) / 1,65",
     s:`M_rd = ${fmt(m.Mn,3)} / 1,65`, r:`M_rd = ${fmt(m.Mrd,3)} tf·m = ${fmt(m.Mrd*KN_PER_TF,2)} kN·m   →  governa: ${m.governa}`,
     n:"1,65 = 1,10 (resistência do aço) × 1,50 (majoração das cargas): as cargas são informadas sem majorar."});
  return passos;
}
function passosCortanteTubo(r){
  const p = r.perfil, v = r.vrdDet, circ = p.tubo === "circ";
  return [
    {id:"Aw", t:"Área que resiste ao cortante", f: circ ? "A_w = A / 2" : "A_w = 2 · (h − 3t) · t",
     s: circ ? `A_w = ${fmt(p.A,2)} / 2` : `A_w = 2 × ${fmt(p.d-3*p.t,1)} × ${fmt(p.t,2)} / 100`, r:`A_w = ${fmt(v.Aw,2)} cm²`},
    {id:"Vrd", t:"Força cortante resistente",
     f: circ ? "V_rd = τ·A_w/1,65      τ = mín(0,60·f_y ; 0,78·E/(D/t)^1,5)" : "V_rd = τ·A_w/1,65      τ = 0,60·f_y, reduzida se (h − 3t)/t > 1,10·√(5·E/f_y)",
     s:`V_rd = ${fmt(v.tau,3)} × ${fmt(v.Aw,2)} / 1,65`, r:`V_rd = ${fmt(v.Vrd,3)} tf = ${fmt(v.Vrd*KN_PER_TF,2)} kN`},
  ];
}
function passosQTubo(p, qa){
  return [{id:"Q", t:"Flambagem local das paredes — Q",
    f: p.tubo === "circ" ? "λ = D/t      λ_r = 0,11·E/f_y" : "λ = maior (lado − 3t)/t      λ_r = 1,40·√(E/f_y)",
    s:`λ = ${fmt(qa.lam,1)}     λ_r = ${fmt(qa.lamR,1)}`,
    r:`Q = ${fmt(qa.Qa,3)} ${qa.Qa > 0.9999 ? "(parede não esbelta)" : `(área efetiva ${fmt(qa.Aef,2)} de ${fmt(p.A,2)} cm²)`}`}];
}

/* ---------------- desenho da seção ---------------- */
function buildTuboSvg(p){
  const k = 190/Math.max(p.d, p.bf), h = p.d*k, b = p.bf*k, t = p.tn*k;
  const x0 = 70, y0 = 26, xC = x0+b/2, yC = y0+h/2;
  let s = "";
  if(p.tubo === "circ"){
    s += `<circle class="ps-steel" cx="${xC}" cy="${yC}" r="${h/2}"/><circle class="ps-vazio" cx="${xC}" cy="${yC}" r="${h/2-t}"/>`;
    s += dimH(y0+h+26, x0, x0+b, `D = ${rotuloMm(p.d)} mm`);
  } else {
    s += `<rect class="ps-steel" x="${x0}" y="${y0}" width="${b}" height="${h}" rx="${2*t}"/>`;
    s += `<rect class="ps-vazio" x="${x0+t}" y="${y0+t}" width="${b-2*t}" height="${h-2*t}" rx="${t}"/>`;
    s += dimV(x0+b+42, y0, y0+h, `h = ${p.d} mm`) + dimH(y0+h+26, x0, x0+b, `b = ${p.bf} mm`);
  }
  s += `<line class="ps-axis" x1="${x0-14}" y1="${yC}" x2="${x0+b+14}" y2="${yC}" stroke-dasharray="5,3"/>`;
  s += `<line class="ps-axis" x1="${xC}" y1="${y0-10}" x2="${xC}" y2="${y0+h+8}" stroke-dasharray="5,3"/>`;
  s += `<text class="ps-axis-label" x="${x0-18}" y="${yC+4}" text-anchor="end">X</text><text class="ps-axis-label" x="${xC}" y="${y0-13}" text-anchor="middle">Y</text>`;
  s += `<text class="ps-dim-label" x="${xC}" y="${yC-8}" text-anchor="middle">t = ${rotuloMm(p.tn)}</text>`;
  return `<svg viewBox="0 0 ${b+140} ${h+62}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Seção do tubo ${p.bitola}, medidas em mm">${s}</svg>`;
}
