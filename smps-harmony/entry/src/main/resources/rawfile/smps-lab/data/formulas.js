/* ===========================================================
   data/formulas.js — 公式速查表
   分组：基础 / 器件 / 磁学 / 损耗与热 / 环路 / 单位换算
   =========================================================== */
(function (root) {
  'use strict';
  var F = root.SMPS && root.SMPS.frac ? root.SMPS.frac : function (a, b) {
    return '<span class="frac"><span>' + a + '</span><span>' + b + '</span></span>';
  };

  var groups = [
    {
      id: 'base', name: '基础关系', items: [
        { n: '伏秒平衡', f: 'V<sub>on</sub> · t<sub>on</sub> = V<sub>off</sub> · t<sub>off</sub>', note: '稳态下电感（或变压器绕组）一个周期内的正向伏秒数等于反向伏秒数。所有拓扑的电压比都由它推出。' },
        { n: '电荷平衡（安秒平衡）', f: 'ΔQ<sub>on</sub> = ΔQ<sub>off</sub>', note: '电容在一个周期内充入的电荷等于放出的电荷，否则电压会漂移。ΔQ = I · t，故也称"安秒平衡"。' },
        { n: '电感电压', f: 'V<sub>L</sub> = L · ' + F('di', 'dt'), note: '电感电流不能突变，这是所有开关电源波形分析的起点。' },
        { n: '电容电流', f: 'i<sub>C</sub> = C · ' + F('dv', 'dt'), note: '电容电压不能突变。' },
        { n: '电感储能', f: 'E = ' + F('1', '2') + ' L I²', note: '反激每个周期传递的能量即 ½·Lp·(Ipk² − Iv²)。' },
        { n: '电容储能', f: 'E = ' + F('1', '2') + ' C V²', note: '保持时间（hold-up）计算的基础。' },
        { n: '纹波系数', f: 'r = ' + F('ΔI<sub>L</sub>', 'I<sub>out</sub>'), note: '工程取值 0.2 ~ 0.4。r 小 → 电感大、体积大；r 大 → 峰值电流与损耗高。' },
        { n: 'CCM / DCM 判据', f: 'CCM：I<sub>out</sub> > ' + F('ΔI<sub>L</sub>', '2'), note: '等价于 L > Lcrit。' },
        { n: '占空比与频率', f: 'T = ' + F('1', 'f<sub>sw</sub>') + '，t<sub>on</sub> = D · T', note: '' },
        { n: '能量守恒（效率）', f: 'P<sub>in</sub> = ' + F('P<sub>out</sub>', 'η'), note: '设计时先按效率反推输入功率，再算电流。' }
      ]
    },
    {
      id: 'device', name: '器件参数', items: [
        { n: '电容容抗', f: 'X<sub>C</sub> = ' + F('1', '2π f C'), note: '高频下陶瓷电容的 ESL 会主导阻抗，自谐振频率以上呈感性。' },
        { n: '电容纹波（容性）', f: 'ΔV<sub>C</sub> = ' + F('ΔI', '8 f C'), note: '三角波电流经电容后的峰峰电压。' },
        { n: '电容纹波（ESR）', f: 'ΔV<sub>ESR</sub> = ΔI · ESR', note: '低压大电流时往往比容性纹波大得多。' },
        { n: '电容寿命', f: 'L = L<sub>0</sub> · 2<sup>(T<sub>0</sub>−T)/10</sup>', note: '电解电容每降 10 ℃ 寿命翻倍（阿伦尼乌斯近似），是电源寿命的短板。' },
        { n: 'MOS 导通损耗', f: 'P<sub>cond</sub> = I<sub>rms</sub>² · R<sub>DS(on)</sub>', note: 'R<sub>DS(on)</sub> 随温度上升，100 ℃ 时约为 25 ℃ 的 1.4 ~ 1.7 倍。' },
        { n: 'MOS 开关损耗', f: 'P<sub>sw</sub> = ' + F('1', '2') + ' V<sub>DS</sub> I<sub>D</sub> (t<sub>r</sub> + t<sub>f</sub>) f<sub>sw</sub>', note: '硬开关。软开关（ZVS/ZCS）可大幅降低。' },
        { n: 'MOS 驱动损耗', f: 'P<sub>gate</sub> = Q<sub>g</sub> · V<sub>GS</sub> · f<sub>sw</sub>', note: '也包括驱动 IC 自身的静态损耗。' },
        { n: 'MOS 输出电容损耗', f: 'P<sub>oss</sub> = ' + F('1', '2') + ' C<sub>oss</sub> V<sub>DS</sub>² f<sub>sw</sub>', note: '硬开关下这部分能量全部耗散在沟道里。' },
        { n: '二极管损耗', f: 'P<sub>D</sub> = V<sub>f</sub> · I<sub>avg</sub> + R<sub>d</sub> · I<sub>rms</sub>²', note: '反向恢复损耗另计，CCM 下不可忽略。' },
        { n: '电感铜损', f: 'P<sub>cu</sub> = I<sub>rms</sub>² · DCR', note: '高频下还要考虑趋肤效应与邻近效应，用利兹线或薄铜箔。' }
      ]
    },
    {
      id: 'mag', name: '磁学与变压器', items: [
        { n: '法拉第定律', f: 'V = N · A<sub>e</sub> · ' + F('dB', 'dt'), note: '所有磁芯设计的根本公式。' },
        { n: '磁通密度（方波）', f: 'B<sub>max</sub> = ' + F('V · D · T', 'N · A<sub>e</sub>'), note: '单向励磁（反激/正激）按此校核饱和，铁氧体 100 ℃ 取 ≤ 0.3 T。' },
        { n: '电感量公式', f: 'L = ' + F('μ<sub>0</sub> μ<sub>r</sub> N² A<sub>e</sub>', 'l<sub>e</sub>'), note: '开气隙后 μ<sub>r</sub> 用有效磁导率 μ<sub>e</sub>，气隙主导时 L ∝ N²·A<sub>e</sub>/l<sub>g</sub>。' },
        { n: '气隙长度', f: 'l<sub>g</sub> ≈ ' + F('μ<sub>0</sub> N² A<sub>e</sub>', 'L'), note: '近似式（忽略磁芯磁阻）。实际要按磁芯手册的 A<sub>L</sub> 值取整。' },
        { n: '磁芯损耗（Steinmetz）', f: 'P<sub>v</sub> = k · f<sup>α</sup> · B<sup>β</sup>', note: '铁氧体 α ≈ 1.3 ~ 1.6，β ≈ 2.5 ~ 2.8。厂商会给出损耗曲线或拟合系数。' },
        { n: 'AP 法选磁芯', f: 'AP = A<sub>e</sub> · A<sub>w</sub> = ' + F('L I<sub>pk</sub> I<sub>rms</sub>', 'K<sub>w</sub> J B<sub>m</sub>'), note: 'K<sub>w</sub> 取 0.3，J 取 400 A/cm²，B<sub>m</sub> 取 0.25 T。算出 AP 后查手册选型。' },
        { n: '窗口填充率', f: 'K<sub>w</sub> = ' + F('Σ N<sub>i</sub> A<sub>cu,i</sub>', 'A<sub>w</sub>'), note: '一般 ≤ 0.3 ~ 0.4，绕线机绕制还要留余量。' },
        { n: '电流密度', f: 'J = ' + F('I<sub>rms</sub>', 'A<sub>cu</sub>'), note: '自然冷却取 300 ~ 400 A/cm²，强迫风冷可到 600 A/cm²。' },
        { n: '变压器温升', f: 'ΔT ≈ 450 · (P<sub>loss</sub>/A<sub>s</sub>)<sup>0.826</sup>', note: 'A<sub>s</sub> 为散热表面积（cm²），适用于自然对流的小型变压器粗估。' }
      ]
    },
    {
      id: 'loss', name: '损耗与热', items: [
        { n: '效率', f: 'η = ' + F('P<sub>out</sub>', 'P<sub>out</sub> + P<sub>loss</sub>'), note: '输入功率 = 输出功率 + 全部损耗。' },
        { n: '结温', f: 'T<sub>j</sub> = T<sub>a</sub> + P · (R<sub>θjc</sub> + R<sub>θcs</sub> + R<sub>θsa</sub>)', note: '任一环节估算过大都会导致实际结温超限，必须留 20 ~ 30 ℃ 裕量。' },
        { n: '热阻串联', f: 'R<sub>θja</sub> = R<sub>θjc</sub> + R<sub>θcs</sub> + R<sub>θsa</sub>', note: 'R<sub>θcs</sub> 由导热垫/硅脂决定，典型 0.5 ~ 2 ℃/W。' },
        { n: '散热器热阻', f: 'R<sub>θsa</sub> = ' + F('ΔT', 'P'), note: '自然对流铝型材大致 R<sub>θ</sub> ≈ 1/(h·A)，h ≈ 5 ~ 10 W/(m²·K)。' },
        { n: '保持时间', f: 't<sub>hold</sub> = ' + F('C · (V<sub>1</sub>² − V<sub>2</sub>²)', '2 · P<sub>out</sub>'), note: '掉电后输出维持时间，由输入电解电容决定。' },
        { n: '功率因数', f: 'PF = ' + F('P', 'V<sub>rms</sub> · I<sub>rms</sub>'), note: '无 PFC 的整流桥 + 电容输入，PF 只有 0.5 ~ 0.6。' }
      ]
    },
    {
      id: 'loop', name: '环路与控制', items: [
        { n: '穿越频率准则', f: 'f<sub>c</sub> ≈ (1/10 ~ 1/5) f<sub>sw</sub>', note: '带宽越高动态越好，但受开关纹波、采样延迟与 RHPZ 限制。' },
        { n: '相位裕度', f: 'PM = 180° + ∠G(jω<sub>c</sub>)', note: '目标 45° ~ 70°，推荐 60°。低于 45° 会有明显过冲与振铃。' },
        { n: '增益裕度', f: 'GM = −20 log|G(jω<sub>180</sub>)|', note: '目标 ≥ 10 dB。' },
        { n: 'LC 双极点', f: 'f<sub>0</sub> = ' + F('1', '2π√(LC)'), note: 'Buck/Boost 输出滤波器的谐振频率，相位在此处跌落 180°。' },
        { n: 'ESR 零点', f: 'f<sub>z</sub> = ' + F('1', '2π R<sub>ESR</sub> C'), note: '电解电容的 ESR 零点常用来抵消极点；陶瓷电容 ESR 太小，需要 Type III 补偿。' },
        { n: 'Type II 补偿', f: 'f<sub>z</sub> = ' + F('1', '2π R<sub>2</sub> C<sub>1</sub>') + '，f<sub>p</sub> = ' + F('1', '2π R<sub>2</sub> C<sub>2</sub>'), note: '一个积分极点 + 一个零点 + 一个高频极点，最常用。' },
        { n: 'Type III 补偿', f: '两个极点 + 两个零点', note: '用于陶瓷电容输出、需要更大相位提升的场合。' },
        { n: '右半平面零点', f: 'f<sub>RHP</sub> = ' + F('(1 − D)² R', '2π L'), note: 'Boost / Flyback(CCM) 特有。相位滞后 90° 且无法抵消，带宽须 ≤ fRHP/5。' },
        { n: '电流模斜率补偿', f: 'm<sub>c</sub> ≥ ' + F('1', '2') + ' · m<sub>2</sub>', note: 'm<sub>2</sub> 为关断期电感电流下降斜率：Buck 取 V<sub>out</sub>/L，Boost 取 (V<sub>out</sub>−V<sub>in</sub>)/L，反激取 VOR/L<sub>p</sub>。D > 0.5 时不加补偿会出现次谐波振荡。' }
      ]
    },
    {
      id: 'unit', name: '单位与估算', items: [
        { n: '常用前缀', f: 'p = 10⁻¹²，n = 10⁻⁹，µ = 10⁻⁶，m = 10⁻³，k = 10³，M = 10⁶', note: '' },
        { n: '开关频率与周期', f: '100 kHz → 10 µs；500 kHz → 2 µs；1 MHz → 1 µs', note: '快速心算：T(µs) = 1000 / f(kHz)。' },
        { n: '导线载流（经验）', f: '1 mm² 铜 ≈ 6 ~ 10 A（自然冷却）', note: '高频下按有效值并考虑趋肤深度 δ = 66/√f(Hz) mm（铜，100 ℃）。' },
        { n: '1 oz 铜厚', f: '35 µm', note: '大电流走线常用 2 oz（70 µm）或加铜条。' },
        { n: '空气击穿', f: '≈ 3 kV/mm（均匀场）', note: '实际按安规表查爬电距离与电气间隙，不要用这个值做设计。' },
        { n: 'dB 换算', f: '20 log(x)　功率用 10 log(x)', note: '−20 dB 即 0.1 倍，−40 dB 即 0.01 倍。' }
      ]
    }
  ];

  root.SMPS = root.SMPS || {};
  root.SMPS.formulas = groups;
})(typeof globalThis !== 'undefined' ? globalThis : this);
