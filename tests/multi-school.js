const assert = require('node:assert/strict');
const { computePaipan } = require('../dist/api');
const { lookupQiongTong } = require('../dist/core/schools/qiongtong-data');
const { STEMS, BRANCHES } = require('../dist/core/schools/shared');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

test('QiongTong table covers all 120 stem x monthBranch combinations', () => {
  let count = 0;
  for (const stem of STEMS) {
    for (const branch of BRANCHES) {
      const entry = lookupQiongTong(stem, branch);
      assert.equal(entry.stem, stem);
      assert.equal(entry.monthBranch, branch);
      assert.ok(entry.primaryStems.length >= 1, `missing primaryStems for ${stem}${branch}`);
      assert.ok(entry.principle.length > 5, `missing principle for ${stem}${branch}`);
      assert.ok(entry.classicNote.length > 5, `missing classicNote for ${stem}${branch}`);
      count++;
    }
  }
  assert.equal(count, 120);
});

test('TiaoHou: Winter Jia Wood (甲子月) prioritizes Fire (丁/丙) with critical urgency', () => {
  const res = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '壬子', month: '壬子', day: '甲寅', hour: '丙寅' },
    direct_birth_year: 1972,
    direct_qiyun_year: 4,
    now: '2026-06-01T00:00:00Z',
  });
  assert.equal(res.ok, true);
  const th = res.data.multi_school_analysis.tiaohou;
  assert.equal(th.climateDiagnosis.urgency, 'critical');
  assert.ok(th.qiongtongRule.primaryStems.includes('丁'));
  assert.ok(th.favorableElements.includes('火'));
  assert.equal(th.climateDiagnosis.temperature, '严寒');
});

test('TiaoHou: Summer Jia Wood (甲午月) prioritizes Gui Water (癸) with critical urgency', () => {
  const res = computePaipan({
    input_mode: 'pillars',
    gender: 'female',
    direct_pillars: { year: '丙午', month: '甲午', day: '甲午', hour: '庚午' },
  });
  assert.equal(res.ok, true);
  const th = res.data.multi_school_analysis.tiaohou;
  assert.equal(th.climateDiagnosis.urgency, 'critical');
  assert.ok(th.qiongtongRule.primaryStems.includes('癸'));
  assert.equal(th.climateDiagnosis.temperature, '炎热');
  assert.equal(th.grade, '欠缺·急需岁运调候');
});

test('GeJu: ZhengGuan pattern with ShangGuan damage and Yin rescue (伤官佩印救应)', () => {
  // 庚申年 己卯月 甲辰日 丁卯时 -> 卯月乙木羊刃；另测 癸亥年 辛酉月 甲子日 丁卯时 (甲生酉月正官格，时透丁火伤官，年透癸水正印救应)
  const res = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '癸亥', month: '辛酉', day: '甲子', hour: '丁卯' },
    direct_birth_year: 1983,
    direct_qiyun_year: 5,
  });
  assert.equal(res.ok, true);
  const gj = res.data.multi_school_analysis.geju;
  assert.equal(gj.primaryPattern.name, '正官格');
  assert.equal(gj.primaryPattern.direction, '顺用（吉神）');
  assert.ok(gj.poGeFactors.some((x) => x.includes('伤官')));
  assert.ok(gj.jiuYingFactors.some((x) => x.includes('印星')));
  assert.equal(gj.patternStatus, '成格有救应');
});

test('GeJu: KuiGang external pattern detection (庚辰日柱)', () => {
  const res = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '甲子', month: '丙寅', day: '庚辰', hour: '辛巳' },
  });
  assert.equal(res.ok, true);
  const gj = res.data.multi_school_analysis.geju;
  assert.ok(gj.specialPatterns.some((p) => p.name === '魁罡格'));
});

test('GeJu: Strict audit for ZaQi ZhengYin with ShangGuan & branch clash/punishment (庚申 癸未 庚寅 辛巳)', () => {
  const res = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-20T08:00:00Z',
  });
  assert.equal(res.ok, true);
  const gj = res.data.multi_school_analysis.geju;
  assert.equal(gj.primaryPattern.name, '杂气正印格');
  assert.equal(gj.patternStatus, '成格有救应');
  assert.notEqual(gj.patternStatus, '成格清纯');
  assert.equal(gj.purityLevel, '次清');
  assert.ok(gj.companionPatterns.includes('带伤官泄秀'));
  assert.ok(gj.poGeFactors.some((x) => x.includes('寅巳申三刑')));
  assert.ok(gj.poGeFactors.some((x) => x.includes('申') && x.includes('寅') && x.includes('相冲')));
  assert.ok(gj.poGeFactors.some((x) => x.includes('暗克月令未印星')));
  assert.ok(gj.poGeFactors.some((x) => x.includes('伤官')));
  assert.ok(gj.jiuYingFactors.some((x) => x.includes('巳申合')));
  assert.ok(gj.jiuYingFactors.some((x) => x.includes('护印') || x.includes('官杀通关')));
  assert.ok(gj.careerAndHierarchyNote.includes('破中有救、历练成器'));
  assert.ok(gj.classicalCitations.some((c) => c.chapter.includes('論雜氣如何取用')));
  assert.ok(gj.classicalCitations.some((c) => c.chapter.includes('論印綬')));
  assert.ok(gj.classicalCitations.some((c) => c.chapter.includes('論用神成敗救應')));
});

test('GeJu: Genuinely pure non-ZaQi chart without clash/punishment/harm earns 成格清纯, while 酉戌相害 is caught', () => {
  // 戊午 辛酉 甲寅 乙亥：酉月本气辛正官透月干，年干戊偏财生官，四支午酉寅亥无六冲无三刑无六害无伤官七杀混局
  const res = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '戊午', month: '辛酉', day: '甲寅', hour: '乙亥' },
  });
  assert.equal(res.ok, true);
  const gj = res.data.multi_school_analysis.geju;
  assert.equal(gj.primaryPattern.name, '正官格');
  assert.equal(gj.primaryPattern.subPattern, '财旺生官');
  assert.equal(gj.patternStatus, '成格清纯');
  assert.ok(gj.purityLevel === '上清' || gj.purityLevel === '清纯');
  assert.equal(gj.poGeFactors.length, 0);

  // 对照：日支换为戌（戊午 辛酉 甲戌 乙亥）即触发《子平正宗》月官逢「酉戌相害」
  const harmRes = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '戊午', month: '辛酉', day: '甲戌', hour: '乙亥' },
  });
  assert.equal(harmRes.ok, true);
  const harmGj = harmRes.data.multi_school_analysis.geju;
  assert.ok(harmGj.poGeFactors.some((x) => x.includes('酉戌相害')));
  assert.notEqual(harmGj.patternStatus, '成格清纯');
});

test('WangShuai: Three Gains, quantitative scores, and five-god roles are populated consistently', () => {
  const res = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-20T08:00:00Z',
  });
  assert.equal(res.ok, true);
  const ws = res.data.multi_school_analysis.wangshuai;
  assert.ok(ws.quantitative.totalScore > 0);
  assert.ok(ws.fiveGodsRoles.yongShen.length >= 1);
  assert.ok(ws.threeGains.deLing.detail.length > 0);
  assert.ok(ws.threeGains.deDi.detail.length > 0);
  assert.equal(ws.timingAssessment.available, true);
});

test('XinPai: Month branch falling in Day KongWang triggers Xinpai recomputation by Year branch', () => {
  // 甲子日柱 -> 旬空 戌亥；月支为亥(乙亥月)即落日空！
  const res = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '庚申', month: '丁亥', day: '甲子', hour: '戊辰' },
  });
  assert.equal(res.ok, true);
  const xp = res.data.multi_school_analysis.xinpai_wuxing.xinpai;
  assert.equal(xp.monthBranchVoid, true);
  assert.match(xp.strengthBasis, /月支亥落日空/);
  assert.equal(xp.adjacentThreeChars.length, 3);
  assert.equal(xp.adjacentThreeChars[0].isVoid, true);
  assert.equal(xp.adjacentThreeChars[0].role, '反断候选');
});

test('Taiwan WuXingPai: Detects Day Master under direct Officer/Kill attack & prescribes Resource mediator', () => {
  // 甲日主，天干透庚辛金克甲木且无水通关 -> 天干触发「日主受克」，开方药神为「水」
  const res = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '庚申', month: '戊寅', day: '甲寅', hour: '庚午' },
    direct_birth_year: 1980,
    direct_qiyun_year: 2,
    now: '2026-06-01T00:00:00Z',
  });
  assert.equal(res.ok, true);
  const wxp = res.data.multi_school_analysis.xinpai_wuxing.wuxingPai;
  assert.equal(wxp.natalStemFlow.dayMasterUnderAttack, true);
  assert.ok(wxp.prescription.stemMedicine.includes('水'));
  assert.ok(wxp.prescription.riskAlerts.some((a) => a.includes('日主受克')));
  assert.equal(wxp.timingFlow.available, true);
  assert.ok(wxp.timingFlow.liunianStemFlow);
});

test('Synthesis: Five-school verdict list, voting matrix, application matrix, and timing consensus are complete', () => {
  const res = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2027-03-05T14:05:00Z',
  });
  assert.equal(res.ok, true);
  const syn = res.data.multi_school_analysis.synthesis;
  assert.equal(syn.schoolVerdicts.length, 5);
  assert.deepEqual(
    syn.schoolVerdicts.map((v) => v.schoolKey),
    ['blind', 'tiaohou', 'geju', 'wangshuai', 'xinpai_wuxing']
  );
  assert.ok(syn.elementConsensus.priorityResolution.length > 10);
  assert.ok(syn.applicationMatrix.careerAndStatus.includes('传统格局派'));
  assert.ok(syn.applicationMatrix.smoothnessAndBenefactors.includes('调候派'));
  assert.ok(syn.applicationMatrix.concreteEventsAndRelationships.includes('真一盲派'));
  assert.equal(syn.timingConsensus.available, true);
  assert.equal(syn.timingConsensus.targetYear, 2027);
  assert.ok(syn.timingConsensus.schoolSignals.length >= 4);
  assert.ok(syn.executiveSummary.includes('五派会诊总论'));
  assert.ok(syn.citationGuidance.includes('classicalCitations'));
  assert.ok(Array.isArray(syn.blindCitations) && syn.blindCitations.length >= 2);
  for (const verdict of syn.schoolVerdicts) {
    assert.ok(Array.isArray(verdict.classicalCitations) && verdict.classicalCitations.length >= 2, `missing citations for ${verdict.schoolKey}`);
    for (const c of verdict.classicalCitations) {
      assert.ok(c.source && c.chapter && c.quote && c.explanation && c.relevance);
    }
  }
  // Verify exact Traditional Chinese quotes & no mixed Simplified chars in classicalCitations
  assert.ok(res.data.multi_school_analysis.wangshuai.classicalCitations.some((c) => c.quote.includes('庚金帶煞')));
  assert.ok(res.data.multi_school_analysis.tiaohou.classicalCitations.some((c) => c.quote.includes('六月庚金')));
  assert.ok(res.data.multi_school_analysis.geju.classicalCitations.some((c) => c.quote.includes('印綬喜其生身')));
  const allCitationText = syn.schoolVerdicts
    .flatMap((v) => v.classicalCitations)
    .map((c) => `${c.source}${c.chapter}${c.quote}${c.explanation}${c.relevance}`)
    .join('');
  assert.equal(/[运机过虚强决伤杀财阳阴冲断论调穷鉴诠阐诀盘门药护关转顺专从极损败纯贵禄]/.test(allCitationText), false);

  // Verify timingFlow dayunBranch & liunianBranch have accurate non-empty tenGod (not empty string)
  const tf = res.data.multi_school_analysis.xinpai_wuxing.wuxingPai.timingFlow;
  assert.equal(tf.available, true);
  const dyBranchNode = tf.dayunBranchFlow.nodes.find((n) => n.pillar === '大运支');
  const lnBranchNode = tf.liunianBranchFlow.nodes.find((n) => n.pillar.endsWith('流年支'));
  assert.ok(dyBranchNode && dyBranchNode.tenGod.length > 0, '大运支 tenGod should be populated');
  assert.ok(lnBranchNode && lnBranchNode.tenGod.length > 0, '流年支 tenGod should be populated');
  // 1980-07-16 庚日主，2027 丁未流年 / 戊子大运 -> 大运支子(癸=伤官)、流年支未(己=正印)
  assert.equal(dyBranchNode.tenGod, '伤官');
  assert.equal(lnBranchNode.tenGod, '正印');
});

test('v2.3.0 Ziping Classics: SanHe pattern transformation (癸生寅月会寅午戌化伤为财) & Xue XiangGong 财印两清', () => {
  // 《子平真诠·论用神变化》：癸生寅月会午戌化伤为财
  const t1 = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '戊午', month: '甲寅', day: '癸卯', hour: '壬戌' },
  });
  assert.equal(t1.ok, true);
  const gj1 = t1.data.multi_school_analysis.geju;
  assert.equal(gj1.patternTransformation?.triggered, true);
  assert.equal(gj1.patternTransformation?.groupLabel, '寅午戌三合火局');
  assert.equal(gj1.patternTransformation?.toElement, '火');
  assert.ok(gj1.classicalCitations.some((c) => c.chapter.includes('論用神變化')));

  // 《子平真诠·论正官》薛相公命：甲申 壬申 乙巳 戊寅（壬印与戊财隔日主乙木，两不相碍）
  const t2 = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '甲申', month: '壬申', day: '乙巳', hour: '戊寅' },
  });
  assert.equal(t2.ok, true);
  const gj2 = t2.data.multi_school_analysis.geju;
  assert.ok(gj2.positionAndOrderAudit.some((x) => x.includes('财印分居')));
  assert.ok(gj2.classicalCitations.some((c) => c.chapter.includes('論生剋先後分吉凶')));
  assert.ok(gj2.timingAssessment.subPatternLuckRule.includes('《子平真诠'));
});

test('v2.3.0 Classics: ShiShen QiLu (食神骑禄), Hidden Arch (暗拱), Liang QiongTong (独一用神), and Xinpai Neiwai/LiuYue', () => {
  // 甲日见丙寅时（食神骑禄），且月支戌与日支寅相邻暗拱午火（三合暗拱）
  const r1 = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '戊申', month: '壬戌', day: '甲寅', hour: '丙寅' },
  });
  assert.equal(r1.ok, true);
  const gj1 = r1.data.multi_school_analysis.geju;
  const ws1 = r1.data.multi_school_analysis.wangshuai;
  assert.ok(gj1.specialPatterns.some((s) => s.name === '食神骑禄'));
  assert.ok(ws1.hiddenArches.some((a) => a.archedBranch === '午' && a.archedElement === '火'));
  assert.ok(ws1.clarityAndTruth && ws1.clarityAndTruth.clarity.length > 0);
  assert.ok(ws1.classicalCitations.some((c) => c.chapter.includes('清濁論')));
  assert.ok(ws1.classicalCitations.some((c) => c.citationId === 'dts_dizhi_anchong' && c.chapter.includes('暗沖暗會')));

  // 梁湘润《穷通宝鉴栏江网评注》独一用神：乙日巳月
  const r2 = computePaipan({
    input_mode: 'pillars',
    gender: 'female',
    direct_pillars: { year: '癸酉', month: '丁巳', day: '乙卯', hour: '丙子' },
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.data.multi_school_analysis.tiaohou.qiongtongStructure?.mode, '独一用神');

  // 新派内外环境论 + 断流月流日流时技巧 + 纯正体引文检查
  const r3 = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-20T08:00:00Z',
  });
  assert.equal(r3.ok, true);
  const xp = r3.data.multi_school_analysis.xinpai_wuxing.xinpai;
  const gj3 = r3.data.multi_school_analysis.geju;
  const ws3 = r3.data.multi_school_analysis.wangshuai;
  assert.equal(xp.neiwaiEnvironment.length, 2);
  assert.equal(xp.liuyueRuleGuidance.available, true);
  assert.ok(xp.liuyueRuleGuidance.peakMonthsHint.includes('巳、午、未月'));
  assert.equal(gj3.primaryPattern.subPattern, '官杀生印带伤食泄秀');
  assert.ok(gj3.timingAssessment.subPatternLuckRule.includes('论印绶取运'));
  // v2.3.1 校準：原局見寅巳申三刑＋寅申沖但五行順生流通兼巳申合，不得評為「一清到底」，須評「澄濁求清」
  assert.equal(ws3.clarityAndTruth?.clarity, '澄浊求清');
  assert.notEqual(ws3.clarityAndTruth?.clarity, '一清到底');
  // 陽性對照：無刑沖交戰且五行俱全順生流通之盤（戊午 辛酉 甲寅 乙亥）仍可獲評「一清到底」
  const rPure = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '戊午', month: '辛酉', day: '甲寅', hour: '乙亥' },
  });
  assert.equal(rPure.ok, true);
  assert.equal(rPure.data.multi_school_analysis.wangshuai.clarityAndTruth?.clarity, '一清到底');
  // Ensure ALL citations across ALL 5 schools remain 100% pure Traditional Chinese
  const allCit = r3.data.multi_school_analysis.synthesis.schoolVerdicts
    .flatMap((v) => v.classicalCitations)
    .map((c) => `${c.source}${c.chapter}${c.quote}${c.explanation}${c.relevance}`)
    .join('');
  assert.equal(/[运机过虚强决伤杀财阳阴冲断论调穷鉴诠阐诀盘门药护关转顺专从极损败纯贵禄杂气碍]/.test(allCit), false);
});

test('v2.3.2 Cross-site verified 5-case matrix (Chiayi / Beijing Lichun / Tokyo UTC+9 / Chengdu 1986 DST / Taipei Early-Zi)', () => {
  const cases = [
    {
      name: 'C1 Chiayi Male 1980',
      args: { birthday: '1980-07-16', birth_time: '09:55', gender: 'male', longitude: 120.45, timezone_id: 'Asia/Taipei' },
      tst: '1980-07-16 09:50',
      pillars: '庚申 癸未 庚寅 辛巳',
      dayun0: '甲申',
      strongSide: 'strong',
      patternPrefix: '杂气正印格',
      tiaohouPrimary: '丁',
    },
    {
      name: 'C2 Beijing Female 1995 Lichun',
      args: { birthday: '1995-02-04', birth_time: '16:30', gender: 'female', longitude: 116.4, timezone_id: 'Asia/Shanghai' },
      tst: '1995-02-04 16:01',
      pillars: '乙亥 戊寅 丙寅 丙申',
      dayun0: '己卯',
      strongSide: 'strong',
      patternPrefix: '食神格',
      tiaohouPrimary: '壬',
    },
    {
      name: 'C3 Tokyo Female 1988 UTC+9',
      args: { birthday: '1988-11-22', birth_time: '21:30', gender: 'female', longitude: 139.69, timezone_id: 'Asia/Tokyo' },
      tst: '1988-11-22 22:02',
      pillars: '戊辰 癸亥 辛巳 己亥',
      dayun0: '壬戌',
      strongSide: 'weak',
      patternPrefix: '伤官格',
      tiaohouPrimary: '壬',
    },
    {
      name: 'C4 Chengdu Male 1986 DST+Liqiu',
      args: { birthday: '1986-08-08', birth_time: '11:25', gender: 'male', longitude: 104.07, timezone_id: 'Asia/Shanghai' },
      tst: '1986-08-08 09:15',
      pillars: '丙寅 丙申 甲申 己巳',
      dayun0: '丁酉',
      strongSide: 'weak',
      patternPrefix: '七杀格',
      tiaohouPrimary: '庚',
    },
    {
      name: 'C5 Taipei Male 2001 Early-Zi (3x Si Fire supporting Ji Earth)',
      args: { birthday: '2001-05-06', birth_time: '00:30', gender: 'male', longitude: 121.56, timezone_id: 'Asia/Taipei' },
      tst: '2001-05-06 00:39',
      pillars: '辛巳 癸巳 己巳 甲子',
      dayun0: '壬辰',
      strongSide: 'strong',
      patternPrefix: '正印格',
      tiaohouPrimary: '癸',
    },
  ];
  for (const tc of cases) {
    const res = computePaipan({ ...tc.args, now: '2026-12-20T08:00:00Z' });
    assert.equal(res.ok, true, tc.name);
    const d = res.data;
    const gotPillars = [d.bazi.year_pillar, d.bazi.month_pillar, d.bazi.day_pillar, d.bazi.hour_pillar]
      .map((p) => p.heavenly_stem + p.earthly_branch)
      .join(' ');
    assert.equal(d.true_solar_time, tc.tst, `${tc.name} TST`);
    assert.equal(gotPillars, tc.pillars, `${tc.name} pillars`);
    assert.equal(d.da_yun[0].pillar, tc.dayun0, `${tc.name} first DaYun`);
    const ms = d.multi_school_analysis;
    assert.ok(ms.geju.primaryPattern.name.startsWith(tc.patternPrefix), `${tc.name} pattern`);
    assert.ok(ms.tiaohou.qiongtongRule.primaryStems.includes(tc.tiaohouPrimary), `${tc.name} tiaohou`);
    const isStrong = ['身强', '偏强', '极旺（专旺候选）'].includes(ms.wangshuai.strengthLevel);
    const isWeak = ['身弱', '偏弱', '极弱（从格候选）'].includes(ms.wangshuai.strengthLevel);
    if (tc.strongSide === 'strong') {
      assert.equal(isStrong, true, `${tc.name} expected strong, got ${ms.wangshuai.strengthLevel} (${ms.wangshuai.quantitative.selfRatio})`);
    } else {
      assert.equal(isWeak, true, `${tc.name} expected weak, got ${ms.wangshuai.strengthLevel} (${ms.wangshuai.quantitative.selfRatio})`);
    }
  }
});

test('v2.3.3 Global 5-case matrix (NYC EDT / HK Late-Zi / Sydney AEDT / London GMT / Kaohsiung Equinox) + Stage-2 fixes', () => {
  // N1: 美國紐約 EDT UTC-4 -> TST 22:28, 壬申 丁未 丁亥 辛亥; 丁未月透丁比肩不可誤判為建祿格，須立雜氣食神格！且申亥相害不得評一清到底
  const n1 = computePaipan({ birthday: '1992-07-10', birth_time: '23:30', gender: 'female', longitude: -74.006, timezone_id: 'America/New_York', now: '2026-12-20T08:00:00Z' });
  assert.equal(n1.ok, true);
  assert.equal(n1.data.true_solar_time, '1992-07-10 22:28');
  assert.equal([n1.data.bazi.year_pillar, n1.data.bazi.month_pillar, n1.data.bazi.day_pillar, n1.data.bazi.hour_pillar].map((p) => p.heavenly_stem + p.earthly_branch).join(' '), '壬申 丁未 丁亥 辛亥');
  assert.equal(n1.data.da_yun[0].pillar, '丙午');
  assert.equal(n1.data.multi_school_analysis.geju.primaryPattern.name, '杂气食神格');
  assert.equal(n1.data.multi_school_analysis.wangshuai.strengthLevel, '身弱');
  assert.equal(n1.data.multi_school_analysis.wangshuai.clarityAndTruth?.clarity, '澄浊求清');

  // N2: 香港小寒＋真晚子時 23:05 -> 盲派 0點換日＋次日五鼠遁 (戊辰 甲子, zi_hour_variant='night')
  const n2 = computePaipan({ birthday: '1978-01-06', birth_time: '23:35', gender: 'male', longitude: 114.17, timezone_id: 'Asia/Hong_Kong', now: '2026-12-20T08:00:00Z' });
  assert.equal(n2.ok, true);
  assert.equal(n2.data.true_solar_time, '1978-01-06 23:05');
  assert.equal(n2.data.zi_hour_variant, 'night');
  assert.equal([n2.data.bazi.year_pillar, n2.data.bazi.month_pillar, n2.data.bazi.day_pillar, n2.data.bazi.hour_pillar].map((p) => p.heavenly_stem + p.earthly_branch).join(' '), '丁巳 癸丑 戊辰 甲子');
  assert.equal(n2.data.da_yun[0].pillar, '壬子');
  assert.equal(n2.data.multi_school_analysis.wangshuai.strengthLevel, '身强');
  assert.equal(n2.data.multi_school_analysis.tiaohou.climateDiagnosis.temperature, '严寒');

  // N3: 澳洲雪梨 AEDT UTC+11 -> TST 13:10, 乙酉 戊寅 庚午 癸未
  const n3 = computePaipan({ birthday: '2005-02-15', birth_time: '14:20', gender: 'female', longitude: 151.21, timezone_id: 'Australia/Sydney', now: '2026-12-20T08:00:00Z' });
  assert.equal(n3.ok, true);
  assert.equal(n3.data.true_solar_time, '2005-02-15 13:10');
  assert.equal([n3.data.bazi.year_pillar, n3.data.bazi.month_pillar, n3.data.bazi.day_pillar, n3.data.bazi.hour_pillar].map((p) => p.heavenly_stem + p.earthly_branch).join(' '), '乙酉 戊寅 庚午 癸未');
  assert.equal(n3.data.da_yun[0].pillar, '己卯');
  assert.equal(n3.data.multi_school_analysis.wangshuai.strengthLevel, '身弱');
  assert.equal(n3.data.multi_school_analysis.geju.primaryPattern.name, '偏印格（枭神格）');

  // N4: 英國倫敦 GMT UTC+0 冬至 -> TST 06:41, 癸亥 甲子 甲申 丁卯
  const n4 = computePaipan({ birthday: '1983-12-22', birth_time: '06:40', gender: 'male', longitude: -0.128, timezone_id: 'Europe/London', now: '2026-12-20T08:00:00Z' });
  assert.equal(n4.ok, true);
  assert.equal(n4.data.true_solar_time, '1983-12-22 06:41');
  assert.equal([n4.data.bazi.year_pillar, n4.data.bazi.month_pillar, n4.data.bazi.day_pillar, n4.data.bazi.hour_pillar].map((p) => p.heavenly_stem + p.earthly_branch).join(' '), '癸亥 甲子 甲申 丁卯');
  assert.equal(n4.data.da_yun[0].pillar, '癸亥');
  assert.equal(n4.data.multi_school_analysis.geju.primaryPattern.name, '正印格');
  assert.equal(n4.data.multi_school_analysis.wangshuai.strengthLevel, '身强');
  assert.equal(n4.data.multi_school_analysis.tiaohou.climateDiagnosis.temperature, '严寒');

  // N5: 台灣高雄秋分 -> TST 19:23, 戊寅 辛酉 癸酉 壬戌; 偏印格見正官生印與傷官泄秀不得掉入雜格未定，且秋分酉月不可誤標嚴寒
  const n5 = computePaipan({ birthday: '1998-09-23', birth_time: '19:15', gender: 'female', longitude: 120.30, timezone_id: 'Asia/Taipei', now: '2026-12-20T08:00:00Z' });
  assert.equal(n5.ok, true);
  assert.equal(n5.data.true_solar_time, '1998-09-23 19:23');
  assert.equal([n5.data.bazi.year_pillar, n5.data.bazi.month_pillar, n5.data.bazi.day_pillar, n5.data.bazi.hour_pillar].map((p) => p.heavenly_stem + p.earthly_branch).join(' '), '戊寅 辛酉 癸酉 壬戌');
  assert.equal(n5.data.da_yun[0].pillar, '庚申');
  assert.equal(n5.data.multi_school_analysis.geju.primaryPattern.name, '偏印格（枭神格）');
  assert.notEqual(n5.data.multi_school_analysis.geju.patternStatus, '杂格/未定');
  assert.equal(n5.data.multi_school_analysis.wangshuai.strengthLevel, '身强');
  assert.equal(n5.data.multi_school_analysis.tiaohou.climateDiagnosis.temperature, '偏寒');
});

test('v2.3.4 Global 5-case matrix (Singapore / Paris Liqiu UTC+2 / LA / Taipei 1975 DST / New Delhi UTC+5.5)', () => {
  const pillarsOf = (d) =>
    [d.bazi.year_pillar, d.bazi.month_pillar, d.bazi.day_pillar, d.bazi.hour_pillar]
      .map((p) => p.heavenly_stem + p.earthly_branch)
      .join(' ');

  // R3-1: 新加坡非標準經度 (103.82°E, UTC+8) -> TST 10:43, 己巳 己巳 庚辰 辛巳, 中和帶三七殺嚴忌財木壞印生殺
  const r1 = computePaipan({ birthday: '1989-05-20', birth_time: '11:45', gender: 'male', longitude: 103.82, timezone_id: 'Asia/Singapore', now: '2026-12-20T08:00:00Z' });
  assert.equal(r1.ok, true);
  assert.equal(r1.data.true_solar_time, '1989-05-20 10:43');
  assert.equal(pillarsOf(r1.data), '己巳 己巳 庚辰 辛巳');
  assert.equal(r1.data.da_yun[0].pillar, '戊辰');
  assert.equal(r1.data.multi_school_analysis.geju.primaryPattern.name, '七杀格（偏官格）');
  assert.equal(r1.data.multi_school_analysis.geju.primaryPattern.subPattern, '杀印相生');
  assert.deepEqual(r1.data.multi_school_analysis.wangshuai.fiveGodsRoles.yongShen, ['土', '水']);
  assert.ok(r1.data.multi_school_analysis.wangshuai.fiveGodsRoles.jiShen.includes('木'), 'R3-1 must avoid 木 (财坏印党杀)');

  // R3-2: 法國巴黎 CEST UTC+2 立秋交節 (02:30 CEST = 08:30 UTC+8 > 07:52 UTC+8 立秋) -> 必須判為立秋後甲申月，時柱依巴黎 TST 00:33 為早子時戊子
  const r2 = computePaipan({ birthday: '1995-08-08', birth_time: '02:30', gender: 'female', longitude: 2.35, timezone_id: 'Europe/Paris', now: '2026-12-20T08:00:00Z' });
  assert.equal(r2.ok, true);
  assert.equal(r2.data.true_solar_time, '1995-08-08 00:33');
  assert.equal(pillarsOf(r2.data), '乙亥 甲申 辛未 戊子');
  assert.equal(r2.data.da_yun[0].pillar, '乙酉');
  assert.equal(r2.data.multi_school_analysis.geju.primaryPattern.name, '月劫格');
  assert.equal(r2.data.multi_school_analysis.wangshuai.strengthLevel, '身强');
  assert.ok(r2.data.jieqi_desc.startsWith('出生于立秋后0天0小时'), `R3-2 should be right after Liqiu, got ${r2.data.jieqi_desc}`);

  // R3-3: 美國洛杉磯 PST UTC-8 -> TST 16:43, 甲子 丙寅 丙戌 丙申
  const r3 = computePaipan({ birthday: '1984-02-22', birth_time: '16:50', gender: 'male', longitude: -118.24, timezone_id: 'America/Los_Angeles', now: '2026-12-20T08:00:00Z' });
  assert.equal(r3.ok, true);
  assert.equal(r3.data.true_solar_time, '1984-02-22 16:43');
  assert.equal(pillarsOf(r3.data), '甲子 丙寅 丙戌 丙申');
  assert.equal(r3.data.da_yun[0].pillar, '丁卯');
  assert.equal(r3.data.multi_school_analysis.geju.primaryPattern.name, '偏印格（枭神格）');
  assert.equal(r3.data.multi_school_analysis.wangshuai.strengthLevel, '身强');

  // R3-4: 台灣台北 1975 歷史夏令時 UTC+9 -> TST 07:14, 乙卯 癸未 辛未 壬辰
  const r4 = computePaipan({ birthday: '1975-07-24', birth_time: '08:15', gender: 'female', longitude: 121.56, timezone_id: 'Asia/Taipei', now: '2026-12-20T08:00:00Z' });
  assert.equal(r4.ok, true);
  assert.equal(r4.data.birth_timezone_offset, 9);
  assert.equal(r4.data.true_solar_time, '1975-07-24 07:14');
  assert.equal(pillarsOf(r4.data), '乙卯 癸未 辛未 壬辰');
  assert.equal(r4.data.da_yun[0].pillar, '甲申');
  assert.equal(r4.data.multi_school_analysis.geju.primaryPattern.name, '杂气偏财格');

  // R3-5: 印度新德里半小時時區 IST UTC+5:30 -> TST 05:14, 辛巳 己亥 己卯 丁卯, 身弱財格見雙七殺與透印須立「财格佩印」
  const r5 = computePaipan({ birthday: '2001-11-12', birth_time: '05:20', gender: 'male', longitude: 77.21, timezone_id: 'Asia/Kolkata', now: '2026-12-20T08:00:00Z' });
  assert.equal(r5.ok, true);
  assert.equal(r5.data.birth_timezone_offset, 5.5);
  assert.equal(r5.data.true_solar_time, '2001-11-12 05:14');
  assert.equal(pillarsOf(r5.data), '辛巳 己亥 己卯 丁卯');
  assert.equal(r5.data.da_yun[0].pillar, '戊戌');
  assert.equal(r5.data.multi_school_analysis.geju.primaryPattern.name, '正财格');
  assert.equal(r5.data.multi_school_analysis.geju.primaryPattern.subPattern, '财格佩印');
  assert.equal(r5.data.multi_school_analysis.wangshuai.strengthLevel, '身弱');
});

test('v2.4.0 Phase 1: Verified primary corpus (3 tiers), Option-A QiongTong branch matching, & Layer-4 groundingContract', () => {
  const verifiedCorpus = require('../src/data/verified-classics.json');
  assert.equal(Object.keys(verifiedCorpus.qiongtong).length, 120, 'Must contain all 120 QiongTong entries');

  // Helper: every emitted citation must match verified-classics.json character-for-character
  const assertAllCitationsVerified = (ms) => {
    const gc = ms.synthesis.groundingContract;
    assert.ok(gc, 'groundingContract must exist');
    assert.equal(gc.mode, 'closed_world_strict');
    assert.ok(gc.mandatoryRules.length >= 4);
    assert.ok(gc.prohibitedBehaviors.length >= 3);

    const allCits = ms.synthesis.schoolVerdicts.flatMap((v) => v.classicalCitations);
    assert.ok(allCits.length >= 10);
    for (const c of allCits) {
      assert.ok(c.citationId, 'citationId required');
      assert.ok(['verbatim_classic', 'verbatim_modern_book', 'school_axiom'].includes(c.sourceType));
      assert.ok(c.applicableConditions && c.applicableConditions.length > 5, `applicableConditions missing on ${c.citationId}`);
      assert.ok(Array.isArray(c.exceptions) && c.exceptions.length >= 1, `exceptions missing on ${c.citationId}`);
      assert.ok(gc.allowedCitationIds.includes(c.citationId), `${c.citationId} must be in allowedCitationIds`);

      if (c.citationId.startsWith('qt_') && c.citationId.length === 5) {
        const key = c.citationId.slice(3);
        const rec = verifiedCorpus.qiongtong[key];
        assert.ok(rec, `Unknown QiongTong key ${key}`);
        assert.equal(c.quote, rec.generalRule, `QiongTong quote mismatch for ${key}`);
        if (c.matchedBranchQuotes) {
          const validBranchQuotes = new Set(rec.branches.map((b) => b.quote));
          for (const mb of c.matchedBranchQuotes) {
            assert.ok(validBranchQuotes.has(mb.quote), `Matched branch quote not in corpus: ${mb.quote}`);
            assert.ok(mb.matchedCondition.startsWith('原局實盤命中：'));
          }
        }
      } else {
        const rec = verifiedCorpus.entries[c.citationId];
        assert.ok(rec, `Unknown curated citationId ${c.citationId}`);
        assert.equal(c.quote, rec.quote, `Curated quote mismatch for ${c.citationId}`);
        assert.equal(c.sourceType, rec.sourceType, `sourceType mismatch for ${c.citationId}`);
      }
    }
  };

  // 1. Chiayi 1980 (庚申 癸未 庚寅 辛巳): 3-tier verification + ZaQi/MuKu/Ziping Zhengzong + Blind/XinPai/WuXing as school_axiom
  const r1 = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-20T08:00:00Z',
  });
  assert.equal(r1.ok, true);
  const ms1 = r1.data.multi_school_analysis;
  assertAllCitationsVerified(ms1);
  assert.equal(ms1.tiaohou.classicalCitations[0].citationId, 'qt_庚未');
  assert.equal(ms1.tiaohou.classicalCitations[0].sourceType, 'verbatim_classic');
  assert.ok(ms1.tiaohou.classicalCitations[0].exceptions.some((e) => e.includes('忌癸傷丁')));
  assert.ok(ms1.geju.classicalCitations.some((c) => c.citationId === 'zp_zaqi' && c.sourceType === 'verbatim_classic'));
  assert.ok(ms1.geju.classicalCitations.some((c) => c.citationId === 'zp_muku' && c.sourceType === 'verbatim_classic'));
  assert.ok(ms1.geju.classicalCitations.some((c) => c.citationId === 'zz_xingchong_poge' && c.sourceType === 'verbatim_modern_book'));
  assert.ok(ms1.synthesis.blindCitations.every((c) => c.sourceType === 'school_axiom'), 'Blind axioms must never be mislabeled as verbatim_classic');
  assert.ok(ms1.xinpai_wuxing.classicalCitations.some((c) => c.citationId === 'axiom_xinpai_kongwang' && c.sourceType === 'school_axiom'));
  assert.ok(ms1.xinpai_wuxing.classicalCitations.some((c) => c.citationId === 'xinpai_neiwai' && c.sourceType === 'verbatim_modern_book'));

  // 2. R3-5 New Delhi (辛巳 己亥 己卯 丁卯): QiongTong 己亥 caveat ("但丁不能解凍除寒") + 財格佩印 + 千里命稿
  const r2 = computePaipan({
    birthday: '2001-11-12',
    birth_time: '05:20',
    gender: 'male',
    longitude: 77.21,
    timezone_id: 'Asia/Kolkata',
    now: '2026-12-20T08:00:00Z',
  });
  assert.equal(r2.ok, true);
  const ms2 = r2.data.multi_school_analysis;
  assertAllCitationsVerified(ms2);
  assert.ok(ms2.tiaohou.classicalCitations[0].quote.includes('但丁不能解凍除寒，不能大濟'));
  assert.ok(ms2.geju.classicalCitations.some((c) => c.citationId === 'zp_cai_peiyin'));
  assert.ok(ms2.wangshuai.classicalCitations.some((c) => c.citationId === 'qlmg_shazhong_huazhi' && c.sourceType === 'verbatim_classic'));

  // 3. 金水傷官見官 (戊辰 癸亥 辛巳 己亥): must cite zp_qihou_shangguan ("傷官見官，為禍百端，而金水見之，反為秀氣")
  const r3 = computePaipan({
    input_mode: 'pillars',
    gender: 'female',
    direct_pillars: { year: '戊辰', month: '癸亥', day: '辛巳', hour: '己亥' },
  });
  assert.equal(r3.ok, true);
  const ms3 = r3.data.multi_school_analysis;
  assertAllCitationsVerified(ms3);
  assert.ok(ms3.geju.classicalCitations.some((c) => c.citationId === 'zp_qihou_shangguan' && c.quote.includes('金水見之，反為秀氣')));

  // 4. Option-A branch matching test (甲寅月 癸藏丙透: 乙亥 戊寅 甲子 丙寅 -> 癸藏子支、丙透時干)
  const r4 = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '乙亥', month: '戊寅', day: '甲子', hour: '丙寅' },
  });
  assert.equal(r4.ok, true);
  const ms4 = r4.data.multi_school_analysis;
  assertAllCitationsVerified(ms4);
  const qtJiaYin = ms4.tiaohou.classicalCitations[0];
  assert.equal(qtJiaYin.citationId, 'qt_甲寅');
  assert.ok(
    qtJiaYin.matchedBranchQuotes && qtJiaYin.matchedBranchQuotes.some((b) => b.quote.includes('癸藏丙透，名寒木向陽')),
    'Option-A matcher must hit 癸藏丙透 branch for 乙亥 戊寅 甲子 丙寅'
  );
});

console.log(`\nMulti-school Bazi tests: ${passed}/${passed} passed`);
