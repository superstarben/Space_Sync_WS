/* ===========================================================
   calc.js — 开关电源核心参数计算引擎（纯函数，无 DOM 依赖）
   可在浏览器中直接使用，也可在 Node 中 require 做单元测试。
   =========================================================== */
(function (root) {
  'use strict';

  /* ---------------- 数值格式化 ---------------- */
  var PREFIX = [
    { e: 9, p: 'G' }, { e: 6, p: 'M' }, { e: 3, p: 'k' }, { e: 0, p: '' },
    { e: -3, p: 'm' }, { e: -6, p: 'µ' }, { e: -9, p: 'n' }, { e: -12, p: 'p' }
  ];

  /** 工程记数法：返回 { v: "4.81", u: "µH" } */
  function eng(x, unit, sig) {
    sig = sig || 3; unit = unit || '';
    if (x === 0) return { v: '0', u: unit };
    if (!isFinite(x)) return { v: '—', u: unit };
    var a = Math.abs(x), pick = PREFIX[PREFIX.length - 1], i;
    for (i = 0; i < PREFIX.length; i++) {
      if (a >= Math.pow(10, PREFIX[i].e)) { pick = PREFIX[i]; break; }
    }
    var val = x / Math.pow(10, pick.e);
    var s = val.toPrecision(sig);
    if (s.indexOf('e') >= 0) s = val.toFixed(2);
    s = String(parseFloat(s));
    if (s === '-0') s = '0';
    return { v: s, u: pick.p + unit };
  }

  function pct(x, sig) {
    var s = (x * 100).toPrecision(sig || 3);
    return { v: String(parseFloat(s)), u: '%' };
  }

  /** 直接返回 "8.5 A" 这样的字符串（含工程前缀） */
  function engs(x, unit) {
    var e = eng(x, unit, 3);
    return e.v + (e.u ? ' ' + e.u : '');
  }

  /* ---------------- 小工具 ---------------- */
  var K = 1e3, M = 1e-3, U = 1e-6;

  function row(list, k, v, note, hi) {
    list.push({ k: k, v: v.v, u: v.u, note: note || '', hi: !!hi });
    return list;
  }

  function check(list, s, text) { list.push({ s: s, t: text }); }

  /* =========================================================
     Buck 降压变换器（CCM 设计）
     ========================================================= */
  function buck(p) {
    var errs = [];
    var vin = p.vin, vout = p.vout, io = p.iout, f = p.fsw;
    var r = p.ripple, vf = p.vf == null ? 0.45 : p.vf, rds = p.rds == null ? 0.02 : p.rds;
    var dvPct = p.dvout == null ? 1 : p.dvout;
    var esr = p.esr == null ? 5 : p.esr;           // mΩ

    if (!(vin > 0) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('Vin、Vout、Iout、fsw 必须大于 0');
    if (vout >= vin) errs.push('Buck 要求 Vout < Vin —— 请改用 Boost 或 Buck-Boost');
    if (!(r > 0.02 && r < 2)) errs.push('纹波系数 r 应在 0.02 ~ 2 之间（常用 0.2 ~ 0.4）');
    if (errs.length) return { ok: false, errs: errs };

    // 伏秒平衡（含二极管压降）：(Vin−Vout)·D = (Vout+Vf)·(1−D)
    var D = (vout + vf) / (vin + vf);
    var dIL = r * io;
    var L = (vin - vout) * D / (dIL * f);
    var ipk = io + dIL / 2;
    var ivl = io - dIL / 2;
    var irmsL = Math.sqrt(io * io + dIL * dIL / 12);
    var dv = vout * dvPct / 100;
    var dvCap = Math.max(dv - dIL * esr * M, dv * 0.15);
    var C = dIL / (8 * f * dvCap);
    var Lcrit = (vin - vout) * D / (2 * io * f);
    var mode = L >= Lcrit ? 'CCM' : 'DCM';

    var mosIrms = io * Math.sqrt(D);
    var dIavg = io * (1 - D);
    var dIrms = io * Math.sqrt(1 - D);
    var pCond = io * io * D * rds;
    var pDiode = vf * dIavg;

    var rows = [];
    row(rows, '占空比 D', pct(D), 'Vout 与 Vin 之比（含二极管压降修正）', true);
    row(rows, '电感量 L', eng(L, 'H'), '按纹波系数 r = ' + r + ' 设计', true);
    row(rows, '电感纹波 ΔIL', eng(dIL, 'A'), '峰峰值');
    row(rows, '电感峰值 IL,pk', eng(ipk, 'A'), '选电感饱和电流的基准');
    row(rows, '电感有效值 IL,rms', eng(irmsL, 'A'), '选线径 / 铜损');
    row(rows, '输出电容 C', eng(C, 'F'), '纹波 ' + dvPct + ' % · ESR ' + esr + ' mΩ（扣除 ESR 贡献）');
    row(rows, '临界电感 Lcrit', eng(Lcrit, 'H'), '低于此值进入 DCM');

    var stress = [];
    row(stress, 'MOSFET 耐压 VDS', eng(vin * 1.5, 'V'), '推荐 ≥ 1.5 × Vin = ' + eng(vin, 'V').v + eng(vin, 'V').u + '（实际取 1.3~1.5 倍裕量）');
    row(stress, 'MOSFET 有效值', eng(mosIrms, 'A'), '导通占空比 √D 的关系');
    row(stress, 'MOSFET 导通损耗', eng(pCond, 'W'), 'Rds(on) = ' + rds + ' Ω（25 ℃ 典型值，需按热态修正）');
    row(stress, '二极管反压 VR', eng(vin * 1.3, 'V'), '推荐 ≥ 1.3 × Vin');
    row(stress, '二极管平均电流', eng(dIavg, 'A'), '');
    row(stress, '二极管有效值', eng(dIrms, 'A'), '');
    row(stress, '二极管损耗', eng(pDiode, 'W'), 'Vf = ' + vf + ' V，同步整流可大幅降低');
    row(stress, '输入电容纹波电流', eng(io * Math.sqrt(D * (1 - D)), 'A'), 'Cin 承受的脉冲电流有效值');

    var checks = [];
    check(checks, D < 0.9 ? 'ok' : 'warn', '占空比 D = ' + pct(D).v + ' %' + (D > 0.85 ? '，接近上限，建议提高 Vin 或改用变压器方案' : '，处于合理区间'));
    check(checks, mode === 'CCM' ? 'ok' : 'warn', '按当前 L 工作于 ' + mode + (mode === 'DCM' ? '，峰值电流与 EMI 会变大，需复核环路' : '，峰值电流可控'));
    check(checks, D < 0.1 ? 'warn' : 'ok', D < 0.1 ? '占空比过低（< 10 %），导通时间可能小于控制器的 Blanding 时间，注意最小脉宽限制' : '导通时间充裕');
    check(checks, vout < 3 ? 'warn' : 'ok', vout < 3 ? '低压大电流输出建议改用同步整流 Buck，二极管损耗占比过高' : '二极管整流方案可接受');
    check(checks, ipk > 1.2 * io ? 'warn' : 'ok', '峰值电流为平均值的 ' + (ipk / io).toFixed(2) + ' 倍，电感饱和电流需 ≥ ' + eng(ipk * 1.2, 'A').v + eng(ipk * 1.2, 'A').u);

    var T = 1 / f, waves = [];
    waves.push({
      title: '电感电流 iL', unit: 'A',
      lines: [{ name: 'iL', color: '#3ad9c0', pts: trapWave(T, D, ivl < 0 ? 0 : ivl, ipk, 2) }]
    });
    waves.push({
      title: '开关节点电压 vSW', unit: 'V',
      lines: [{ name: 'vSW', color: '#6aaefc', pts: sqWave(T, D, vin, 0, 2) }]
    });

    return {
      ok: true, D: D, L: L, C: C, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { D: D, L: L, C: C, dIL: dIL, ipk: ipk, irmsL: irmsL, Lcrit: Lcrit, mode: mode }
    };
  }

  /* =========================================================
     Boost 升压变换器（CCM 设计）
     ========================================================= */
  function boost(p) {
    var errs = [];
    var vin = p.vin, vout = p.vout, io = p.iout, f = p.fsw;
    var r = p.ripple, vf = p.vf == null ? 0.6 : p.vf, rds = p.rds == null ? 0.03 : p.rds;
    var dvPct = p.dvout == null ? 1 : p.dvout;

    if (!(vin > 0) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('Vin、Vout、Iout、fsw 必须大于 0');
    if (vout <= vin) errs.push('Boost 要求 Vout > Vin —— 请改用 Buck');
    if (!(r > 0.02 && r < 1)) errs.push('纹波系数 r 应在 0.02 ~ 1 之间（Boost 常用 0.2 ~ 0.4）');
    if (errs.length) return { ok: false, errs: errs };

    var D = 1 - (vin - io * rds) / (vout + vf);   // 含损耗近似
    if (!(D > 0)) D = 1 - vin / vout;
    var iin = io / (1 - D);                        // 平均输入电流 = 电感平均电流
    var dIL = r * iin;
    var L = vin * D / (dIL * f);
    var ipk = iin + dIL / 2;
    var ivl = iin - dIL / 2;
    var irmsL = Math.sqrt(iin * iin + dIL * dIL / 12);
    var dv = vout * dvPct / 100;
    var C = io * D / (f * dv);                     // 导通期间电容独供负载
    var Lcrit = vin * D * (1 - D) / (2 * io * f);
    var mode = L >= Lcrit ? 'CCM' : 'DCM';
    var fRHP = Math.pow(1 - D, 2) * (vout / io) / (2 * Math.PI * L);

    var mosIrms = iin * Math.sqrt(D);
    var dIrms = iin * Math.sqrt(1 - D);
    var pCond = iin * iin * D * rds;
    var pDiode = vf * io;

    var rows = [];
    row(rows, '占空比 D', pct(D), 'D = 1 − Vin/Vout（理想）', true);
    row(rows, '输入平均电流', eng(iin, 'A'), '等于电感平均电流');
    row(rows, '电感量 L', eng(L, 'H'), '按纹波系数 r = ' + r + ' 设计', true);
    row(rows, '电感纹波 ΔIL', eng(dIL, 'A'), '峰峰值');
    row(rows, '电感峰值 IL,pk', eng(ipk, 'A'), '饱和电流基准', true);
    row(rows, '输出电容 C', eng(C, 'F'), '纹波 ' + dvPct + ' %，注意电容需承受大纹波电流');
    row(rows, '右半平面零点 fRHP', eng(fRHP, 'Hz'), '环路带宽须远低于此值（建议 ≤ fRHP/5）', true);
    row(rows, '临界电感 Lcrit', eng(Lcrit, 'H'), '低于此值进入 DCM');

    var stress = [];
    row(stress, 'MOSFET 耐压 VDS', eng(vout * 1.3, 'V'), '关断时承受 Vout（推荐 1.3~1.5 倍裕量）');
    row(stress, 'MOSFET 有效值', eng(mosIrms, 'A'), '');
    row(stress, 'MOSFET 导通损耗', eng(pCond, 'W'), 'Rds(on) = ' + rds + ' Ω');
    row(stress, '二极管反压 VR', eng(vout * 1.3, 'V'), '推荐 ≥ 1.3 × Vout');
    row(stress, '二极管平均电流', eng(io, 'A'), '等于输出电流');
    row(stress, '二极管有效值', eng(dIrms, 'A'), '');
    row(stress, '二极管损耗', eng(pDiode, 'W'), 'Vf = ' + vf + ' V');
    row(stress, '输出电容纹波电流', eng(io * Math.sqrt(D / (1 - D)), 'A'), '选低 ESR / 高纹波电流电容');

    var checks = [];
    check(checks, D < 0.85 ? 'ok' : 'warn', '占空比 D = ' + pct(D).v + ' %' + (D > 0.85 ? '，升压比过大：电流应力、损耗与 RHP 零点都会恶化，建议改用变压器拓扑' : ''));
    check(checks, mode === 'CCM' ? 'ok' : 'warn', '工作于 ' + mode);
    check(checks, fRHP / f > 0.05 ? 'ok' : 'bad', 'fRHP/fsw = ' + (fRHP / f).toFixed(3) + (fRHP / f < 0.05 ? '，右半平面零点过低，环路很难稳定，需降低升压比或减小 L' : '，可用于估算环路带宽上限'));
    check(checks, io > 5 ? 'warn' : 'ok', io > 5 ? '大电流输出建议同步整流 Boost（用 MOS 替代二极管）' : '');
    check(checks, 'ok', '启动时存在输入浪涌：电感电流无限制通路，需加软启动或输入限流');

    var T = 1 / f, waves = [];
    waves.push({ title: '电感电流 iL', unit: 'A', lines: [{ name: 'iL', color: '#3ad9c0', pts: trapWave(T, D, ivl < 0 ? 0 : ivl, ipk, 2) }] });
    waves.push({ title: '开关节点电压 vSW', unit: 'V', lines: [{ name: 'vSW', color: '#6aaefc', pts: sqWave(T, D, 0, vout, 2) }] });

    return {
      ok: true, D: D, L: L, C: C, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { D: D, L: L, C: C, dIL: dIL, ipk: ipk, iin: iin, Lcrit: Lcrit, mode: mode, fRHP: fRHP }
    };
  }

  /* =========================================================
     反激变换器 Flyback（CCM，含变压器与 RCD 估算）
     ========================================================= */
  function flyback(p) {
    var errs = [];
    var vinMin = p.vinMin, vinMax = p.vinMax, vout = p.vout, io = p.iout, f = p.fsw;
    var vf = p.vf == null ? 0.5 : p.vf;
    var eff = p.eff == null ? 0.85 : p.eff;
    var krp = p.krp == null ? 0.6 : p.krp;
    var dvPct = p.dvout == null ? 1 : p.dvout;
    var llkPct = p.llk == null ? 1.5 : p.llk;      // 漏感占初级电感百分比
    var dTarget = p.dmax == null ? 0.45 : p.dmax;
    var n = p.n;

    if (!(vinMin > 0) || !(vinMax >= vinMin) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('输入参数必须为正，且 Vin,max ≥ Vin,min');
    if (!(krp > 0.05 && krp <= 1)) errs.push('CCM 深度 Krp 应在 0.05 ~ 1（= 1 即 DCM 临界）');
    if (!(eff > 0.3 && eff <= 1)) errs.push('效率应在 30 % ~ 100 % 之间');
    if (!(dTarget > 0.2 && dTarget < 0.65)) errs.push('目标 Dmax 应在 0.2 ~ 0.65 之间');
    if (errs.length) return { ok: false, errs: errs };

    if (!(n > 0)) n = dTarget / (1 - dTarget) * vinMin / (vout + vf);
    n = Math.max(0.05, Math.min(30, n));

    var VOR = n * (vout + vf);
    var Dmax = VOR / (VOR + vinMin);
    var Dmin = VOR / (VOR + vinMax);
    var pin = vout * io / eff;
    var ipk = pin / (vinMin * Dmax * (1 - krp / 2));
    var ivl = ipk * (1 - krp);
    var lp = (vinMin * Dmax) * (vinMin * Dmax) * (1 - krp / 2) / (krp * pin * f);
    var T = 1 / f;
    var irmsPri = Math.sqrt(Dmax * (ipk * ipk + ipk * ivl + ivl * ivl) / 3);
    var isp = n * ipk, isv = n * ivl;
    var irmsSec = Math.sqrt((1 - Dmax) * (isp * isp + isp * isv + isv * isv) / 3);
    var dv = vout * dvPct / 100;
    var C = io * Dmax / (f * dv);

    var Vds = vinMax + VOR;
    var VdsMargin = Vds * 1.3;
    var Vr = vout + vinMax / n;

    // AP 法：AP = Lp·Ipk·Irms / (Kw·J·Bm)，单位 m^4 → cm^4
    var Kw = 0.3, J = 4e6, Bm = 0.25;
    var APm4 = (lp * ipk * irmsPri) / (Kw * J * Bm);
    var APcm4 = APm4 * 1e8;

    // RCD 钳位
    var Vclamp = VOR * 1.5;
    var Llk = lp * llkPct / 100;
    var Psnub = 0.5 * Llk * ipk * ipk * f * (Vclamp / (Vclamp - VOR));
    var Rsnub = Vclamp * Vclamp / Psnub;
    var dvClamp = 0.1 * Vclamp;
    var Csnub = Vclamp / (dvClamp * Rsnub * f);

    var rows = [];
    row(rows, '匝比 n = Np/Ns', { v: n.toFixed(2), u: '' }, '由目标 Dmax = ' + pct(dTarget).v + ' % 反算，可手动覆盖', true);
    row(rows, '反射电压 VOR', eng(VOR, 'V'), 'VOR = n × (Vout + Vf)');
    row(rows, '最大占空比 Dmax', pct(Dmax), '发生在最低输入电压', true);
    row(rows, '最小占空比 Dmin', pct(Dmin), '发生在最高输入电压');
    row(rows, '初级电感 Lp', eng(lp, 'H'), 'Krp = ' + krp + '（' + (krp < 0.2 ? '深 CCM' : krp > 0.8 ? '接近 DCM' : 'CCM') + '）', true);
    row(rows, '初级峰值电流', eng(ipk, 'A'), '决定 MOS 电流与变压器饱和', true);
    row(rows, '初级谷值电流', eng(ivl, 'A'), '');
    row(rows, '初级电流有效值', eng(irmsPri, 'A'), '选线径 / 铜损');
    row(rows, '次级峰值电流', eng(isp, 'A'), '');
    row(rows, '次级电流有效值', eng(irmsSec, 'A'), '副边线径 / 输出电容纹波');
    row(rows, '输出电容 C', eng(C, 'F'), '纹波 ' + dvPct + ' %');
    row(rows, '变压器 AP 值', { v: APcm4.toFixed(2), u: 'cm⁴' }, '窗口面积 × 磁芯截面积，用于粗选磁芯', true);
    row(rows, '建议磁芯尺寸', { v: coreHint(APcm4), u: '' }, '按 Kw = 0.3、J = 400 A/cm²、Bm = 0.25 T 估算，需按实际材料复核');

    var stress = [];
    row(stress, 'MOSFET 耐压 VDS', eng(VdsMargin, 'V'), 'Vin,max + VOR = ' + eng(Vds, 'V').v + eng(Vds, 'V').u + '，再留 30 % 漏感尖峰裕量');
    row(stress, 'MOSFET 有效值', eng(irmsPri, 'A'), '');
    row(stress, '二极管反压 VR', eng(Vr * 1.3, 'V'), 'Vout + Vin,max/n = ' + eng(Vr, 'V').v + eng(Vr, 'V').u);
    row(stress, '二极管平均电流', eng(io, 'A'), '');
    row(stress, '二极管有效值', eng(irmsSec, 'A'), '');
    row(stress, 'RCD 钳位电压', eng(Vclamp, 'V'), '取 1.5 × VOR');
    row(stress, '钳位电阻 R', eng(Rsnub, 'Ω'), '漏感 ' + llkPct + ' % Lp，钳位电容电压纹波 10 %');
    row(stress, '钳位电容 C', eng(Csnub, 'F'), '吸收漏感能量，选高频低 ESR 薄膜/陶瓷');
    row(stress, '钳位损耗', eng(Psnub, 'W'), '这部分是纯损耗，漏感越小越好');

    var checks = [];
    check(checks, Dmax < 0.5 ? 'ok' : 'warn', 'Dmax = ' + pct(Dmax).v + ' %' + (Dmax > 0.5 ? '，偏大：启动与短路时更难控制，建议提高匝比或降低 VOR' : '，合理'));
    check(checks, (VOR / vinMin > 0.55 && VOR / vinMin < 1.15) ? 'ok' : 'warn',
      'VOR / Vin,min = ' + (VOR / vinMin).toFixed(2) +
      (VOR / vinMin >= 1.15 ? '，反射电压高于最低输入，Dmax 会明显超过 50 %，启动与短路保护更难做'
        : VOR / vinMin <= 0.55 ? '，反射电压偏低，Dmax 很小、初级电流大，变压器利用率不高'
          : '，反射电压与最低输入之比合理（常用 0.6 ~ 1.1），Dmax 可控制在 50 % 以内'));
    check(checks, VdsMargin < 650 ? 'ok' : 'warn', VdsMargin < 650
      ? 'MOS 需选 ≥ ' + eng(VdsMargin, 'V').v + eng(VdsMargin, 'V').u + ' 耐压，注意高温下耐压会下降 10~15 %'
      : '所需耐压 ' + eng(VdsMargin, 'V').v + eng(VdsMargin, 'V').u + ' 超出常用 650 V 档：需选 800 / 900 V 器件，或降低 Vin,max 与 VOR，或改用双管正激 / 半桥');
    check(checks, krp >= 0.3 ? 'ok' : 'warn', krp < 0.3 ? '深度 CCM：次级二极管反向恢复严重，建议用快恢复或同步整流，或改 QR/BCM 工作' : 'CCM 深度适中');
    check(checks, APcm4 > 0.05 ? 'ok' : 'warn', APcm4 > 0.05
      ? 'AP = ' + APcm4.toFixed(2) + ' cm⁴，对应磁芯 ' + coreHint(APcm4) + '，最终需按骨架窗口与温升复核'
      : 'AP = ' + APcm4.toFixed(2) + ' cm⁴ 偏小：多半是频率取得过高或 Bm 估得太大，磁芯可能绕不下');

    var waves = [];
    var ipPts = [], isPts = [], vdsPts = [];
    var cyc = 2, steps = 220;
    for (var c = 0; c < cyc; c++) {
      var k;
      for (k = 0; k <= steps; k++) {
        var tx = (c + k / steps) * T;
        var ph = k / steps;
        if (ph <= Dmax) {
          var ip = ivl + (ipk - ivl) * (ph / Dmax);
          ipPts.push([tx, ip]); isPts.push([tx, 0]);
          vdsPts.push([tx, 0]);
        } else {
          var q = (ph - Dmax) / (1 - Dmax);
          ipPts.push([tx, 0]);
          isPts.push([tx, isp - (isp - isv) * q]);
          vdsPts.push([tx, vinMin + VOR]);
        }
      }
    }
    waves.push({ title: '初级电流 ip（Vin,min 工况）', unit: 'A', lines: [{ name: 'ip', color: '#3ad9c0', pts: ipPts }] });
    waves.push({ title: '次级电流 is', unit: 'A', lines: [{ name: 'is', color: '#f5b942', pts: isPts }] });
    waves.push({ title: '漏源电压 vDS', unit: 'V', lines: [{ name: 'vDS', color: '#6aaefc', pts: vdsPts }] });

    return {
      ok: true, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { n: n, VOR: VOR, Dmax: Dmax, Dmin: Dmin, lp: lp, ipk: ipk, ivl: ivl, irmsPri: irmsPri, irmsSec: irmsSec, C: C, AP: APcm4, Vds: Vds }
    };
  }

  /* =========================================================
     正激族 / 桥式族 共用小工具
     ========================================================= */
  /** 桥臂电压 / 初级电流：三电平交替 0 → +A → 0 → −A → 0（推挽 / 半桥 / 全桥 / PSFB） */
  function altWave(T, D, A) {
    var pts = [], c, e = 0.004 * T;
    for (c = 0; c < 2; c++) {
      var t0 = c * T;
      pts.push([t0, 0]);
      pts.push([t0 + e, A]);
      pts.push([t0 + D * T, A]);
      pts.push([t0 + D * T + e, 0]);
      pts.push([t0 + 0.5 * T, 0]);
      pts.push([t0 + 0.5 * T + e, -A]);
      pts.push([t0 + (0.5 + D) * T, -A]);
      pts.push([t0 + (0.5 + D) * T + e, 0]);
      pts.push([t0 + T, 0]);
    }
    return pts;
  }

  /** 单极性脉冲电流：只在导通期有电流，关断期回零 */
  function rampWave(T, D, lo, hi, n) {
    var pts = [], c, k, steps = 90;
    for (c = 0; c < n; c++) {
      for (k = 0; k <= steps; k++) {
        var ph = k / steps, v;
        if (ph < D) v = lo + (hi - lo) * (ph / D); else v = 0;
        pts.push([(c + ph) * T, v]);
      }
    }
    return pts;
  }

  /** 变压器 AP 估算（Kw = 0.3 / J = 400 A/cm² / Bm = 0.2 T），返回 cm⁴ */
  function apXf(vp, d, T, irmsPri, bi) {
    var f = bi ? 1 : 2;
    return f * vp * d * T * irmsPri / (0.2 * 0.3 * 4e6) * 1e8;
  }

  /* =========================================================
     单管正激（Forward）
     ========================================================= */
  function forward(p) {
    var errs = [];
    var vinMin = p.vinMin, vinMax = p.vinMax, vout = p.vout, io = p.iout, f = p.fsw;
    var dmaxSet = p.dmax == null ? 0.45 : p.dmax;
    var r = p.ripple == null ? 0.3 : p.ripple;
    var vf = p.vf == null ? 0.5 : p.vf;
    var eff = p.eff == null ? 0.85 : p.eff;
    var dvPct = p.dvout == null ? 1 : p.dvout;

    if (!(vinMin > 0) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('Vin,min / Vout / Iout / fsw 必须大于 0');
    if (!(vinMax >= vinMin)) errs.push('Vin,max 不能小于 Vin,min');
    if (dmaxSet > 0.5) errs.push('单管正激的 Dmax 必须小于 50 %：磁芯只能利用关断期复位');
    if (!(r > 0.02 && r < 1)) errs.push('纹波系数 r 应在 0.02 ~ 1 之间');
    if (errs.length) return { ok: false, errs: errs };

    var n = p.n > 0 ? p.n : vinMin * dmaxSet / (vout + vf);      // Np / Ns
    var Dmax = n * (vout + vf) / vinMin;
    var Dmin = n * (vout + vf) / vinMax;
    if (Dmax >= 1) return { ok: false, errs: ['按当前匝比算出的占空比 ≥ 100 %，请减小匝比或提高 Vin,min'] };

    var dIL = r * io, T = 1 / f;
    var L = (vout + vf) * (1 - Dmin) / (dIL * f);
    var ipkL = io + dIL / 2, ivlL = io - dIL / 2;
    var ipri = io / n, ipriPk = ipkL / n;
    var irmsPri = ipri * Math.sqrt(Dmax), irmsSec = io * Math.sqrt(Dmax);
    var nr = Dmax / (1 - Dmax);                    // Nr / Np
    var Vds = vinMax / Dmax;                       // = Vin,max · (1 + Np/Nr)
    var vrr = vout + vinMax / n;                   // 整流管反压
    var vfw = vinMax / n;                          // 续流管反压
    var dv = vout * dvPct / 100;
    var C = dIL / (8 * f * dv);
    var pin = (vout + vf) * io / eff;
    var ap = apXf(vinMin, Dmax, T, irmsPri);

    var rows = [];
    row(rows, '匝比 n = N<sub>p</sub>/N<sub>s</sub>', { v: n.toFixed(2), u: '' }, '初级与次级的匝数比', true);
    row(rows, '最大占空比 D<sub>max</sub>', pct(Dmax), 'Vin,min 工况；单管正激必须 &lt; 50 %', true);
    row(rows, '最小占空比 D<sub>min</sub>', pct(Dmin), 'Vin,max 工况，决定输出电感取值');
    row(rows, '输出电感 L', eng(L, 'H'), '按 Vin,max（纹波最大）计算', true);
    row(rows, '电感纹波电流 ΔI<sub>L</sub>', eng(dIL, 'A'), 'r = ΔI<sub>L</sub> / I<sub>out</sub>');
    row(rows, '电感峰值电流', eng(ipkL, 'A'), '决定电感饱和电流');
    row(rows, '初级峰值电流', eng(ipriPk, 'A'), '含纹波，不含励磁电流');
    row(rows, '初级有效值电流', eng(irmsPri, 'A'), '绕线线径与铜损按此值');
    row(rows, '次级有效值电流', eng(irmsSec, 'A'), '次级绕组的 RMS，用于选线径');
    row(rows, '复位绕组 N<sub>r</sub>/N<sub>p</sub>', { v: nr.toFixed(2), u: '' }, '按 Dmax 反算，匝数取整后复核 Dmax');
    row(rows, '输出电容 C', eng(C, 'F'), '仅容性纹波，实际还需叠加 ESR 纹波', true);
    row(rows, '变压器 AP 值', { v: ap.toFixed(2), u: 'cm⁴' }, '窗口面积 × 磁芯截面积，用于初选磁芯');
    row(rows, '建议磁芯', { v: coreHint(ap), u: '' }, '按 Bm = 0.2 T、Kw = 0.3 估算');
    row(rows, '输入功率', eng(pin, 'W'), 'η = ' + pct(eff).v + ' %');

    var stress = [];
    row(stress, '开关管 V<sub>DS</sub>', eng(Vds, 'V'), 'Vin,max · (1 + N<sub>p</sub>/N<sub>r</sub>)，Dmax 越接近 50 % 越接近 2·Vin');
    row(stress, '开关管有效值电流', eng(irmsPri, 'A'), '导通损耗 = Irms² · R<sub>DS(on)</sub> · D');
    row(stress, '整流二极管反压', eng(vrr, 'V'), '关断期次级反相，整流管承受 Vout + Vin/n');
    row(stress, '续流二极管反压', eng(vfw, 'V'), '导通期承受 Vin/n');
    row(stress, '输出二极管平均电流', eng(io, 'A'), '整流管与续流管各承担约一半');
    row(stress, '复位二极管反压', eng(vinMax, 'V'), '复位绕组把磁化能量送回 Vin');

    var checks = [];
    check(checks, Dmax <= 0.5 ? 'ok' : 'bad', 'D<sub>max</sub> = ' + pct(Dmax).v + ' %，' + (Dmax <= 0.5 ? '复位裕量足够' : '超过 50 %，磁芯将无法完全复位'));
    check(checks, Vds < 650 ? 'ok' : 'warn', Vds < 650
      ? '开关管耐压 ' + eng(Vds, 'V').v + ' V，650 V 器件可用'
      : '开关管需承受 ' + eng(Vds, 'V').v + ' V：Vin 越高、Dmax 越接近 50 %，应力越接近 2·Vin。建议改用双管正激（应力只有 Vin）');
    check(checks, r >= 0.2 && r <= 0.5 ? 'ok' : 'warn', '纹波系数 r = ' + r.toFixed(2) + (r < 0.2 ? '，电感体积会偏大' : r > 0.5 ? '，峰值电流与铜损偏高' : '，处于常用区间'));
    check(checks, ivlL > 0 ? 'ok' : 'warn', ivlL > 0
      ? '额定负载下输出电感电流连续（谷值 ' + engs(ivlL, 'A') + '）'
      : '额定负载下已进入 DCM，正激的输出电感通常按 CCM 设计，请加大电感');
    check(checks, ap > 0.05 ? 'ok' : 'warn', 'AP = ' + ap.toFixed(2) + ' cm⁴ → ' + coreHint(ap) + '；正激变压器只单向磁化，磁芯利用率约为桥式的一半');

    var waves = [];
    waves.push({ title: '初级电流 i<sub>p</sub>', unit: 'A', lines: [{ name: 'ip', color: '#3ad9c0', pts: rampWave(T, Dmax, ipriPk * 0.9, ipriPk, 2) }] });
    waves.push({ title: '输出电感电流 i<sub>L</sub>', unit: 'A', lines: [{ name: 'iL', color: '#f5b942', pts: trapWave(T, Dmax, ivlL, ipkL, 2) }] });
    waves.push({ title: '开关管 v<sub>DS</sub>', unit: 'V', lines: [{ name: 'vDS', color: '#6aaefc', pts: sqWave(T, Dmax, 0, Vds, 2) }] });

    return {
      ok: true, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { n: n, Dmax: Dmax, Dmin: Dmin, L: L, C: C, ipk: ipkL, Vds: Vds, mode: 'CCM' }
    };
  }

  /* =========================================================
     双管正激（Two-Switch Forward）
     ========================================================= */
  function forward2(p) {
    var errs = [];
    var vinMin = p.vinMin, vinMax = p.vinMax, vout = p.vout, io = p.iout, f = p.fsw;
    var dmaxSet = p.dmax == null ? 0.45 : p.dmax;
    var r = p.ripple == null ? 0.3 : p.ripple;
    var vf = p.vf == null ? 0.5 : p.vf;
    var eff = p.eff == null ? 0.85 : p.eff;
    var dvPct = p.dvout == null ? 1 : p.dvout;

    if (!(vinMin > 0) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('Vin,min / Vout / Iout / fsw 必须大于 0');
    if (!(vinMax >= vinMin)) errs.push('Vin,max 不能小于 Vin,min');
    if (dmaxSet > 0.5) errs.push('双管正激同样要求 Dmax ≤ 50 %：去磁时间必须不少于导通时间');
    if (!(r > 0.02 && r < 1)) errs.push('纹波系数 r 应在 0.02 ~ 1 之间');
    if (errs.length) return { ok: false, errs: errs };

    var n = p.n > 0 ? p.n : vinMin * dmaxSet / (vout + vf);
    var Dmax = n * (vout + vf) / vinMin;
    var Dmin = n * (vout + vf) / vinMax;
    if (Dmax >= 1) return { ok: false, errs: ['按当前匝比算出的占空比 ≥ 100 %，请减小匝比或提高 Vin,min'] };

    var dIL = r * io, T = 1 / f;
    var L = (vout + vf) * (1 - Dmin) / (dIL * f);
    var ipkL = io + dIL / 2, ivlL = io - dIL / 2;
    var ipri = io / n, ipriPk = ipkL / n;
    var irmsPri = ipri * Math.sqrt(Dmax), irmsSec = io * Math.sqrt(Dmax);
    var Vds = vinMax;                              // 两只管子各承受 Vin
    var vrr = vout + vinMax / n, vfw = vinMax / n;
    var dv = vout * dvPct / 100;
    var C = dIL / (8 * f * dv);
    var pin = (vout + vf) * io / eff;
    var ap = apXf(vinMin, Dmax, T, irmsPri);

    var rows = [];
    row(rows, '匝比 n = N<sub>p</sub>/N<sub>s</sub>', { v: n.toFixed(2), u: '' }, '初级与次级的匝数比', true);
    row(rows, '最大占空比 D<sub>max</sub>', pct(Dmax), 'Vin,min 工况；≤ 50 %', true);
    row(rows, '最小占空比 D<sub>min</sub>', pct(Dmin), 'Vin,max 工况');
    row(rows, '输出电感 L', eng(L, 'H'), '与单管正激相同：按 Vin,max 计算', true);
    row(rows, '电感纹波电流 ΔI<sub>L</sub>', eng(dIL, 'A'), 'r = ΔI<sub>L</sub> / I<sub>out</sub>');
    row(rows, '电感峰值电流', eng(ipkL, 'A'), '决定电感饱和电流');
    row(rows, '初级峰值电流', eng(ipriPk, 'A'), '两只管子串联，电流相同');
    row(rows, '初级有效值电流', eng(irmsPri, 'A'), '导通损耗按两只管子分别计');
    row(rows, '次级有效值电流', eng(irmsSec, 'A'), '');
    row(rows, '输出电容 C', eng(C, 'F'), '容性纹波，另需叠加 ESR 项', true);
    row(rows, '变压器 AP 值', { v: ap.toFixed(2), u: 'cm⁴' }, '与单管正激相同，磁芯只单向磁化');
    row(rows, '建议磁芯', { v: coreHint(ap), u: '' }, 'Bm = 0.2 T、Kw = 0.3 估算');
    row(rows, '输入功率', eng(pin, 'W'), 'η = ' + pct(eff).v + ' %');

    var stress = [];
    row(stress, '开关管 V<sub>DS</sub>', eng(Vds, 'V'), '两只管子各承受 Vin，由钳位二极管把初级电压限制在 ±Vin');
    row(stress, '开关管有效值电流', eng(irmsPri, 'A'), '两只管子合计导通损耗 = 2 · Irms² · R<sub>DS(on)</sub> · D');
    row(stress, '钳位二极管反压', eng(vinMax, 'V'), '两只二极管把去磁电流送回 Vin，同时钳住开关管电压');
    row(stress, '整流二极管反压', eng(vrr, 'V'), 'Vout + Vin/n');
    row(stress, '续流二极管反压', eng(vfw, 'V'), 'Vin/n');
    row(stress, '输出二极管平均电流', eng(io, 'A'), '整流管与续流管各约一半');

    var checks = [];
    check(checks, Dmax <= 0.5 ? 'ok' : 'bad', 'D<sub>max</sub> = ' + pct(Dmax).v + ' %，去磁时间 ' + pct(1 - Dmax).v + ' % 足够');
    check(checks, 'ok', '开关管应力只有 Vin（' + eng(Vds, 'V').v + ' V），这是双管正激相对单管正激的核心优势');
    check(checks, Vds < 650 ? 'ok' : 'warn', Vds < 650 ? '650 V 器件即可覆盖（含 30 % 裕量）' : '输入电压偏高，需要 800 / 900 V 器件或改用半桥');
    check(checks, r >= 0.2 && r <= 0.5 ? 'ok' : 'warn', '纹波系数 r = ' + r.toFixed(2));
    check(checks, ap > 0.05 ? 'ok' : 'warn', 'AP = ' + ap.toFixed(2) + ' cm⁴ → ' + coreHint(ap));

    var waves = [];
    waves.push({ title: '初级电流 i<sub>p</sub>', unit: 'A', lines: [{ name: 'ip', color: '#3ad9c0', pts: rampWave(T, Dmax, ipriPk * 0.9, ipriPk, 2) }] });
    waves.push({ title: '开关管 v<sub>DS</sub>', unit: 'V', lines: [{ name: 'vDS', color: '#6aaefc', pts: sqWave(T, Dmax, 0, Vds, 2) }] });
    waves.push({ title: '输出电感电流 i<sub>L</sub>', unit: 'A', lines: [{ name: 'iL', color: '#f5b942', pts: trapWave(T, Dmax, ivlL, ipkL, 2) }] });

    return {
      ok: true, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { n: n, Dmax: Dmax, Dmin: Dmin, L: L, C: C, ipk: ipkL, Vds: Vds, mode: 'CCM' }
    };
  }

  /* =========================================================
     推挽（Push-Pull）
     ========================================================= */
  function pushpull(p) {
    var errs = [];
    var vinMin = p.vinMin, vinMax = p.vinMax, vout = p.vout, io = p.iout, f = p.fsw;
    var dmaxSet = p.dmax == null ? 0.45 : p.dmax;
    var r = p.ripple == null ? 0.3 : p.ripple;
    var vf = p.vf == null ? 0.5 : p.vf;
    var eff = p.eff == null ? 0.85 : p.eff;
    var dvPct = p.dvout == null ? 1 : p.dvout;

    if (!(vinMin > 0) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('Vin,min / Vout / Iout / fsw 必须大于 0');
    if (!(vinMax >= vinMin)) errs.push('Vin,max 不能小于 Vin,min');
    if (dmaxSet > 0.5) errs.push('推挽每只开关的占空比必须 ≤ 50 %，否则两管会重叠导通造成直通');
    if (!(r > 0.02 && r < 1)) errs.push('纹波系数 r 应在 0.02 ~ 1 之间');
    if (errs.length) return { ok: false, errs: errs };

    var n = p.n > 0 ? p.n : vinMin * 2 * dmaxSet / (vout + vf);   // Np(半)/Ns
    var Dmax = n * (vout + vf) / (2 * vinMin);
    var Dmin = n * (vout + vf) / (2 * vinMax);
    if (Dmax >= 0.5) return { ok: false, errs: ['每管占空比已达 ' + pct(Dmax).v + ' %，请减小匝比或提高 Vin,min'] };

    var dIL = r * io, T = 1 / f;
    var L = (vout + vf) * (1 - 2 * Dmin) / (2 * dIL * f);
    var ipkL = io + dIL / 2, ivlL = io - dIL / 2;
    var ipri = io / n, ipriPk = ipkL / n;
    var irmsPri = ipri * Math.sqrt(2 * Dmax);
    var Vds = 2 * vinMax;
    var vrr = 2 * vinMax / n;                      // 全波整流，每管承受 2·Vin/n
    var dv = vout * dvPct / 100;
    var C = dIL / (16 * f * dv);
    var pin = (vout + vf) * io / eff;
    var ap = apXf(vinMin, Dmax, T, irmsPri, true);      // 双极性磁化

    var rows = [];
    row(rows, '匝比 n = N<sub>p</sub>/N<sub>s</sub>', { v: n.toFixed(2), u: '' }, 'N<sub>p</sub> 为半个初级（中心抽头到一端）', true);
    row(rows, '每管占空比 D<sub>max</sub>', pct(Dmax), 'Vin,min 工况；两管各占一半周期，必须 &lt; 50 %', true);
    row(rows, '最小占空比 D<sub>min</sub>', pct(Dmin), 'Vin,max 工况');
    row(rows, '输出电感 L', eng(L, 'H'), '两管都不导通的死区里电感向负载续流', true);
    row(rows, '电感纹波电流 ΔI<sub>L</sub>', eng(dIL, 'A'), 'r = ΔI<sub>L</sub> / I<sub>out</sub>');
    row(rows, '电感峰值电流', eng(ipkL, 'A'), '决定电感饱和电流');
    row(rows, '初级峰值电流', eng(ipriPk, 'A'), '每半个初级轮流承载');
    row(rows, '初级有效值电流', eng(irmsPri, 'A'), '两管合计：I<sub>out</sub>/n · √(2D)');
    row(rows, '输出电容 C', eng(C, 'F'), '容性纹波，另需叠加 ESR 项', true);
    row(rows, '变压器 AP 值', { v: ap.toFixed(2), u: 'cm⁴' }, '双向磁化，磁芯利用率比正激高一倍');
    row(rows, '建议磁芯', { v: coreHint(ap), u: '' }, 'Bm 可取到 0.3 T 以上（双向磁化）');
    row(rows, '输入功率', eng(pin, 'W'), 'η = ' + pct(eff).v + ' %');

    var stress = [];
    row(stress, '开关管 V<sub>DS</sub>', eng(Vds, 'V'), '一管导通时另一管承受 2·Vin，加上漏感尖峰后常需 1.3 ~ 1.5 倍裕量');
    row(stress, '开关管有效值电流', eng(irmsPri, 'A'), '低压输入大电流场合，导通损耗是主要矛盾');
    row(stress, '整流二极管反压', eng(vrr, 'V'), '全波整流，每管承受 2·Vin/n');
    row(stress, '输出二极管平均电流', eng(io, 'A'), '两只整流管各承担一半');
    row(stress, '漏感尖峰', { v: '严重', u: '' }, '两只管子轮流关断，漏感能量无处可去，必须加 RCD 钳位或改用有源钳位');

    var checks = [];
    check(checks, Dmax < 0.5 ? 'ok' : 'bad', '每管占空比 ' + pct(Dmax).v + ' %，两管不会重叠');
    check(checks, Vds < 100 ? 'ok' : 'warn', '开关管承受 2·Vin = ' + eng(Vds, 'V').v + ' V：输入电压高时应力迅速失控，推挽更适合 12 / 24 / 48 V 低压输入');
    check(checks, 'warn', '推挽存在<b>磁通不平衡</b>（两半初级伏秒不等）导致偏磁饱和的风险，必须用电流模式控制或串入隔直电容');
    check(checks, r >= 0.2 && r <= 0.5 ? 'ok' : 'warn', '纹波系数 r = ' + r.toFixed(2));
    check(checks, ap > 0.05 ? 'ok' : 'warn', 'AP = ' + ap.toFixed(2) + ' cm⁴ → ' + coreHint(ap) + '；注意中心抽头使窗口利用率下降');

    var waves = [];
    waves.push({ title: '初级电流 i<sub>p</sub>', unit: 'A', lines: [{ name: 'ip', color: '#3ad9c0', pts: altWave(T, Dmax, ipkL / n) }] });
    waves.push({ title: '开关管 v<sub>DS</sub>', unit: 'V', lines: [{ name: 'vDS', color: '#6aaefc', pts: sqWave(T, Dmax, 0, Vds, 2) }] });
    waves.push({ title: '输出电感电流 i<sub>L</sub>', unit: 'A', lines: [{ name: 'iL', color: '#f5b942', pts: trapWave(T / 2, 2 * Dmax, ivlL, ipkL, 4) }] });

    return {
      ok: true, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { n: n, Dmax: Dmax, Dmin: Dmin, L: L, C: C, ipk: ipkL, Vds: Vds, mode: 'CCM' }
    };
  }

  /* =========================================================
     半桥（Half-Bridge）
     ========================================================= */
  function halfbridge(p) {
    var errs = [];
    var vinMin = p.vinMin, vinMax = p.vinMax, vout = p.vout, io = p.iout, f = p.fsw;
    var dmaxSet = p.dmax == null ? 0.45 : p.dmax;
    var r = p.ripple == null ? 0.3 : p.ripple;
    var vf = p.vf == null ? 0.5 : p.vf;
    var eff = p.eff == null ? 0.85 : p.eff;
    var dvPct = p.dvout == null ? 1 : p.dvout;

    if (!(vinMin > 0) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('Vin,min / Vout / Iout / fsw 必须大于 0');
    if (!(vinMax >= vinMin)) errs.push('Vin,max 不能小于 Vin,min');
    if (dmaxSet > 0.5) errs.push('半桥每管占空比必须 ≤ 50 %，否则上下管重叠导通会直通');
    if (!(r > 0.02 && r < 1)) errs.push('纹波系数 r 应在 0.02 ~ 1 之间');
    if (errs.length) return { ok: false, errs: errs };

    var n = p.n > 0 ? p.n : dmaxSet * vinMin / (vout + vf);        // Np / Ns
    var Dmax = n * (vout + vf) / vinMin;
    var Dmin = n * (vout + vf) / vinMax;
    if (Dmax >= 0.5) return { ok: false, errs: ['每管占空比已达 ' + pct(Dmax).v + ' %，请减小匝比或提高 Vin,min'] };

    var dIL = r * io, T = 1 / f;
    var L = (vout + vf) * (1 - 2 * Dmin) / (2 * dIL * f);
    var ipkL = io + dIL / 2, ivlL = io - dIL / 2;
    var ipri = io / n, ipriPk = ipkL / n;
    var irmsPri = ipri * Math.sqrt(2 * Dmax);
    var Vds = vinMax;
    var vrr = vinMax / n;                          // 全波整流，每管承受 Vin/n
    var dv = vout * dvPct / 100;
    var C = dIL / (16 * f * dv);
    var pin = (vout + vf) * io / eff;
    var ap = apXf(vinMin / 2, Dmax, T, irmsPri, true);   // 双极性磁化，初级电压为 Vin/2
    // 隔直电容：按允许 5 % 的 Vin/2 压降估算
    var dvb = 0.05 * vinMin / 2;
    var Cb = ipri * Dmax / (f * dvb);

    var rows = [];
    row(rows, '匝比 n = N<sub>p</sub>/N<sub>s</sub>', { v: n.toFixed(2), u: '' }, '初级半个桥臂电压为 Vin/2', true);
    row(rows, '每管占空比 D<sub>max</sub>', pct(Dmax), 'Vin,min 工况，必须 &lt; 50 %', true);
    row(rows, '最小占空比 D<sub>min</sub>', pct(Dmin), 'Vin,max 工况');
    row(rows, '输出电感 L', eng(L, 'H'), '两管都不导通时电感向负载续流', true);
    row(rows, '电感纹波电流 ΔI<sub>L</sub>', eng(dIL, 'A'), '纹波频率是 2·f<sub>sw</sub>');
    row(rows, '电感峰值电流', eng(ipkL, 'A'), '决定电感饱和电流');
    row(rows, '初级峰值电流', eng(ipriPk, 'A'), 'I<sub>out</sub>/n，是推挽/全桥的两倍');
    row(rows, '初级有效值电流', eng(irmsPri, 'A'), 'I<sub>out</sub>/n · √(2D)');
    row(rows, '隔直电容 C<sub>b</sub>', eng(Cb, 'F'), '串在初级回路，承受全部初级电流，只允许很小的交流压降', true);
    row(rows, '输出电容 C', eng(C, 'F'), '容性纹波，另需叠加 ESR 项', true);
    row(rows, '变压器 AP 值', { v: ap.toFixed(2), u: 'cm⁴' }, '双向磁化，磁芯利用率高');
    row(rows, '建议磁芯', { v: coreHint(ap), u: '' }, 'Bm 可取 0.25 ~ 0.3 T');
    row(rows, '输入功率', eng(pin, 'W'), 'η = ' + pct(eff).v + ' %');

    var stress = [];
    row(stress, '开关管 V<sub>DS</sub>', eng(Vds, 'V'), '每管只承受 Vin，是半桥相对推挽的最大优势');
    row(stress, '开关管有效值电流', eng(irmsPri, 'A'), '同样功率下是推挽/全桥的 2 倍，低压大电流时不利');
    row(stress, '整流二极管反压', eng(vrr, 'V'), '全波整流，每管承受 Vin/n');
    row(stress, '输出二极管平均电流', eng(io, 'A'), '两只整流管各承担一半');
    row(stress, '分压电容纹波电流', eng(irmsPri, 'A'), '两个串联的输入分压电容要能承受全部初级电流');

    var checks = [];
    check(checks, Dmax < 0.5 ? 'ok' : 'bad', '每管占空比 ' + pct(Dmax).v + ' %（上限 50 %）');
    check(checks, Vds < 650 ? 'ok' : 'warn', '开关管承受 Vin,max = ' + eng(Vds, 'V').v + ' V，' + (Vds < 650 ? '650 V 器件可用' : '需要 800 / 900 V 器件'));
    check(checks, 'ok', '隔直电容 C<sub>b</sub> 自动吸收两半周期的伏秒差，<b>不会偏磁</b>——这是半桥相对推挽的关键优势');
    check(checks, r >= 0.2 && r <= 0.5 ? 'ok' : 'warn', '纹波系数 r = ' + r.toFixed(2));
    check(checks, ap > 0.05 ? 'ok' : 'warn', 'AP = ' + ap.toFixed(2) + ' cm⁴ → ' + coreHint(ap));

    var waves = [];
    waves.push({ title: '初级电流 i<sub>p</sub>', unit: 'A', lines: [{ name: 'ip', color: '#3ad9c0', pts: altWave(T, Dmax, ipkL / n) }] });
    waves.push({ title: '初级电压 v<sub>AB</sub>', unit: 'V', lines: [{ name: 'vAB', color: '#6aaefc', pts: altWave(T, Dmax, vinMin / 2) }] });
    waves.push({ title: '输出电感电流 i<sub>L</sub>', unit: 'A', lines: [{ name: 'iL', color: '#f5b942', pts: trapWave(T / 2, 2 * Dmax, ivlL, ipkL, 4) }] });

    return {
      ok: true, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { n: n, Dmax: Dmax, Dmin: Dmin, L: L, C: C, Cb: Cb, ipk: ipkL, Vds: Vds, mode: 'CCM' }
    };
  }

  /* =========================================================
     全桥（Full-Bridge）
     ========================================================= */
  function fullbridge(p) {
    var errs = [];
    var vinMin = p.vinMin, vinMax = p.vinMax, vout = p.vout, io = p.iout, f = p.fsw;
    var dmaxSet = p.dmax == null ? 0.45 : p.dmax;
    var r = p.ripple == null ? 0.3 : p.ripple;
    var vf = p.vf == null ? 0.5 : p.vf;
    var eff = p.eff == null ? 0.85 : p.eff;
    var dvPct = p.dvout == null ? 1 : p.dvout;

    if (!(vinMin > 0) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('Vin,min / Vout / Iout / fsw 必须大于 0');
    if (!(vinMax >= vinMin)) errs.push('Vin,max 不能小于 Vin,min');
    if (dmaxSet > 0.5) errs.push('全桥每管占空比必须 ≤ 50 %，且同一桥臂必须留死区');
    if (!(r > 0.02 && r < 1)) errs.push('纹波系数 r 应在 0.02 ~ 1 之间');
    if (errs.length) return { ok: false, errs: errs };

    var n = p.n > 0 ? p.n : 2 * dmaxSet * vinMin / (vout + vf);
    var Dmax = n * (vout + vf) / (2 * vinMin);
    var Dmin = n * (vout + vf) / (2 * vinMax);
    if (Dmax >= 0.5) return { ok: false, errs: ['每管占空比已达 ' + pct(Dmax).v + ' %，请减小匝比或提高 Vin,min'] };

    var dIL = r * io, T = 1 / f;
    var L = (vout + vf) * (1 - 2 * Dmin) / (2 * dIL * f);
    var ipkL = io + dIL / 2, ivlL = io - dIL / 2;
    var ipri = io / n, ipriPk = ipkL / n;
    var irmsPri = ipri * Math.sqrt(2 * Dmax);
    var Vds = vinMax;
    var vrr = 2 * vinMax / n;                      // 全桥整流：每管 2·Vin/n
    var dv = vout * dvPct / 100;
    var C = dIL / (16 * f * dv);
    var pin = (vout + vf) * io / eff;
    var ap = apXf(vinMin, Dmax, T, irmsPri, true);       // 双极性磁化
    var dvb = 0.05 * vinMin / 2;
    var Cb = ipri * Dmax / (f * dvb);

    var rows = [];
    row(rows, '匝比 n = N<sub>p</sub>/N<sub>s</sub>', { v: n.toFixed(2), u: '' }, '初级承受 ±Vin，同样匝比下输出是半桥的两倍', true);
    row(rows, '每管占空比 D<sub>max</sub>', pct(Dmax), 'Vin,min 工况；对角两管同时导通', true);
    row(rows, '最小占空比 D<sub>min</sub>', pct(Dmin), 'Vin,max 工况');
    row(rows, '输出电感 L', eng(L, 'H'), '纹波频率 2·f<sub>sw</sub>', true);
    row(rows, '电感纹波电流 ΔI<sub>L</sub>', eng(dIL, 'A'), 'r = ΔI<sub>L</sub> / I<sub>out</sub>');
    row(rows, '电感峰值电流', eng(ipkL, 'A'), '决定电感饱和电流');
    row(rows, '初级峰值电流', eng(ipriPk, 'A'), '同功率下只有半桥的一半');
    row(rows, '初级有效值电流', eng(irmsPri, 'A'), 'I<sub>out</sub>/n · √(2D)');
    row(rows, '隔直电容 C<sub>b</sub>', eng(Cb, 'F'), '抑制变压器偏磁，按 5 % 压降估算', true);
    row(rows, '输出电容 C', eng(C, 'F'), '容性纹波，另需叠加 ESR 项', true);
    row(rows, '变压器 AP 值', { v: ap.toFixed(2), u: 'cm⁴' }, '双向磁化，磁芯利用率最高');
    row(rows, '建议磁芯', { v: coreHint(ap), u: '' }, 'Bm 可取 0.25 ~ 0.3 T');
    row(rows, '输入功率', eng(pin, 'W'), 'η = ' + pct(eff).v + ' %');

    var stress = [];
    row(stress, '开关管 V<sub>DS</sub>', eng(Vds, 'V'), '每管承受 Vin，与半桥相同');
    row(stress, '开关管有效值电流', eng(irmsPri, 'A'), '同功率下是半桥的一半，这是全桥做大功率的根本原因');
    row(stress, '整流二极管反压', eng(vrr, 'V'), '全桥整流，每管承受 2·Vin/n');
    row(stress, '输出二极管平均电流', eng(io, 'A'), '四只整流管两两并联导通');
    row(stress, '直通风险', { v: '高', u: '' }, '同一桥臂上下管必须插入死区，否则 Vin 直接短路');

    var checks = [];
    check(checks, Dmax < 0.5 ? 'ok' : 'bad', '每管占空比 ' + pct(Dmax).v + ' %（上限 50 %，同时保证死区）');
    check(checks, Vds < 650 ? 'ok' : 'warn', '开关管承受 Vin,max = ' + engs(Vds, 'V'));
    check(checks, 'ok', '四个开关分担电流，' + engs(pin, 'W') + ' 场合每管的电流应力最小，适合大功率');
    check(checks, 'warn', '全桥同样存在<b>偏磁</b>风险：两组管子的伏秒必须严格对称，需隔直电容或峰值电流模式控制');
    check(checks, r >= 0.2 && r <= 0.5 ? 'ok' : 'warn', '纹波系数 r = ' + r.toFixed(2));

    var waves = [];
    waves.push({ title: '桥臂电压 v<sub>AB</sub>', unit: 'V', lines: [{ name: 'vAB', color: '#6aaefc', pts: altWave(T, Dmax, vinMin) }] });
    waves.push({ title: '初级电流 i<sub>p</sub>', unit: 'A', lines: [{ name: 'ip', color: '#3ad9c0', pts: altWave(T, Dmax, ipkL / n) }] });
    waves.push({ title: '输出电感电流 i<sub>L</sub>', unit: 'A', lines: [{ name: 'iL', color: '#f5b942', pts: trapWave(T / 2, 2 * Dmax, ivlL, ipkL, 4) }] });

    return {
      ok: true, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { n: n, Dmax: Dmax, Dmin: Dmin, L: L, C: C, Cb: Cb, ipk: ipkL, Vds: Vds, mode: 'CCM' }
    };
  }

  /* =========================================================
     LLC 谐振（半桥 LLC，基波近似）
     ========================================================= */
  function llcGain(fn, k, q) {
    var a = 1 + k * (1 - 1 / (fn * fn));
    var b = q * (fn - 1 / fn);
    return 1 / Math.sqrt(a * a + b * b);
  }

  /** 在给定 Q 下，找增益等于 M 的工作频率比 fn */
  function llcSolve(M, k, q) {
    var lo = 0.4, hi = 2.5, N = 2400, i, best = NaN, bestD = 1e9;
    var arr = [], fn, g;
    for (i = 0; i <= N; i++) {
      fn = lo + (hi - lo) * i / N;
      arr.push([fn, llcGain(fn, k, q)]);
    }
    // 优先取 fn ≥ 1（感性区、ZVS）上的交点，再退回 fn < 1 的交点
    for (i = 0; i < arr.length - 1; i++) {
      g = arr[i][1];
      if (arr[i][0] >= 1 && (g - M) * (arr[i + 1][1] - M) <= 0) return arr[i][0];
    }
    for (i = 0; i < arr.length - 1; i++) {
      g = arr[i][1];
      if ((g - M) * (arr[i + 1][1] - M) <= 0) {
        if (Math.abs(g - M) < bestD) { bestD = Math.abs(g - M); best = arr[i][0]; }
      }
    }
    return best;
  }

  function llc(p) {
    var errs = [];
    var vinNom = p.vinNom, vinMin = p.vinMin, vinMax = p.vinMax, vout = p.vout, io = p.iout, fr = p.fr;
    var k = p.k == null ? 6 : p.k;
    var q = p.q == null ? 0.4 : p.q;
    var vf = p.vf == null ? 0.5 : p.vf;

    if (!(vinNom > 0) || !(vout > 0) || !(io > 0) || !(fr > 0)) errs.push('Vin,nom / Vout / Iout / fr 必须大于 0');
    if (!(vinMin > 0) || !(vinMax >= vinMin)) errs.push('Vin,min 与 Vin,max 需要合理取值');
    if (!(k >= 1.5 && k <= 20)) errs.push('电感比 k = Lm/Lr 应在 1.5 ~ 20 之间（常用 4 ~ 10）');
    if (!(q > 0.05 && q < 1.2)) errs.push('品质因数 Q 应在 0.05 ~ 1.2 之间（满载常用 0.3 ~ 0.5）');
    if (errs.length) return { ok: false, errs: errs };

    var n = p.n > 0 ? p.n : vinNom / (2 * (vout + vf));     // Np / Ns（半桥）
    var Rout = vout / io;
    var Rac = 8 / (Math.PI * Math.PI) * n * n * Rout;
    var Z0 = q * Rac;
    var Lr = Z0 / (2 * Math.PI * fr);
    var Cr = 1 / (2 * Math.PI * fr * Z0);
    var Lm = k * Lr;
    var T = 1 / fr;

    var Mmax = 2 * n * (vout + vf) / vinMin;
    var Mmin = 2 * n * (vout + vf) / vinMax;
    var fnMax = llcSolve(Mmax, k, q);          // Vin,min → 需要最大增益
    var fnMin = llcSolve(Mmin, k, q);          // Vin,max → 需要最小增益
    var peak = 0, fnPeak = 1;
    for (var i = 0; i <= 400; i++) {
      var fn = 0.4 + 1.6 * i / 400, g = llcGain(fn, k, q);
      if (g > peak) { peak = g; fnPeak = fn; }
    }

    var ipk = Math.PI * io / (2 * n);          // 次级电流峰值折算到初级
    var ilmpk = vinNom / (4 * Lm * fr);
    var vcrpk = vinNom / 2 + ipk / (2 * Math.PI * fr * Cr);

    var rows = [];
    row(rows, '匝比 n = N<sub>p</sub>/N<sub>s</sub>', { v: n.toFixed(2), u: '' }, '取标称输入时增益 M = 1（谐振点）', true);
    row(rows, '折算负载 R<sub>ac</sub>', eng(Rac, 'Ω'), 'R<sub>ac</sub> = (8/π²)·n²·R<sub>out</sub>，基波近似', true);
    row(rows, '谐振电感 L<sub>r</sub>', eng(Lr, 'H'), '标称频率下的谐振电感（含变压器漏感）', true);
    row(rows, '谐振电容 C<sub>r</sub>', eng(Cr, 'F'), '承受几乎全部初级的交流电压', true);
    row(rows, '励磁电感 L<sub>m</sub>', eng(Lm, 'H'), 'k = Lm/Lr = ' + k.toFixed(1) + '，决定 ZVS 与增益范围');
    row(rows, '谐振频率 f<sub>r</sub>', eng(fr, 'Hz'), '由 L<sub>r</sub>、C<sub>r</sub> 决定');
    row(rows, '特性阻抗 Z<sub>0</sub>', eng(Z0, 'Ω'), 'Z<sub>0</sub> = √(L<sub>r</sub>/C<sub>r</sub>)');
    row(rows, '最大增益 M<sub>max</sub>', { v: Mmax.toFixed(2), u: '' }, 'Vin,min 时需要的增益，必须小于峰值增益', true);
    row(rows, '最小增益 M<sub>min</sub>', { v: Mmin.toFixed(2), u: '' }, 'Vin,max 时需要的增益');
    row(rows, '工作频率比 f<sub>n</sub>（Vin,min）', { v: isNaN(fnMax) ? '不可达' : fnMax.toFixed(2), u: '' }, '低于 1 表示进入容性区，必须避免长时间工作');
    row(rows, '工作频率比 f<sub>n</sub>（Vin,max）', { v: isNaN(fnMin) ? '不可达' : fnMin.toFixed(2), u: '' }, '轻载时会继续往高频跑');
    row(rows, '峰值增益（Q = ' + q.toFixed(2) + '）', { v: peak.toFixed(2), u: '' }, '出现在 f<sub>n</sub> = ' + fnPeak.toFixed(2) + ' 附近');
    row(rows, '初级电流峰值', eng(ipk, 'A'), '次级正弦电流峰值折算到初级');
    row(rows, '励磁电流峰值', eng(ilmpk, 'A'), '决定 ZVS 能量与关断损耗');
    row(rows, '谐振电容峰值电压', eng(vcrpk, 'V'), 'Cr 的耐压与纹波电流校核依据');
    row(rows, '输出电容 C', eng(io / (4 * fr * vout * 0.01), 'F'), 'LLC 输出电流是脉冲，电容按纹波要求估算', true);

    var stress = [];
    row(stress, '开关管 V<sub>DS</sub>', eng(vinMax, 'V'), '半桥结构，每管承受 Vin');
    row(stress, '初级有效值电流', eng(ipk / Math.SQRT2, 'A'), '谐振电流近似正弦');
    row(stress, '谐振电容电压', eng(vcrpk, 'V'), 'Cr 上叠加直流分量 Vin/2');
    row(stress, '整流二极管反压', eng(2 * vout, 'V'), '全波整流，每管承受约 2·Vout');
    row(stress, '整流二极管电流', engs(io, 'A'), '正弦半波，峰值 ' + eng(Math.PI * io / 2, 'A'));

    var checks = [];
    check(checks, !isNaN(fnMax) && !isNaN(fnMin) ? 'ok' : 'bad', isNaN(fnMax)
      ? 'Vin,min 时所需增益 ' + Mmax.toFixed(2) + ' 超过峰值增益 ' + peak.toFixed(2) + '：请减小 k、减小 Q 或降低匝比'
      : '全输入范围内都能找到工作点，增益范围 ' + Mmin.toFixed(2) + ' ~ ' + Mmax.toFixed(2));
    check(checks, fnMin > 1 || isNaN(fnMin) ? 'ok' : 'warn', fnMin > 1 || isNaN(fnMin)
      ? '额定与高压工况都工作在 f<sub>n</sub> &gt; 1 的感性区，可实现 ZVS'
      : 'Vin,max 时 f<sub>n</sub> 会降到 1 以下进入容性区，ZVS 丢失且可能反向恢复炸管');
    check(checks, 'ok', 'ZVS 由励磁电流保证：关断前 i<sub>Lm</sub> 峰值 ' + engs(ilmpk, 'A') + ' 需要足够的死区时间');
    check(checks, k >= 4 && k <= 10 ? 'ok' : 'warn', 'k = ' + k.toFixed(1) + (k < 4 ? '：Lm 太小，励磁环流大、导通损耗高' : k > 10 ? '：增益范围窄，难以覆盖宽输入' : '：兼顾增益范围与环流损耗'));
    check(checks, 'warn', '<b>变频控制</b>：开关频率随负载与输入变化，EMI 滤波器要按整个工作频段设计，并复核轻载不会掉进容性区（f<sub>n</sub> &lt; 1）');

    var waves = [];
    var lp = [], lm = [], steps = 160;
    for (var c = 0; c < 2; c++) {
      for (var s = 0; s <= steps; s++) {
        var ph = s / steps, tx = (c + ph) * T;
        var s1 = Math.sin(2 * Math.PI * ph);
        var tri = (ph < 0.5 ? (ph / 0.5) : (1 - (ph - 0.5) / 0.5)) * 2 - 1;
        lp.push([tx, ipk * s1 + ilmpk * tri]);
        lm.push([tx, ilmpk * tri]);
      }
    }
    waves.push({ title: '谐振电流 i<sub>Lr</sub> 与励磁电流 i<sub>Lm</sub>', unit: 'A', lines: [
      { name: 'iLr', color: '#3ad9c0', pts: lp },
      { name: 'iLm', color: '#f5b942', pts: lm }
    ] });

    // 增益曲线：只画工作区间（fn 0.6 ~ 1.8），并把轻载曲线的尖峰截断在 M = 3，
    // 否则空载曲线的谐振尖峰会到 50 以上，把满载曲线压成一条直线。
    var g1 = [], g2 = [], gH = [], gL = [], N = 240, MCLAMP = 3;
    var FN0 = 0.6, FN1 = 1.8;
    for (var j = 0; j <= N; j++) {
      var fx = FN0 + (FN1 - FN0) * j / N;
      g1.push([fx, Math.min(llcGain(fx, k, q), MCLAMP)]);
      g2.push([fx, Math.min(llcGain(fx, k, q / 5), MCLAMP)]);
      gH.push([fx, Mmax]);
      gL.push([fx, Mmin]);
    }
    waves.push({ title: '电压增益曲线 M(f<sub>n</sub>)　纵轴截断在 M = 3', unit: '', xLabel: 'f / fr', xUnit: '', lines: [
      { name: 'Q=' + (q / 5).toFixed(2) + ' 轻载', color: '#f5b942', pts: g2 },
      { name: 'Q=' + q.toFixed(2) + ' 满载', color: '#3ad9c0', pts: g1 },
      { name: 'Mmax 需求', color: '#7d8899', pts: gH },
      { name: 'Mmin 需求', color: '#5a6474', pts: gL }
    ] });

    return {
      ok: true, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { n: n, Lr: Lr, Cr: Cr, Lm: Lm, Mmax: Mmax, Mmin: Mmin, mode: 'ZVS' }
    };
  }

  /* =========================================================
     移相全桥（PSFB）
     ========================================================= */
  function psfb(p) {
    var errs = [];
    var vinMin = p.vinMin, vinMax = p.vinMax, vout = p.vout, io = p.iout, f = p.fsw;
    var dmaxSet = p.dmax == null ? 0.45 : p.dmax;
    var r = p.ripple == null ? 0.3 : p.ripple;
    var vf = p.vf == null ? 0.5 : p.vf;
    var eff = p.eff == null ? 0.85 : p.eff;
    var dvPct = p.dvout == null ? 1 : p.dvout;
    var lr = p.lr == null ? 20e-6 : p.lr;      // 谐振电感（含漏感）
    var coss = p.coss == null ? 500 : p.coss;  // pF

    if (!(vinMin > 0) || !(vout > 0) || !(io > 0) || !(f > 0)) errs.push('Vin,min / Vout / Iout / fsw 必须大于 0');
    if (!(vinMax >= vinMin)) errs.push('Vin,max 不能小于 Vin,min');
    if (dmaxSet > 0.48) errs.push('移相全桥每管占空比必须小于 48 %（需要给换流与死区留时间）');
    if (!(lr > 0)) errs.push('谐振电感 L<sub>r</sub> 必须大于 0');
    if (errs.length) return { ok: false, errs: errs };

    var n = p.n > 0 ? p.n : 2 * dmaxSet * vinMin / (vout + vf);
    var Dmax = n * (vout + vf) / (2 * vinMin);
    var Dmin = n * (vout + vf) / (2 * vinMax);
    if (Dmax >= 0.5) return { ok: false, errs: ['每管占空比已达 ' + pct(Dmax).v + ' %，请减小匝比或提高 Vin,min'] };

    var dIL = r * io, T = 1 / f;
    var L = (vout + vf) * (1 - 2 * Dmin) / (2 * dIL * f);
    var ipkL = io + dIL / 2, ivlL = io - dIL / 2;
    var ipri = io / n;
    var irmsPri = ipri * Math.sqrt(2 * Dmax);
    var Vds = vinMax;
    var vrr = 2 * vinMax / n;
    var C = dIL / (16 * f * (vout * dvPct / 100));
    var pin = (vout + vf) * io / eff;

    var CossF = coss * 1e-12;
    var Ezvs = 0.5 * lr * ipri * ipri;             // 满载可用的 ZVS 能量
    var Eneed = CossF * vinMax * vinMax;           // 滞后桥臂换流所需能量（两只 Coss 充到 Vin）
    var izvs = vinMax * Math.sqrt(2 * CossF / lr);
    var tdead = 2 * CossF * vinMax / Math.max(ipri, 1e-6);   // 粗略的死区下限
    var dLoss = 2 * lr * ipri * f / vinMin;      // 占空比丢失（近似）

    var rows = [];
    row(rows, '匝比 n = N<sub>p</sub>/N<sub>s</sub>', { v: n.toFixed(2), u: '' }, '', true);
    row(rows, '每管占空比 D<sub>max</sub>', pct(Dmax), 'Vin,min 工况（移相角最大）', true);
    row(rows, '最小占空比 D<sub>min</sub>', pct(Dmin), 'Vin,max 工况（移相角最小）');
    row(rows, '占空比丢失 ΔD', pct(Math.max(0, dLoss)), '换流期间次级失去方波，实际有效占空比更小');
    row(rows, '输出电感 L', eng(L, 'H'), '按 Vin,max 计算', true);
    row(rows, '电感纹波电流 ΔI<sub>L</sub>', eng(dIL, 'A'), '纹波频率 2·f<sub>sw</sub>');
    row(rows, '电感峰值电流', eng(ipkL, 'A'), '');
    row(rows, '初级峰值电流', eng(ipri * (1 + r / 2), 'A'), '功率传输段的最大初级电流');
    row(rows, '初级有效值电流', eng(irmsPri, 'A'), '');
    row(rows, 'ZVS 可用能量', eng(Ezvs, 'J'), '½·L<sub>r</sub>·I<sub>p</sub>²（满载）');
    row(rows, 'ZVS 需要能量', eng(Eneed, 'J'), 'C<sub>oss</sub>·Vin²，两只管子各充到 Vin', true);
    row(rows, 'ZVS 最小初级电流', eng(izvs, 'A'), '低于此电流滞后桥臂失去 ZVS');
    row(rows, '建议死区时间', eng(tdead, 's'), '滞后桥臂换流时间的下限', true);
    row(rows, '输出电容 C', eng(C, 'F'), '');
    row(rows, '输入功率', eng(pin, 'W'), 'η = ' + pct(eff).v + ' %');

    var stress = [];
    row(stress, '开关管 V<sub>DS</sub>', eng(Vds, 'V'), '每管承受 Vin，另加换流振铃');
    row(stress, '开关管有效值电流', eng(irmsPri, 'A'), '四个管子分担，同功率下电流应力最小');
    row(stress, '整流二极管反压', eng(vrr, 'V'), '全桥整流，每管承受 2·Vin/n，换流振铃需 RC 吸收');
    row(stress, '输出二极管平均电流', eng(io, 'A'), '四只整流管两两并联');
    row(stress, '滞后桥臂 ZVS 裕量', { v: Ezvs > Eneed ? '满足' : '不足', u: '' }, '轻载时能量按 I² 下降，最先失去 ZVS');

    var checks = [];
    check(checks, Ezvs > Eneed ? 'ok' : 'warn', Ezvs > Eneed
      ? '满载时 ½·L<sub>r</sub>·I² = ' + engs(Ezvs, 'J') + ' &gt; C<sub>oss</sub>·Vin²，滞后桥臂可 ZVS'
      : '满载 ZVS 能量不足：增大 L<sub>r</sub>、减小 C<sub>oss</sub> 或降低 Vin');
    check(checks, ipri > izvs ? 'ok' : 'warn', 'ZVS 的最小负载电流约 ' + engs(izvs, 'A') + '（初级），轻载时必须接受硬开关或降频');
    check(checks, dLoss < 0.15 ? 'ok' : 'warn', '占空比丢失约 ' + pct(Math.max(0, dLoss)).v + ' %：L<sub>r</sub> 越大 ZVS 越好，但丢失也越大');
    check(checks, 'warn', '<b>轻载 ZVS 失效</b>：低于约 20 ~ 30 % 负载时滞后桥臂转为硬开关，能效标准要求的三点效率必须实测');
    check(checks, Dmax < 0.48 ? 'ok' : 'bad', '最大占空比 ' + pct(Dmax).v + ' %，需给换流留时间');

    var waves = [];
    waves.push({ title: '桥臂电压 v<sub>AB</sub>', unit: 'V', lines: [{ name: 'vAB', color: '#6aaefc', pts: altWave(T, Dmax, vinMin) }] });
    waves.push({ title: '初级电流 i<sub>p</sub>', unit: 'A', lines: [{ name: 'ip', color: '#3ad9c0', pts: altWave(T, Dmax, ipkL / n) }] });
    waves.push({ title: '输出电感电流 i<sub>L</sub>', unit: 'A', lines: [{ name: 'iL', color: '#f5b942', pts: trapWave(T / 2, 2 * Dmax, ivlL, ipkL, 4) }] });

    return {
      ok: true, rows: rows, stress: stress, checks: checks, waves: waves,
      nums: { n: n, Dmax: Dmax, L: L, C: C, Vds: Vds, mode: 'ZVS' }
    };
  }

  function coreHint(ap) {
    if (ap < 0.05) return 'EE16 / EE19';
    if (ap < 0.1) return 'EE19 / EE22';
    if (ap < 0.18) return 'EE22 / EE25';
    if (ap < 0.35) return 'EE25 / EE28';
    if (ap < 0.6) return 'EE30';
    if (ap < 1.0) return 'EE33 / EE35';
    if (ap < 1.8) return 'EE40 / EE42';
    if (ap < 3.0) return 'EE50';
    return 'EE55 以上，或提高开关频率';
  }

  /* ---------------- 波形生成 ---------------- */
  /** 梯形波：低→高在导通期，高→低在关断期，重复 n 个周期 */
  function trapWave(T, D, lo, hi, n) {
    var pts = [], steps = 120, c, k;
    for (c = 0; c < n; c++) {
      for (k = 0; k <= steps; k++) {
        var ph = k / steps, t = (c + ph) * T, v;
        if (ph <= D) v = lo + (hi - lo) * (ph / D);
        else v = hi - (hi - lo) * ((ph - D) / (1 - D));
        pts.push([t, v]);
      }
    }
    return pts;
  }

  /** 方波：导通期 vo，关断期 vf */
  function sqWave(T, D, von, voff, n) {
    var pts = [], c;
    for (c = 0; c < n; c++) {
      var t0 = c * T;
      pts.push([t0, voff]); pts.push([t0 + 0.002 * T, von]);
      pts.push([t0 + D * T, von]); pts.push([t0 + D * T + 0.002 * T, voff]);
      pts.push([t0 + T, voff]);
    }
    return pts;
  }

  /* ---------------- 导出 ---------------- */
  var API = {
    buck: buck, boost: boost, flyback: flyback,
    forward: forward, forward2: forward2, pushpull: pushpull,
    halfbridge: halfbridge, fullbridge: fullbridge, llc: llc, psfb: psfb,
    eng: eng, pct: pct, coreHint: coreHint,
    trapWave: trapWave, sqWave: sqWave, altWave: altWave, rampWave: rampWave
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SMPS = root.SMPS || {};
  root.SMPS.calc = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
