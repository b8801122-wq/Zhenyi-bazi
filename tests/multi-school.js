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

test('GeJu: Genuinely pure non-ZaQi chart without clash/punishment still earns 成格清纯', () => {
  // 戊午 辛酉 甲戌 乙亥：酉月本气辛正官透月干，年干戊偏财生官，四支午酉戌亥无六冲无三刑无伤官七杀混局
  const res = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '戊午', month: '辛酉', day: '甲戌', hour: '乙亥' },
  });
  assert.equal(res.ok, true);
  const gj = res.data.multi_school_analysis.geju;
  assert.equal(gj.primaryPattern.name, '正官格');
  assert.equal(gj.patternStatus, '成格清纯');
  assert.ok(gj.purityLevel === '上清' || gj.purityLevel === '清纯');
  assert.equal(gj.poGeFactors.length, 0);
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

console.log(`\nMulti-school Bazi tests: ${passed}/${passed} passed`);
