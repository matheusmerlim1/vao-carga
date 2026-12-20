/* ================= PERFIS U, CANTONEIRAS E CHAPAS =================
   Usados nas barras da treliça. U: série em polegadas da NBR 15980 (mesmas seções do canal
   americano ASTM A6). Cantoneiras de abas iguais: propriedades calculadas pela geometria,
   sem os raios de laminação. Na cantoneira dupla as abas ficam afastadas pela chapa de nó.
   Unidades: mm nas dimensões, cm nas propriedades, tf e cm nas contas. */

// alturaxlb/pé (pol.): A, d, tw, bf, tf, Ix, Sx, rx, Zx, Iy, Sy, ry, x̄, Cw
const U_RAW = [
  [4.1, 1.20, 3,.170,1.41,.273, 1.65,1.10,1.18,1.32, .191,.196,.398,.437, .307],
  [5,   1.47, 3,.258,1.50,.273, 1.85,1.23,1.12,1.52, .241,.228,.405,.439, .379],
  [6,   1.76, 3,.356,1.60,.273, 2.07,1.38,1.09,1.74, .300,.263,.413,.455, .462],
  [5.4, 1.58, 4,.184,1.58,.296, 3.85,1.92,1.56,2.29, .312,.277,.444,.457, .921],
  [7.25,2.13, 4,.321,1.72,.296, 4.58,2.29,1.47,2.84, .425,.337,.447,.459, 1.24],
  [8.2, 2.39, 6,.200,1.92,.343, 13.1,4.35,2.34,5.16, .687,.488,.536,.512, 4.70],
  [10.5,3.07, 6,.314,2.03,.343, 15.1,5.04,2.22,6.18, .860,.561,.529,.500, 5.91],
  [13,  3.82, 6,.437,2.16,.343, 17.3,5.78,2.13,7.29, 1.05,.638,.524,.514, 7.19],
  [11.5,3.37, 8,.220,2.26,.390, 32.5,8.14,3.11,9.63, 1.31,.775,.623,.572, 16.5],
  [13.75,4.03,8,.303,2.34,.390, 36.1,9.02,2.99,11.0, 1.52,.848,.613,.554, 19.2],
  [18.75,5.51,8,.487,2.53,.390, 43.9,11.0,2.82,13.9, 1.97,1.01,.598,.565, 25.1],
  [15.3,4.48,10,.240,2.60,.436, 67.3,13.5,3.87,15.9, 2.27,1.15,.711,.634, 45.5],
  [20,  5.87,10,.379,2.74,.436, 78.9,15.8,3.66,19.4, 2.80,1.31,.690,.606, 56.9],
  [25,  7.35,10,.526,2.89,.436, 91.1,18.2,3.52,23.1, 3.34,1.47,.675,.617, 68.3],
  [20.7,6.08,12,.282,2.94,.501, 129, 21.5,4.61,25.6, 3.86,1.72,.797,.698, 112],
  [25,  7.34,12,.387,3.05,.501, 144, 24.0,4.43,29.4, 4.45,1.87,.779,.674, 130],
  [30,  8.81,12,.510,3.17,.501, 162, 27.0,4.29,33.8, 5.12,2.05,.762,.674, 151],
];
// [aba, [espessuras]] em mm
const L_RAW = [
  [25.4,[3.17,4.76]], [31.75,[3.17,4.76]], [38.1,[3.17,4.76,6.35]], [44.45,[3.17,4.76,6.35]],
  [50.8,[3.17,4.76,6.35,7.94,9.53]], [63.5,[4.76,6.35,7.94,9.53]], [76.2,[4.76,6.35,7.94,9.53,12.7]],
  [88.9,[6.35,7.94,9.53]], [101.6,[6.35,7.94,9.53,12.7]], [127,[7.94,9.53,12.7,15.87]], [152.4,[9.53,12.7,15.87]],
];
let vao2L = 8;                             // afastamento das cantoneiras duplas, mm (editável na tela)
const G_ACO = 770;                         // tf/cm²
const ACOS_ABERTO = {
  A36:{nome:"ASTM A36 (MR 250)", fy:2.50, fu:4.00},
  G50:{nome:"ASTM A572 Gr. 50", fy:3.45, fu:4.50},
};

// medida em polegadas, com fração até 1/16: 3.17 mm vira 1/8"
function polegadas(mm){
  let n = Math.round(mm/25.4*16), d = 16;
  const i = Math.floor(n/16); n -= i*16;
  while(n && n%2 === 0){ n /= 2; d /= 2; }
  return `${[i || "", n ? `${n}/${d}` : ""].filter(Boolean).join(".")}"`;
}
function nomeCompleto(p){ return p.bitola + (p.pol ? ` (${p.pol})` : ""); }

// U de chapa dobrada (NBR 14762), pela linha média, com raio interno igual à espessura
function perfilUDobrado(dmm, bmm, tmm){
  const d = dmm/10, b = bmm/10, t = tmm/10, r = 1.5*t, arco = Math.PI/2*r, c = r*(1-2/Math.PI), alma = d-4*t, aba = b-2*t;
  const A = t*(alma + 2*arco + 2*aba), yAba = d/2-t/2, yArco = yAba-c, iArco = (Math.PI/4-2/Math.PI)*r**3;
  const xg = t*(alma*t/2 + 2*arco*(t/2+c) + 2*aba*(b+2*t)/2)/A;
  const Ix = t*(alma**3/12 + 2*(arco*yArco**2 + iArco) + 2*aba*(yAba**2 + t*t/12));
  const Iy = t*(alma*((t/2-xg)**2 + t*t/12) + 2*(arco*(t/2+c-xg)**2 + iArco) + 2*(aba**3/12 + aba*((b+2*t)/2-xg)**2));
  const bm = b-t/2, hm = d-t;
  return {aberto:"U", dobrado:true, gamaC:1.20, bitola:`U ${rotuloMm(dmm)} x ${rotuloMm(bmm)} x ${rotuloMm(tmm)} dobrado`,
    pol:`${polegadas(dmm)} x ${polegadas(bmm)} x ${polegadas(tmm)}`, massa:A*0.785, d:dmm, bf:bmm, tw:tmm, tf:tmm, A, Ix, Iy,
    Wx:Ix/(d/2), Wy:Iy/(b-xg), rx:Math.sqrt(Ix/A), ry:Math.sqrt(Iy/A), xg, J:A*t*t/3,
    Cw:t*bm**3*hm**2/12*(3*bm+2*hm)/(6*bm+hm), x0:3*bm*bm/(6*bm+hm) + xg - t/2};
}
function perfilU([lb, A, d, tw, bf, tf, Ix, Wx, rx, Zx, Iy, Wy, ry, xg, Cw]){
  const c = 2.54, massa = lb*1.48816, b = (bf-tw/2)*c, h = (d-tf)*c, T = tf*c, W = tw*c;
  const e = 3*b*b*T/(6*b*T + h*W);         // centro de cisalhamento, a partir do eixo da alma
  return {aberto:"U", bitola:`U ${rotuloMm(+(d*25.4).toFixed(1))} x ${rotuloMm(+massa.toFixed(1))}`, pol:`${d}" x ${rotuloMm(lb)} lb/pé`, massa,
    d:d*25.4, bf:bf*25.4, tw:tw*25.4, tf:tf*25.4, A:A*c**2, Ix:Ix*c**4, Wx:Wx*c**3, rx:rx*c, Zx:Zx*c**3,
    Iy:Iy*c**4, Wy:Wy*c**3, ry:ry*c, xg:xg*c, Cw:Cw*c**6, J:(2*bf*tf**3 + (d-tf)*tw**3)/3*c**4, x0:e + xg*c - W/2};
}
// dupla: false = simples, "T" = costas com costas, "U" = abas verticais por fora e horizontais para dentro
function cantoneira(bmm, tmm, dupla){
  const b = bmm/10, t = tmm/10, A1 = t*(2*b-t), xg = (b*b + b*t - t*t)/(2*(2*b-t));
  const I1 = (t*b**3 + (b-t)*t**3)/3 - A1*xg*xg;
  const Ixy = b*t*(t/2-xg)*(b/2-xg) + (b-t)*t*((b+t)/2-xg)*(t/2-xg);
  const J1 = (2*b-t)*t**3/3, r1 = Math.sqrt(I1/A1), rz = Math.sqrt((I1-Math.abs(Ixy))/A1);
  const base = {d:bmm, t:tmm, xg, rz, rx:r1, pol:`${polegadas(bmm)} x ${polegadas(tmm)}`};
  if(!dupla) return {...base, aberto:"L", bitola:`L ${rotuloMm(bmm)} x ${rotuloMm(tmm)}`, massa:A1*0.785, bf:bmm, A:A1, Ix:I1, Iy:I1, ry:r1, J:J1};
  // braço = distância do eixo y ao centro de cada cantoneira; x0 = do centro da seção ao de cisalhamento.
  // Formando U, x0 é o do U de mesma espessura e C_w = 0: menor resistência à torção que a real.
  const emU = dupla === "U", bw = b-t/2, hw = 2*b + vao2L/10 - t;
  const A = 2*A1, braco = emU ? b + vao2L/20 - xg : xg + vao2L/20, Iy = 2*(I1 + A1*braco**2);
  const x0 = xg - t/2 + (emU ? 3*bw*bw/(6*bw + hw) : 0);
  return {...base, aberto:"2L", emU, bitola:`2L${emU ? " em U" : ""} ${rotuloMm(bmm)} x ${rotuloMm(tmm)}`, massa:A*0.785, bf:2*bmm+vao2L, A, Ix:2*I1, Iy, ry:Math.sqrt(Iy/A), J:2*J1, Cw:0, x0};
}
// chapa (barra chata) em pé no plano da treliça: d = largura, t = espessura
function chapa(bmm, tmm){
  const b = bmm/10, t = tmm/10, A = b*t, Ix = t*b**3/12, Iy = b*t**3/12;
  return {aberto:"Ch", bitola:`CH ${rotuloMm(bmm)} x ${rotuloMm(tmm)}`, pol:`${polegadas(bmm)} x ${polegadas(tmm)}`, massa:A*0.785, d:bmm, bf:tmm, t:tmm, A, Ix, Iy,
    rx:b/Math.sqrt(12), ry:t/Math.sqrt(12), J:b*t**3/3*(1-0.63*t/b), Cw:0, x0:0};
}
const CHAPAS = [25.4,31.75,38.1,50.8,63.5,76.2,88.9,101.6,127,152.4].flatMap(b=>
  [4.76,6.35,7.94,9.53,12.7,15.87,19.05,22.22,25.4].filter(t=> t <= b/2).map(t=>chapa(b, t)));
const PERFIS_U = [perfilUDobrado(76.2, 38.1, 3.17), ...U_RAW.map(perfilU)];
const gerarCantoneiras = ()=> [false, "T", "U"].map(dupla=> L_RAW.flatMap(([b,ts])=> ts.map(t=>cantoneira(b, t, dupla))));
let CANTONEIRAS = gerarCantoneiras();

let acoAberto = "A36";
function definirAcoAberto(codigo){
  acoAberto = codigo;
  [...PERFIS_U, ...CANTONEIRAS.flat(), ...CHAPAS].forEach(p=>{ p.fy = ACOS_ABERTO[codigo].fy; p.fu = ACOS_ABERTO[codigo].fu; });
}
definirAcoAberto("A36");
function definirVao2L(mm){
  vao2L = Math.min(200, Math.max(0, mm || 0));
  CANTONEIRAS = gerarCantoneiras();
  definirAcoAberto(acoAberto);
}

FAMILIAS.U = {nome:"perfis U", fonte:"perfis U laminados da NBR 15980 (série em polegadas, ASTM A6) e U dobrado calculado pela geometria", lista:()=>PERFIS_U};
FAMILIAS.L = {nome:"cantoneiras simples", fonte:"cantoneiras calculadas pela geometria, sem os raios de laminação", lista:()=>CANTONEIRAS[0]};
FAMILIAS["2LU"] = {nome:"cantoneiras duplas formando U", fonte:FAMILIAS.L.fonte, lista:()=>CANTONEIRAS[2]};
FAMILIAS["2L"] = {nome:"cantoneiras duplas", fonte:FAMILIAS.L.fonte, lista:()=>CANTONEIRAS[1]};

FAMILIAS.Ch = {nome:"chapas", fonte:"chapas (barras chatas) calculadas pela geometria", lista:()=>CHAPAS};

/* ---------------- compressão ---------------- */
// Q_s das abas (Anexo F): grupo 3 nas cantoneiras, grupo 4 nas mesas do U; Q_a da alma do U
function qAberto(p){
  if(p.dobrado){
    // NBR 14762, larguras efetivas na tensão f_y: mesa com borda livre (k = 0,43) e alma apoiada (k = 4)
    const efetiva = (lam, k)=>{ const l = lam/(0.95*Math.sqrt(k*E/p.fy)); return l <= 0.673 ? 1 : (1-0.22/l)/l; };
    const mesa = p.bf/p.tf-2, alma = p.d/p.tw-4, T = p.tf/10;
    const Qa = 1 - T*T*(2*mesa*(1-efetiva(mesa, 0.43)) + alma*(1-efetiva(alma, 4)))/p.A;
    return {lam:mesa, lamA:alma, Qs:1, Qa, Q:Qa};
  }
  if(p.aberto === "Ch") return {Qs:1, Qa:1, Q:1};                 // a flambagem por torção já cobre a chapa fina
  const e = Math.sqrt(E/p.fy), u = p.aberto === "U", lam = u ? p.bf/p.tf : p.d/p.t;
  const [l1, l2] = u ? [0.56, 1.03] : [0.45, 0.91];
  const Qs = lam <= l1*e ? 1 : lam <= l2*e ? (u ? 1.415-0.74*lam/e : 1.340-0.76*lam/e) : (u ? 0.69 : 0.53)*E/(p.fy*lam*lam);
  let Qa = 1, lamA = 0;
  if(u){
    const h = p.d-2*p.tf; lamA = h/p.tw;
    if(lamA > 1.49*e) Qa = 1 - (h - Math.min(h, 1.92*p.tw*e*(1-0.34/lamA*e)))*p.tw/100/p.A;
  }
  return {lam, lamR:l1*e, Qs, Qa, lamA, Q:Qs*Qa};
}
function ncAberto(p, KLx, KLy){
  const q = qAberto(p), pi2E = Math.PI**2*E, det = {tipo:p.aberto};
  let Ne, eixo, esb;
  if(p.aberto === "L"){
    // E.1.4: cantoneira ligada por uma aba; o comprimento equivalente já cobre a excentricidade
    const l = Math.max(KLx, KLy)/p.rx;
    esb = l <= 80 ? 72+0.75*l : 32+1.25*l;
    Ne = pi2E*p.A/esb**2; eixo = "x₁, paralelo à aba ligada"; det.l = l;
  } else if(p.aberto === "Ch"){
    const Nex = pi2E*p.Ix/KLx**2, Ney = pi2E*p.Iy/KLy**2, Nez = G_ACO*p.J/(p.rx**2 + p.ry**2);
    Ne = Math.min(Nex, Ney, Nez); eixo = Ne === Nez ? "z-z, torção" : Ne === Ney ? "y-y, na espessura" : "x-x";
    esb = Math.max(KLx/p.rx, KLy/p.ry);
    Object.assign(det, {Nex, Ney, Nez});
  } else {
    const Nex = pi2E*p.Ix/KLx**2, Ney = pi2E*p.Iy/KLy**2, r02 = p.rx**2 + p.ry**2 + p.x0**2, KLz = Math.max(KLx, KLy);
    const Nez = (pi2E*p.Cw/KLz**2 + G_ACO*p.J)/r02, H = 1 - p.x0**2/r02;
    // a torção se combina com a flexão em torno do eixo de simetria: x no U, y na cantoneira dupla
    const u = p.aberto === "U", Ns = u ? Nex : Ney, No = u ? Ney : Nex;
    const Nft = (Ns+Nez)/(2*H)*(1 - Math.sqrt(1 - 4*Ns*Nez*H/(Ns+Nez)**2));
    Ne = Math.min(No, Nft); eixo = No <= Nft ? (u ? "y-y" : "x-x") : (u ? "x-x com torção" : "y-y com torção");
    esb = Math.max(KLx/p.rx, KLy/p.ry);
    Object.assign(det, {Nex, Ney, Nez, Nft, r0:Math.sqrt(r02), H});
  }
  const lambda0 = Math.sqrt(q.Q*p.A*p.fy/Ne), chi = lambda0 <= 1.5 ? 0.658**(lambda0**2) : 0.877/lambda0**2;
  const Nn = chi*q.Q*p.A*p.fy;
  return {qs:q, qa:q, Q:q.Q, Ne, eixoGovernante:eixo, esbeltezMax:esb, lambda0, chi, Nn, NcRd:Nn/CAL, det};
}
// Tração: escoamento da seção bruta e ruptura com o menor C_t aceito pela norma (5.2.5): 0,60 no U e na
// cantoneira, ligados só por parte da seção; 0,75 na chapa com solda nos dois lados. Ligação sem furos.
// No U dobrado valem os limites da NBR 14762: C_t = 0,50 e coeficiente 1,65.
function ctAberto(p){ return p.dobrado ? 0.50 : p.aberto === "Ch" ? 0.75 : 0.60; }
function gamaRuptura(p){ return p.dobrado ? 1.65 : 1.35; }
function ntAberto(p){ return Math.min(p.A*p.fy/1.10, ctAberto(p)*p.A*p.fu/gamaRuptura(p)); }

function passosNeAberto(p, nc){
  const d = nc.det, n2 = v=>fmt(v,2);
  if(d.tipo === "L") return [{t:"Comprimento equivalente da cantoneira simples",
    f: d.l <= 80 ? "KL/r = 72 + 0,75·L/r_x1   (L/r_x1 ≤ 80)" : "KL/r = 32 + 1,25·L/r_x1   (L/r_x1 > 80)",
    s:`L/r_x1 = ${fmt(d.l,1)}`, r:`KL/r = ${fmt(nc.esbeltezMax,1)}     N_e = π²·E·A/(KL/r)² = ${n2(nc.Ne)} tf`,
    n:"NBR 8800:2008, E.1.4: já considera a excentricidade. Vale para a mesma aba ligada nas duas pontas, com solda ou pelo menos dois parafusos, e sem carga no meio da barra."}];
  if(d.tipo === "Ch") return [{t:"Cargas críticas da chapa",
    f:"N_ex = π²·E·I_x/L_x²      N_ey = π²·E·I_y/L_y²      N_ez = G·J/r_0²",
    s:`I_x = ${n2(p.Ix)} cm⁴     I_y = ${n2(p.Iy)} cm⁴     J = ${n2(p.J)} cm⁴`,
    r:`N_ex = ${n2(d.Nex)} tf     N_ey = ${n2(d.Ney)} tf     N_ez = ${n2(d.Nez)} tf`, n:"O eixo y é o da espessura, por onde a chapa flamba com mais facilidade."}];
  return [{t:"Carga crítica de torção",
    f:"N_ez = (π²·E·C_w/L_z² + G·J)/r_0²",
    s:`J = ${n2(p.J)} cm⁴     C_w = ${fmt(p.Cw,0)} cm⁶     x_0 = ${n2(p.x0)} cm     r_0 = ${n2(d.r0)} cm`,
    r:`N_ez = ${n2(d.Nez)} tf`, n:"x_0 é a distância do centro de gravidade ao centro de cisalhamento. L_z = maior entre L_x e L_y."},
   {t:"Flexão combinada com torção",
    f:"N_ft = (N_s + N_ez)/(2H)·[1 − √(1 − 4·N_s·N_ez·H/(N_s + N_ez)²)]",
    s:`H = 1 − (x_0/r_0)² = ${fmt(d.H,3)}`,
    r:`N_ex = ${n2(d.Nex)} tf     N_ey = ${n2(d.Ney)} tf     N_ft = ${n2(d.Nft)} tf`,
    n:`N_s = ${d.tipo === "U" ? "N_ex" : "N_ey"}, do eixo de simetria. ${p.dobrado ? "NBR 14762:2010" : "NBR 8800:2008, Anexo E"}.` + (d.tipo === "2L" ? ` Cantoneiras afastadas ${fmt(vao2L,0)} mm e presas entre si por ${p.emU ? "travessas" : "espaçadores"}.` : "")}];
}

/* ---------------- desenho da seção ---------------- */
// giro: "baixo" ou "cima" = U deitado, com a abertura para esse lado; "vira" = cantoneiras em U abertas para baixo
function buildAbertoSvg(p, giro){
  const vira = giro === "vira"; if(vira) giro = "";
  const dupla = p.aberto === "2L", u = p.aberto === "U", ch = p.aberto === "Ch";
  const lar = giro ? p.d : p.bf, alt = giro ? p.bf : p.d, k = 190/Math.max(lar, alt), L = lar*k, H = alt*k, x0 = 70, y0 = 26;
  const cam = pts=> `<path class="ps-steel" d="M${pts.map(([x,y])=>`${(x0+x*k).toFixed(1)},${(y0+y*k).toFixed(1)}`).join(" L")} Z"/>`;
  let s = "", cx, cy;
  if(u){
    const {d, bf:b, tf:f, tw:w} = p, base = [[0,0],[b,0],[b,f],[w,f],[w,d-f],[b,d-f],[b,d],[0,d]];
    s += cam(giro === "cima" ? base.map(([x,y])=>[y,b-x]) : giro ? base.map(([x,y])=>[y,x]) : base);
    const g = p.xg*10;
    [cx, cy] = giro ? [d/2, giro === "cima" ? b-g : g] : [g, d/2];
  } else if(ch){
    s += cam([[0,0],[p.t,0],[p.t,p.d],[0,p.d]]); cx = p.t/2; cy = p.d/2;
  } else {
    const b = p.d, t = p.t, g = p.xg*10, aba = [[0,0],[t,0],[t,b-t],[b,b-t],[b,b],[0,b]];
    if(p.emU){
      const v = pts=> vira ? pts.map(([x,y])=>[x,b-y]) : pts;
      s += cam(v(aba)) + cam(v(aba.map(([x,y])=>[p.bf-x,y]))); cx = p.bf/2;
    } else if(dupla){ s += cam(aba.map(([x,y])=>[b-x,y])) + cam(aba.map(([x,y])=>[b+vao2L+x,y])); cx = b+vao2L/2; }
    else { s += cam(aba); cx = g; }
    cy = vira ? g : b-g;
  }
  const X = x0+cx*k, Y = y0+cy*k, [hor, ver] = giro ? ["Y","X"] : ["X","Y"];
  s += `<line class="ps-axis" x1="${x0-14}" y1="${Y}" x2="${x0+L+14}" y2="${Y}" stroke-dasharray="5,3"/><line class="ps-axis" x1="${X}" y1="${y0-10}" x2="${X}" y2="${y0+H+8}" stroke-dasharray="5,3"/>`;
  s += `<text class="ps-axis-label" x="${x0-18}" y="${Y+4}" text-anchor="end">${hor}</text><text class="ps-axis-label" x="${X}" y="${y0-13}" text-anchor="middle">${ver}</text>`;
  const mm = v=> rotuloMm(+v.toFixed(1));
  s += dimV(x0+L+42, y0, y0+H, `${u ? (giro ? "bf" : "d") : "b"} = ${mm(alt)} mm`);
  s += dimH(y0+H+26, x0, x0+L, u ? `${giro ? "d" : "bf"} = ${mm(lar)} mm` : dupla ? `largura = ${mm(lar)} mm` : ch ? "" : `b = ${mm(lar)} mm`);
  const esp = p.dobrado ? `t = ${rotuloMm(p.t || p.tw)} mm` : u ? `tw = ${mm(p.tw)} · tf = ${mm(p.tf)}` : `t = ${rotuloMm(p.t)}${dupla ? ` · vão de ${mm(vao2L)} mm` : ""}`;
  s += `<text class="ps-dim-label" x="${x0+L/2}" y="${y0+H+50}" text-anchor="middle">${esp}</text>`;
  if(p.pol) s += `<text class="ps-dim-label" x="${x0+L/2}" y="${y0+H+68}" text-anchor="middle">${p.pol}</text>`;
  return `<svg viewBox="0 0 ${L+140} ${H+102}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Seção do perfil ${p.bitola}${giro ? ", deitado" : ""}, medidas em mm">${s}</svg>`;
}
