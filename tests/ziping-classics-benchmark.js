/**
 * 《子平真詮》經典古例壓測基準 + 月令人元司令分野 + 交節／時辰邊界預警測試套件（v2.7.0）
 *
 * 1. 驗證 12 則《子平真詮》《子平真詮評註》經典名造與結構古例（薛相公、雜氣正官、金狀元、宣參國、
 *    李參政、范太傅、伍朝樞、譚延闓、史量才、癸生寅月化傷為財、金水傷官見官、官逢傷透印合解）
 * 2. 驗證十二月令「人元司令分野表」完整性（每月配額合計 30 日）與交節後分日用事精準度
 * 3. 驗證 24 小時交節／立春預警（SOLAR_TERM_BOUNDARY_WARNING）與 ±15 分鐘時辰／子時預警（SHICHEN_BOUNDARY_WARNING）
 */
const assert = require('node:assert/strict');
const { computePaipan } = require('../dist/api');
const { MONTH_COMMANDER_SCHEDULE } = require('../dist/core/schools/shared');

let passed = 0;
function bench(name, fn) {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

function runPillars(year, month, day, hour, gender = 'male') {
  const res = computePaipan({
    input_mode: 'pillars',
    gender,
    direct_pillars: { year, month, day, hour },
  });
  assert.equal(res.ok, true, `paipan failed for ${year} ${month} ${day} ${hour}`);
  return res.data.multi_school_analysis;
}

// =========================================================================
// 一、《子平真詮評註》12 則經典古例壓測基準
// =========================================================================

bench('Ziping Classic 1 — 薛相公（甲申 壬申 乙巳 戊寅）：正官格・財印兩清', () => {
  const ms = runPillars('甲申', '壬申', '乙巳', '戊寅');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '正官格');
  assert.equal(gj.primaryPattern.subPattern, '正官财印双全');
  assert.ok(gj.positionAndOrderAudit.some((x) => x.includes('财印分居')));
  assert.ok(gj.poGeFactors.some((x) => x.includes('寅巳申三刑')));
  assert.equal(gj.monthCommander.available, false);
});

bench('Ziping Classic 2 — 雜氣正官（壬戌 丁未 戊申 乙卯）：未月比劫本氣不得搶格，須立雜氣正官格並檢財印緊貼', () => {
  const ms = runPillars('壬戌', '丁未', '戊申', '乙卯');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '杂气正官格');
  assert.ok(gj.positionAndOrderAudit.some((x) => x.includes('财印紧贴')));
  assert.notEqual(gj.patternStatus, '成格清纯');
});

bench('Ziping Classic 3 — 金狀元（乙卯 丁亥 丁未 庚戌）：正官格兼亥卯未三合化官為印、財印分居', () => {
  const ms = runPillars('乙卯', '丁亥', '丁未', '庚戌');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '正官格');
  assert.equal(gj.patternTransformation?.triggered, true);
  assert.equal(gj.patternTransformation?.groupLabel, '亥卯未三合木局');
  assert.ok(gj.positionAndOrderAudit.some((x) => x.includes('财印分居')));
});

bench('Ziping Classic 4 — 宣參國（己卯 辛未 壬寅 辛亥）：雜氣正官格佩印兼亥卯未三合化傷', () => {
  const ms = runPillars('己卯', '辛未', '壬寅', '辛亥');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '杂气正官格');
  assert.equal(gj.primaryPattern.subPattern, '正官佩印');
  assert.equal(gj.patternTransformation?.triggered, true);
  assert.equal(gj.patternTransformation?.groupLabel, '亥卯未三合木局');
});

bench('Ziping Classic 5 — 李參政（庚寅 乙酉 甲子 戊辰）：正官格・乙庚合煞留官取清（成格有救應）', () => {
  const ms = runPillars('庚寅', '乙酉', '甲子', '戊辰');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '正官格');
  assert.equal(gj.patternStatus, '成格有救应');
  assert.ok(gj.poGeFactors.some((x) => x.includes('官杀并透混杂')));
  assert.ok(gj.jiuYingFactors.some((x) => x.includes('去杀留官')));
});

bench('Ziping Classic 6 — 范太傅（丁丑 壬寅 己巳 丙寅）：寅月本氣甲正官立正官格，透丙印配用', () => {
  const ms = runPillars('丁丑', '壬寅', '己巳', '丙寅');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '正官格');
  assert.ok(gj.companionPatterns.some((x) => x.includes('丙(正印)')));
});

bench('Ziping Classic 7 — 伍朝樞（丁亥 丙午 壬寅 己酉）：正財格財旺生官、身弱兼須印比扶身', () => {
  const ms = runPillars('丁亥', '丙午', '壬寅', '己酉');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '正财格');
  assert.equal(gj.primaryPattern.subPattern, '财旺生官');
  assert.equal(ms.wangshuai.strengthLevel, '身弱');
  assert.ok(gj.jiuYingFactors.some((x) => x.includes('印比扶身')));
});

bench('Ziping Classic 8 — 譚延闓（己卯 丁丑 癸丑 乙卯）：雜氣七殺格・食神制殺且「財先食後」', () => {
  const ms = runPillars('己卯', '丁丑', '癸丑', '乙卯');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '杂气七杀格（偏官格）');
  assert.equal(gj.primaryPattern.subPattern, '食神制杀');
  assert.ok(gj.positionAndOrderAudit.some((x) => x.includes('财先食后')));
});

bench('Ziping Classic 9 — 史量才（己卯 丙子 庚寅 辛巳）：子月傷官格佩印兼金水傷官調候引文', () => {
  const ms = runPillars('己卯', '丙子', '庚寅', '辛巳');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '伤官格');
  assert.equal(gj.primaryPattern.subPattern, '伤官佩印');
  assert.ok(gj.classicalCitations.some((c) => c.citationId === 'zp_qihou_shangguan'));
});

bench('Ziping Classic 10 — 癸生寅月會寅午戌（戊午 甲寅 癸卯 壬戌）：三合火局化傷為財', () => {
  const ms = runPillars('戊午', '甲寅', '癸卯', '壬戌');
  const gj = ms.geju;
  assert.equal(gj.patternTransformation?.triggered, true);
  assert.equal(gj.patternTransformation?.groupLabel, '寅午戌三合火局');
  assert.equal(gj.patternTransformation?.toElement, '火');
});

bench('Ziping Classic 11 — 金水傷官見官（辛亥 庚子 庚申 丁丑）：引用調候反為秀氣特例', () => {
  const ms = runPillars('辛亥', '庚子', '庚申', '丁丑');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '伤官格');
  assert.ok(gj.primaryPattern.subPattern.includes('金水伤官见官'));
  assert.ok(gj.classicalCitations.some((c) => c.citationId === 'zp_qihou_shangguan'));
});

bench('Ziping Classic 12 — 甲生酉月官逢傷透印合解（壬申 己酉 甲寅 丁卯）：正官格透丁傷見壬印救應', () => {
  const ms = runPillars('壬申', '己酉', '甲寅', '丁卯');
  const gj = ms.geju;
  assert.equal(gj.primaryPattern.name, '正官格');
  assert.ok(gj.poGeFactors.some((x) => x.includes('伤官')));
  assert.ok(gj.jiuYingFactors.some((x) => x.includes('印星')));
});

// =========================================================================
// 二、月令人元司令分野（12 月表完整性與分日用事驗證）
// =========================================================================

bench('Month Commander Table — 十二月令配額完整性（每月合計 30 日）', () => {
  const branches = ['寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子', '丑'];
  assert.equal(Object.keys(MONTH_COMMANDER_SCHEDULE).length, 12);
  for (const br of branches) {
    const spec = MONTH_COMMANDER_SCHEDULE[br];
    assert.ok(spec, `Missing MONTH_COMMANDER_SCHEDULE for ${br}`);
    const totalDays = spec.segments.reduce((sum, s) => sum + s.days, 0);
    assert.equal(totalDays, 30, `${br}月配額總日數須為 30 日，實為 ${totalDays}`);
  }
});

bench('Month Commander Runtime — 未月三段分野（丁9日 → 乙3日 → 己18日）精準切換與原子證據鏈上鏈', () => {
  // 1980-07-10（小暑後 ~3 天）=> 丁火餘氣司令
  const rEarly = computePaipan({ birthday: '1980-07-10', birth_time: '10:00', gender: 'male', longitude: 120.45, timezone_id: 'Asia/Taipei' });
  const cEarly = rEarly.data.multi_school_analysis.geju.monthCommander;
  assert.equal(cEarly.available, true);
  assert.equal(cEarly.commanderStem, '丁');
  assert.equal(cEarly.phaseLabel, '余气司令');

  // 1980-07-16 09:55（小暑後 ~9.1 天）=> 乙木中氣司令
  const rMid = computePaipan({ birthday: '1980-07-16', birth_time: '09:55', gender: 'male', longitude: 120.45, timezone_id: 'Asia/Taipei' });
  const cMid = rMid.data.multi_school_analysis.geju.monthCommander;
  assert.equal(cMid.available, true);
  assert.equal(cMid.commanderStem, '乙');
  assert.equal(cMid.phaseLabel, '中气司令');
  assert.ok(
    rMid.data.multi_school_analysis.geju.verifiedClaims[0].chartEvidence.some((e) => e.includes('人元司令分野')),
    'GeJu verifiedClaims must include 人元司令分野 evidence'
  );

  // 1980-07-25（小暑後 ~18 天）=> 己土本氣司令
  const rLate = computePaipan({ birthday: '1980-07-25', birth_time: '10:00', gender: 'male', longitude: 120.45, timezone_id: 'Asia/Taipei' });
  const cLate = rLate.data.multi_school_analysis.geju.monthCommander;
  assert.equal(cLate.available, true);
  assert.equal(cLate.commanderStem, '己');
  assert.equal(cLate.phaseLabel, '本气司令');
});

// =========================================================================
// 三、交節／立春 24 小時 & 時辰邊界 ±15 分鐘自動預警
// =========================================================================

bench('Boundary Alert 1 — 立春前 1.5 小時＋時辰邊界 ±7 分鐘同時觸發雙高風險預警', () => {
  // 2024 立春在 2024-02-04 16:27；15:05 嘉義真太陽時約 14:53（距 15:00 未申交界僅 7 分鐘，且距立春僅 ~1.5 小時）
  const r = computePaipan({
    birthday: '2024-02-04',
    birth_time: '15:05',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
  });
  const flags = r.data.multi_school_analysis.synthesis.epistemicBoundaries.uncertaintyFlags;
  const stFlag = flags.find((f) => f.code === 'SOLAR_TERM_BOUNDARY_WARNING');
  const scFlag = flags.find((f) => f.code === 'SHICHEN_BOUNDARY_WARNING');
  assert.ok(stFlag && stFlag.severity === 'high' && stFlag.description.includes('立春'), `Missing high Lichun warning: ${JSON.stringify(flags)}`);
  assert.ok(scFlag && scFlag.description.includes('15:00'), `Missing ShiChen 15:00 warning: ${JSON.stringify(flags)}`);
});

bench('Boundary Alert 2 — 子時換日界線（23:55／00:05）觸發 high 級 SHICHEN_BOUNDARY_WARNING', () => {
  const r = computePaipan({
    birthday: '1990-05-15',
    birth_time: '00:05',
    gender: 'male',
    use_true_solar_time: false,
    timezone_id: 'Asia/Taipei',
  });
  const flags = r.data.multi_school_analysis.synthesis.epistemicBoundaries.uncertaintyFlags;
  const scFlag = flags.find((f) => f.code === 'SHICHEN_BOUNDARY_WARNING');
  assert.ok(scFlag && scFlag.severity === 'high' && scFlag.description.includes('00:00'), `Expected high Zi-hour warning: ${JSON.stringify(flags)}`);
});

bench('Boundary Alert 3 — 非交界常規盤（1980-07-16 09:55 嘉義）不得誤報交節或時辰邊界預警', () => {
  const r = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
  });
  const flags = r.data.multi_school_analysis.synthesis.epistemicBoundaries.uncertaintyFlags;
  assert.equal(flags.some((f) => f.code === 'SOLAR_TERM_BOUNDARY_WARNING'), false);
  assert.equal(flags.some((f) => f.code === 'SHICHEN_BOUNDARY_WARNING'), false);
});

console.log(`\nZiping classics benchmark + month commander + boundary alerts: ${passed}/${passed} passed`);
