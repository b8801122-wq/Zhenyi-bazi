/**
 * Layer 5: Permanent Anti-Hallucination, Verbatim Citation & Red-Team Integrity Gate
 *
 * Enforces:
 * 1. Primary corpus completeness (120 QiongTong entries + curated classics, zero PUA/corrupt chars)
 * 2. Zero fabricated quotes across ALL 120 stem x month combinations (character-for-character verification)
 * 3. Strict 3-tier sourceType separation (verbatim_classic / verbatim_modern_book / school_axiom)
 * 4. Layer-2 Atomic Evidence Grounding: every pillar stem/branch mentioned in verifiedClaims.chartEvidence
 *    must actually exist in that exact pillar of the chart, and every citationId must resolve cleanly
 * 5. Layer-3 Epistemic Boundaries: conflicts, marginal thresholds, and non-inferable limits
 * 6. Layer-4 Closed-World Grounding Contract consistency
 * 7. Red-Team Anti-Out-of-Context Trap Suite (6 classic Bazi hallucination traps)
 */
const assert = require('node:assert/strict');
const { computePaipan } = require('../dist/api');
const { extractPillars } = require('../dist/core/schools/shared');
const corpus = require('../src/data/verified-classics.json');

const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const BRANCHES = ['寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子', '丑'];
const VALID_TIERS = new Set(['verbatim_classic', 'verbatim_modern_book', 'school_axiom']);
const SIMPLIFIED_LEAK_RE = /[运机过虚强决伤杀财阳阴冲断论调穷鉴诠阐诀盘门药护关转顺专从极损败纯贵禄杂气碍]/;

let passed = 0;
function gate(name, fn) {
  fn();
  passed++;
  console.log(`✓ ${name}`);
}

function getActualPillarMap(chart) {
  const p = extractPillars(chart);
  return {
    年柱: { stem: p.year.stem, branch: p.year.branch, ganzhi: p.year.ganzhi },
    月柱: { stem: p.month.stem, branch: p.month.branch, ganzhi: p.month.ganzhi },
    日柱: { stem: p.day.stem, branch: p.day.branch, ganzhi: p.day.ganzhi },
    時柱: { stem: p.hour.stem, branch: p.hour.branch, ganzhi: p.hour.ganzhi },
  };
}

function assertChartAntiHallucination(chart, label) {
  const ms = chart.multi_school_analysis;
  assert.ok(ms, `${label}: multi_school_analysis missing`);
  assert.equal(ms.engine_version, 'zhenyi-multischool-3.5.1', `${label}: engine_version must be 3.5.1`);

  const gc = ms.synthesis.groundingContract;
  assert.ok(gc, `${label}: groundingContract missing`);
  assert.equal(gc.version, '3.5.1');
  assert.equal(gc.mode, 'closed_world_strict');
  assert.ok(gc.mandatoryRules.length >= 5);
  assert.ok(gc.prohibitedBehaviors.length >= 4);

  // v2.8.0 invariants: JinBuHuan DaYun & SanMing DayHour strict safety, Traditional Chinese, & auxiliaryOnly
  const jbh = ms.tiaohou.jinBuHuanDayun;
  assert.ok(jbh, `${label}: jinBuHuanDayun missing`);
  assert.equal(jbh.sourceType, 'verbatim_modern_book');
  assert.equal(
    jbh.favorableDayunBranches.some((b) => jbh.unfavorableDayunBranches.includes(b)),
    false,
    `${label}: jinBuHuanDayun overlapping fav/unfav branches`
  );
  const jbhText = `${jbh.source}${jbh.structuralNote}${jbh.caveat}${jbh.currentDayunBranchHit?.note ?? ''}`;
  assert.equal(SIMPLIFIED_LEAK_RE.test(jbhText), false, `${label}: simplified leak in jinBuHuanDayun`);
  assert.equal(/[夭死]|壽損/.test(jbhText), false, `${label}: scare word leaked in jinBuHuanDayun: ${jbhText}`);

  const sm = ms.geju.sanMingDayHour;
  const smCorpus = require('../src/data/sanming-dayhour.json');
  const pCheck = extractPillars(chart);
  const expectedSmKey = !chart.hour_unknown ? `${pCheck.day.stem}日${pCheck.hour.ganzhi}` : '';
  if (chart.hour_unknown || !smCorpus.entries[expectedSmKey]) {
    assert.equal(sm, undefined, `${label}: sanMingDayHour must be undefined when hour_unknown or non-standard late-Zi key (${expectedSmKey})`);
  } else {
    assert.ok(sm, `${label}: sanMingDayHour missing`);
    assert.equal(sm.sourceType, 'verbatim_classic');
    assert.equal(sm.auxiliaryOnly, true);
    assert.ok(Array.isArray(sm.exceptions) && sm.exceptions.length >= 2);
    const smText = `${sm.source}${sm.chapter}${sm.generalPoem}${sm.generalProse}${sm.dayPillarClause ?? ''}${sm.applicableConditions}${sm.exceptions.join('')}`;
    assert.equal(SIMPLIFIED_LEAK_RE.test(smText), false, `${label}: simplified leak in sanMingDayHour`);
    assert.equal(/(夭|法死|惡死|凶死|刑死|死不全屍|屍不全死|不得善終|難善終|自縊|橫死|#\s*\d+-\d+|\b[12]-\d{2,3}\b)/.test(smText), false, `${label}: unsafe/private text leaked in sanMingDayHour`);
  }

  const eb = ms.synthesis.epistemicBoundaries;
  assert.ok(eb, `${label}: epistemicBoundaries missing`);
  assert.ok(Array.isArray(eb.nonInferableLimits) && eb.nonInferableLimits.length >= 3, `${label}: nonInferableLimits`);
  assert.ok(eb.boundaryGuidance && eb.boundaryGuidance.length > 20, `${label}: boundaryGuidance`);

  const pillarMap = getActualPillarMap(chart);
  const YIN_STEMS = new Set(['乙', '丁', '己', '辛', '癸']);
  const YIN_BRANCHES = new Set(['丑', '卯', '巳', '未', '酉', '亥']);
  const YANG_STEMS = new Set(['甲', '丙', '戊', '庚', '壬']);
  const YANG_BRANCHES = new Set(['子', '寅', '辰', '午', '申', '戌']);
  const allPillarVals = Object.values(pillarMap);
  const chartIsPureYin = allPillarVals.every((p) => YIN_STEMS.has(p.stem) && YIN_BRANCHES.has(p.branch));
  const chartIsPureYang = allPillarVals.every((p) => YANG_STEMS.has(p.stem) && YANG_BRANCHES.has(p.branch));
  const verdicts = ms.synthesis.schoolVerdicts;
  assert.equal(verdicts.length, 5, `${label}: must have 5 schoolVerdicts`);

  const seenCitationIds = new Set();
  const tierCounter = { verbatim_classic: 0, verbatim_modern_book: 0, school_axiom: 0 };
  const allClaimIds = new Set();

  for (const v of verdicts) {
    assert.ok(Array.isArray(v.classicalCitations) && v.classicalCitations.length >= 1, `${label}/${v.schoolKey}: classicalCitations required`);
    assert.ok(Array.isArray(v.verifiedClaims) && v.verifiedClaims.length >= 1, `${label}/${v.schoolKey}: verifiedClaims required`);

    const schoolCitIds = new Set();
    for (const c of v.classicalCitations) {
      assert.ok(c.citationId, `${label}/${v.schoolKey}: citationId required`);
      assert.ok(VALID_TIERS.has(c.sourceType), `${label}/${v.schoolKey}: invalid sourceType ${c.sourceType}`);
      assert.ok(c.applicableConditions && c.applicableConditions.length >= 8, `${label}/${c.citationId}: applicableConditions required`);
      assert.ok(Array.isArray(c.exceptions) && c.exceptions.length >= 1, `${label}/${c.citationId}: exceptions required`);
      assert.ok(gc.allowedCitationIds.includes(c.citationId), `${label}/${c.citationId}: missing from groundingContract.allowedCitationIds`);

      // Never mislabel modern axioms as classics
      if (c.citationId.startsWith('axiom_')) {
        assert.equal(c.sourceType, 'school_axiom', `${label}/${c.citationId}: axiom mislabeled as ${c.sourceType}`);
      }

      // Character-for-character corpus verification
      if (c.citationId.startsWith('qt_') && c.citationId.length === 5) {
        const key = c.citationId.slice(3);
        const rec = corpus.qiongtong[key];
        assert.ok(rec, `${label}: missing qt key ${key}`);
        assert.equal(c.quote, rec.generalRule, `${label}/${c.citationId}: verbatim quote mismatch`);
        assert.equal(c.sourceType, 'verbatim_classic');
        if (c.matchedBranchQuotes) {
          const validQuotes = new Set(rec.branches.map((b) => b.quote));
          for (const mb of c.matchedBranchQuotes) {
            assert.ok(validQuotes.has(mb.quote), `${label}/${c.citationId}: unknown branch quote ${mb.quote}`);
            assert.ok(mb.matchedCondition.startsWith('原局實盤命中：'), `${label}/${c.citationId}: bad matchedCondition`);
            if (mb.quote.includes('純陰')) {
              assert.equal(chartIsPureYin, true, `${label}/${c.citationId}: false 純陰 branch match on non-pure-Yin chart: ${mb.quote}`);
            }
            if (mb.quote.includes('純陽')) {
              assert.equal(chartIsPureYang, true, `${label}/${c.citationId}: false 純陽 branch match on non-pure-Yang chart: ${mb.quote}`);
            }
          }
        }
      } else {
        const rec = corpus.entries[c.citationId];
        assert.ok(rec, `${label}: missing curated entry ${c.citationId}`);
        assert.equal(c.quote, rec.quote, `${label}/${c.citationId}: verbatim quote mismatch`);
        assert.equal(c.sourceType, rec.sourceType, `${label}/${c.citationId}: sourceType mismatch`);
      }

      // Pure Traditional Chinese check across citation fields (plus 于/并 in dynamic explanation/relevance)
      const citConcat = `${c.source}${c.chapter}${c.quote}${c.explanation}${c.relevance}${c.applicableConditions}${c.exceptions.join('')}`;
      assert.equal(
        SIMPLIFIED_LEAK_RE.test(citConcat),
        false,
        `${label}/${c.citationId}: simplified character leaked in citation: ${citConcat.match(SIMPLIFIED_LEAK_RE)?.[0]}`
      );
      const dynConcat = `${c.explanation}${c.relevance}`;
      assert.equal(
        /[于并]/.test(dynConcat),
        false,
        `${label}/${c.citationId}: simplified 于/并 leaked in explanation/relevance: ${dynConcat}`
      );

      schoolCitIds.add(c.citationId);
      if (!seenCitationIds.has(c.citationId)) {
        seenCitationIds.add(c.citationId);
        tierCounter[c.sourceType] += 1;
      }
    }

    // Atomic Evidence Grounding check
    for (const cl of v.verifiedClaims) {
      assert.ok(cl.claimId, `${label}/${v.schoolKey}: claimId required`);
      assert.equal(cl.schoolKey, v.schoolKey, `${label}/${cl.claimId}: schoolKey mismatch`);
      assert.ok(cl.claim && cl.claim.length >= 6, `${label}/${cl.claimId}: claim text required`);
      assert.ok(Array.isArray(cl.chartEvidence) && cl.chartEvidence.length >= 1, `${label}/${cl.claimId}: chartEvidence required`);
      assert.ok(Array.isArray(cl.conditionAudit) && cl.conditionAudit.length >= 1, `${label}/${cl.claimId}: conditionAudit required`);
      assert.ok(Array.isArray(cl.citationIds) && cl.citationIds.length >= 1, `${label}/${cl.claimId}: citationIds required`);
      assert.ok(['high', 'medium', 'conditional'].includes(cl.confidence), `${label}/${cl.claimId}: invalid confidence`);
      assert.ok(gc.verifiedClaimIds.includes(cl.claimId), `${label}/${cl.claimId}: missing from groundingContract.verifiedClaimIds`);
      allClaimIds.add(cl.claimId);

      // Zero dangling citation IDs
      for (const cid of cl.citationIds) {
        assert.ok(schoolCitIds.has(cid), `${label}/${cl.claimId}: dangling citationId ${cid} not in school ${v.schoolKey}`);
      }

      // Verify EVERY explicit pillar stem/branch reference in chartEvidence actually matches the real chart!
      for (const ev of cl.chartEvidence) {
        for (const m of ev.matchAll(/(年柱|月柱|日柱|時柱)干([甲乙丙丁戊己庚辛壬癸])/g)) {
          const [, pName, stem] = m;
          assert.equal(
            pillarMap[pName].stem,
            stem,
            `${label}/${cl.claimId}: hallucinated ${pName}干${stem} (actual ${pillarMap[pName].stem}) in "${ev}"`
          );
        }
        for (const m of ev.matchAll(/(年柱|月柱|日柱|時柱)支([子丑寅卯辰巳午未申酉戌亥])/g)) {
          const [, pName, branch] = m;
          assert.equal(
            pillarMap[pName].branch,
            branch,
            `${label}/${cl.claimId}: hallucinated ${pName}支${branch} (actual ${pillarMap[pName].branch}) in "${ev}"`
          );
        }
      }
    }
  }

  // GroundingContract tier count exact parity
  assert.deepEqual(gc.sourceTierSummary, tierCounter, `${label}: sourceTierSummary mismatch`);
  assert.equal(gc.verifiedClaimIds.length, allClaimIds.size, `${label}: verifiedClaimIds count mismatch`);

  // Non-contradictory voting invariant: same school name must NEVER appear in both favorableBy & unfavorableBy
  const wxMed = ms.xinpai_wuxing.wuxingPai.prescription.combinedMedicine;
  for (const [el, vote] of Object.entries(ms.synthesis.elementConsensus.votes)) {
    for (const sName of vote.favorableBy) {
      assert.equal(
        vote.unfavorableBy.includes(sName),
        false,
        `${label}: school "${sName}" contradicted itself on element ${el}`
      );
    }
  }
  for (const d of ms.synthesis.elementConsensus.disputedElements) {
    if (d.reconciliation.includes(`台湾五行派取${d.element}作当下流通通关药神`)) {
      assert.ok(
        wxMed.includes(d.element),
        `${label}: reconciliation falsely claimed WuXingPai takes ${d.element} as medicine (actual=${wxMed.join(',')})`
      );
    }
    assert.ok(
      eb.schoolConflicts.some((sc) => sc.topic.includes(d.element)),
      `${label}: disputed element ${d.element} must appear in epistemicBoundaries.schoolConflicts`
    );
  }

  // Epistemic boundary consistency checks
  const ratio = ms.wangshuai.quantitative.selfRatio;
  if (ratio >= 0.42 && ratio <= 0.58) {
    assert.ok(
      eb.uncertaintyFlags.some((f) => f.code === 'MARGINAL_STRENGTH_THRESHOLD'),
      `${label}: borderline selfRatio ${(ratio * 100).toFixed(1)}% must trigger MARGINAL_STRENGTH_THRESHOLD`
    );
  }
  if (ms.xinpai_wuxing.xinpai.strengthReversedFromTraditional) {
    assert.ok(
      eb.uncertaintyFlags.some((f) => f.code === 'XINPAI_STRENGTH_REVERSAL'),
      `${label}: strength reversal must trigger XINPAI_STRENGTH_REVERSAL`
    );
  }
}

// =========================================================================
// Gate 1: Primary Corpus Integrity
// =========================================================================
gate('Gate 1: Primary corpus integrity (120 QiongTong + curated entries, zero PUA/corrupt chars)', () => {
  assert.equal(Object.keys(corpus.qiongtong).length, 120);
  const raw = JSON.stringify(corpus);
  assert.equal(/[\uE000-\uF8FF\uFFFD]/.test(raw), false, 'Corpus must contain zero PUA or U+FFFD chars');

  for (const s of STEMS) {
    for (const b of BRANCHES) {
      const key = `${s}${b}`;
      const rec = corpus.qiongtong[key];
      assert.ok(rec, `Missing QiongTong key ${key}`);
      assert.equal(rec.sourceType, 'verbatim_classic');
      assert.ok(rec.generalRule.length >= 15, `Short generalRule on ${key}`);
      assert.ok(Array.isArray(rec.exceptions) && rec.exceptions.length >= 1, `Missing exceptions on ${key}`);
      assert.ok(rec.applicableConditions.length >= 10, `Missing applicableConditions on ${key}`);
    }
  }

  for (const [id, rec] of Object.entries(corpus.entries)) {
    assert.equal(rec.id, id);
    assert.ok(VALID_TIERS.has(rec.sourceType), `Invalid sourceType on ${id}`);
    assert.ok(rec.quote.length >= 10, `Short quote on ${id}`);
    assert.ok(Array.isArray(rec.exceptions) && rec.exceptions.length >= 1, `Missing exceptions on ${id}`);
    if (id.startsWith('axiom_')) {
      assert.equal(rec.sourceType, 'school_axiom', `Axiom ${id} must be school_axiom`);
    }
  }
});

// =========================================================================
// Gate 2: Exhaustive 120-Combination (10 Day Stems x 12 Month Branches) Sweep
// =========================================================================
gate('Gate 2: Exhaustive 120-chart sweep (all 10 stems x 12 months): zero fake quotes, grounded evidence, pure Traditional', () => {
  const ZHI_FROM_ZI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const JIAZI = [];
  for (let i = 0; i < 60; i++) {
    JIAZI.push(STEMS[i % 10] + ZHI_FROM_ZI[i % 12]);
  }
  const jiaziByStem = Object.fromEntries(STEMS.map((s) => [s, JIAZI.filter((p) => p[0] === s)]));

  let checkedCharts = 0;
  for (let si = 0; si < STEMS.length; si++) {
    for (let bi = 0; bi < BRANCHES.length; bi++) {
      const s = STEMS[si];
      const b = BRANCHES[bi]; // BRANCHES starts at 寅 (offset bi = 0..11)
      // Pick a deterministic valid Year pillar, then derive Month stem via WuHuDun
      const yearPillar = JIAZI[(si * 7 + bi * 5 + 11) % 60];
      const yearStemIdx = STEMS.indexOf(yearPillar[0]);
      const monthStem = STEMS[((yearStemIdx % 5) * 2 + 2 + bi) % 10];
      const monthPillar = monthStem + b;

      // Pick a deterministic valid Day pillar with stem === s, then derive Hour stem via WuShuDun
      const dayPillar = jiaziByStem[s][(si + bi) % jiaziByStem[s].length];
      const hourBranchIdx = (si * 3 + bi * 5 + 4) % 12;
      const hourStem = STEMS[((si % 5) * 2 + hourBranchIdx) % 10];
      const hourPillar = hourStem + ZHI_FROM_ZI[hourBranchIdx];

      const res = computePaipan({
        input_mode: 'pillars',
        gender: (si + bi) % 2 === 0 ? 'male' : 'female',
        direct_pillars: { year: yearPillar, month: monthPillar, day: dayPillar, hour: hourPillar },
      });
      assert.equal(res.ok, true, `Failed paipan for ${s}${b}: ${res.error || ''}`);
      assertChartAntiHallucination(res.data, `Sweep-${s}${b}(${yearPillar} ${monthPillar} ${dayPillar} ${hourPillar})`);
      checkedCharts++;
    }
  }
  assert.equal(checkedCharts, 120);
});

// =========================================================================
// Gate 3: Red-Team Anti-Out-of-Context Trap Suite (6 classic Bazi traps)
// =========================================================================
gate('Gate 3: Red-Team Trap 1 — 金水傷官見官 must cite 調候反為秀氣特例, never cherry-pick 為禍百端', () => {
  for (const pillars of [
    { year: '戊辰', month: '癸亥', day: '辛巳', hour: '己亥' },
    { year: '丁卯', month: '壬子', day: '庚申', hour: '丙子' },
  ]) {
    const r = computePaipan({ input_mode: 'pillars', gender: 'female', direct_pillars: pillars });
    assert.equal(r.ok, true);
    assertChartAntiHallucination(r.data, `Trap1-${pillars.day}`);
    const gj = r.data.multi_school_analysis.geju;
    assert.ok(
      gj.classicalCitations.some((c) => c.citationId === 'zp_qihou_shangguan' && c.quote.includes('金水見之，反為秀氣')),
      `Trap 1 failed for ${JSON.stringify(pillars)}`
    );
  }
});

gate('Gate 4: Red-Team Trap 2 — 雜氣正印帶傷官＋寅巳申三刑 must audit flaws, cite 子平正宗, and flag tomb conflict', () => {
  const r = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-20T08:00:00Z',
  });
  assert.equal(r.ok, true);
  assertChartAntiHallucination(r.data, 'Trap2-Chiayi1980');
  const ms = r.data.multi_school_analysis;
  assert.notEqual(ms.geju.patternStatus, '成格清纯');
  assert.notEqual(ms.wangshuai.clarityAndTruth?.clarity, '一清到底');
  assert.ok(ms.geju.classicalCitations.some((c) => c.citationId === 'zp_zaqi'));
  assert.ok(ms.geju.classicalCitations.some((c) => c.citationId === 'zp_muku'));
  assert.ok(ms.geju.classicalCitations.some((c) => c.citationId === 'zz_xingchong_poge'));
  assert.ok(
    ms.synthesis.epistemicBoundaries.schoolConflicts.some((sc) => sc.topic.includes('四墓庫刑沖')),
    'Must explicitly surface blind-vs-ziping tomb conflict in epistemicBoundaries'
  );
  assert.ok(
    ms.synthesis.blindCitations.every((c) => c.sourceType === 'school_axiom'),
    'Blind citations must be strictly school_axiom'
  );
});

gate('Gate 5: Red-Team Trap 3 — 身弱財格見雙殺透印 must cite 財格佩印 + 千里命稿 + 窮通「但丁不能解凍除寒」', () => {
  const r = computePaipan({
    birthday: '2001-11-12',
    birth_time: '05:20',
    gender: 'male',
    longitude: 77.21,
    timezone_id: 'Asia/Kolkata',
    now: '2026-12-20T08:00:00Z',
  });
  assert.equal(r.ok, true);
  assertChartAntiHallucination(r.data, 'Trap3-NewDelhiR35');
  const ms = r.data.multi_school_analysis;
  assert.ok(ms.tiaohou.classicalCitations[0].quote.includes('但丁不能解凍除寒，不能大濟'));
  assert.ok(ms.geju.classicalCitations.some((c) => c.citationId === 'zp_cai_peiyin'));
  assert.ok(ms.wangshuai.classicalCitations.some((c) => c.citationId === 'qlmg_shazhong_huazhi'));
});

gate('Gate 6: Red-Team Trap 4 — 中和三七殺 must cite 千里命稿 & surface MARGINAL_STRENGTH_THRESHOLD', () => {
  const r = computePaipan({
    birthday: '1989-05-20',
    birth_time: '10:30',
    gender: 'male',
    longitude: 103.82,
    timezone_id: 'Asia/Singapore',
    now: '2026-12-20T08:00:00Z',
  });
  assert.equal(r.ok, true);
  assertChartAntiHallucination(r.data, 'Trap4-SingaporeR31');
  const ms = r.data.multi_school_analysis;
  assert.ok(ms.wangshuai.classicalCitations.some((c) => c.citationId === 'qlmg_shazhong_huazhi'));
  assert.ok(
    ms.synthesis.epistemicBoundaries.uncertaintyFlags.some((f) => f.code === 'MARGINAL_STRENGTH_THRESHOLD'),
    'Neutral heavy-officer chart must flag MARGINAL_STRENGTH_THRESHOLD'
  );
});

gate('Gate 7: Red-Team Trap 5 & 6 — 食神騎祿逢沖但書 + 甲寅寒木向陽 Option-A 精準分支命中', () => {
  // Trap 5: 食神騎祿（甲見丙寅）但年支申沖日支寅祿
  const r5 = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '戊申', month: '壬戌', day: '甲寅', hour: '丙寅' },
  });
  assert.equal(r5.ok, true);
  assertChartAntiHallucination(r5.data, 'Trap5-ShiShenQiLu');
  const liuCit = r5.data.multi_school_analysis.geju.classicalCitations.find((c) => c.citationId === 'liujun_shishenqilu');
  assert.ok(liuCit, 'Must cite liujun_shishenqilu');
  assert.equal(liuCit.sourceType, 'verbatim_modern_book');
  assert.ok(liuCit.quote.includes('沖祿者則破格'), 'Must include 沖祿者則破格 caveat');

  // Trap 6: 甲寅月 癸藏丙透（寒木向陽）
  const r6 = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '乙亥', month: '戊寅', day: '甲子', hour: '丙寅' },
  });
  assert.equal(r6.ok, true);
  assertChartAntiHallucination(r6.data, 'Trap6-HanMuXiangYang');
  const qt6 = r6.data.multi_school_analysis.tiaohou.classicalCitations[0];
  assert.ok(
    qt6.matchedBranchQuotes?.some((b) => b.quote.includes('癸藏丙透，名寒木向陽')),
    'Option-A must match 癸藏丙透 branch'
  );
  assert.ok(
    r6.data.multi_school_analysis.tiaohou.verifiedClaims.some((cl) =>
      cl.conditionAudit.some((a) => a.includes('命中原典分支'))
    ),
    'verifiedClaims must record the matched branch in conditionAudit'
  );
});

gate('Gate 8: v2.6.0 Dual-track DaYun transition window (blind 戊子 vs traditional 丁亥) & refined strong-DM ZhengYin XiangShen', () => {
  // 2026-12-21: Blind track = 戊子 (2026-01-20), Traditional Ziping precision = 丁亥 (until ~2027-12) -> MUST diverge!
  const r2026 = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-21T00:00:00Z',
  });
  assert.equal(r2026.ok, true);
  assertChartAntiHallucination(r2026.data, 'v260-Chiayi-2026');
  const ms26 = r2026.data.multi_school_analysis;
  const tp26 = ms26.timing_context.traditionalPrecisionTiming;
  assert.ok(tp26 && tp26.available, 'traditionalPrecisionTiming must be populated');
  assert.equal(ms26.timing_context.dayunPillar, '戊子');
  assert.equal(tp26.dayunPillar, '丁亥');
  assert.equal(tp26.divergesFromBlindDayun, true);
  assert.ok(tp26.firstHandoverDate.startsWith('1987-12'), `Expected 1987-12 handover, got ${tp26.firstHandoverDate}`);
  assert.ok(tp26.nextHandoverDate.startsWith('2027-12'), `Expected 2027-12 next handover, got ${tp26.nextHandoverDate}`);
  assert.ok(
    ms26.synthesis.epistemicBoundaries.uncertaintyFlags.some((f) => f.code === 'DAYUN_TRANSITION_WINDOW_DIVERGENCE'),
    'Must raise DAYUN_TRANSITION_WINDOW_DIVERGENCE flag'
  );
  assert.ok(
    ms26.synthesis.epistemicBoundaries.schoolConflicts.some((c) => c.topic.includes('大運交運時間點分歧')),
    'Must surface DaYun transition conflict in epistemicBoundaries.schoolConflicts'
  );
  const dtc = ms26.synthesis.timingConsensus.dualTrackComparison;
  assert.ok(dtc && dtc.active, 'dualTrackComparison must be active');
  assert.equal(dtc.blindDayunPillar, '戊子');
  assert.equal(dtc.traditionalDayunPillar, '丁亥');
  assert.equal(dtc.traditionalSchoolSignals.length, 4);
  assert.ok(dtc.calibrationAdvice.includes('2016') && dtc.calibrationAdvice.includes('2017-12'));

  // Refined strong-DM ZhengYin XiangShen: 火 (官杀) + 水 (食伤泄秀), NOT unconditional 金 (比劫)
  assert.deepEqual(ms26.geju.xiangShen.elements, ['火', '水']);
  assert.ok(ms26.geju.xiangShen.explanation.includes('比劫仅于原局或岁运见财攻印时作救应护印之用'));

  // 2029-06-15: Both Blind track AND Traditional precision track = 戊子 -> MUST converge (no divergence flag!)
  const r2029 = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2029-06-15T00:00:00Z',
  });
  assert.equal(r2029.ok, true);
  assertChartAntiHallucination(r2029.data, 'v260-Chiayi-2029');
  const ms29 = r2029.data.multi_school_analysis;
  assert.equal(ms29.timing_context.dayunPillar, '戊子');
  assert.equal(ms29.timing_context.traditionalPrecisionTiming.dayunPillar, '戊子');
  assert.equal(ms29.timing_context.traditionalPrecisionTiming.divergesFromBlindDayun, false);
  assert.equal(ms29.synthesis.timingConsensus.dualTrackComparison, undefined);
  assert.equal(
    ms29.synthesis.epistemicBoundaries.uncertaintyFlags.some((f) => f.code === 'DAYUN_TRANSITION_WINDOW_DIVERGENCE'),
    false
  );
});

gate('Gate 9: v2.6.1 2011-06-14 Chiayi female — zero 午未空 ambiguity, per-ten-god WuXing labels, & accurate 《滴天髓》 attribution', () => {
  const r = computePaipan({
    birthday: '2011-06-14',
    birth_time: '10:42',
    gender: 'female',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-21T00:00:00Z',
  });
  assert.equal(r.ok, true);
  assertChartAntiHallucination(r.data, 'v261-Chiayi-2011');
  const ms = r.data.multi_school_analysis;

  // 1. 新派空亡：月令午不落日空（日空辰巳），絕不可出現「月令午未空」歧義字串
  assert.equal(ms.xinpai_wuxing.xinpai.monthBranchVoid, false);
  assert.deepEqual(ms.xinpai_wuxing.xinpai.dayKongWang, ['辰', '巳']);
  assert.equal(ms.xinpai_wuxing.xinpai.strengthBasis.includes('月令午未空'), false);
  assert.ok(ms.xinpai_wuxing.xinpai.strengthBasis.includes('月令「午」不落日空（实神有效）'));
  assert.ok(ms.xinpai_wuxing.verifiedClaims[0].chartEvidence[0].includes('月柱支午（不落日空，實神有效）'));

  // 2. 正官格忌神：七殺必須明確標註屬火（同屬格局五行、忌混雜），不可合包成「忌【伤官、七杀（水）】」
  assert.equal(ms.geju.detailedSummary.includes('伤官、七杀（水）'), false);
  assert.ok(ms.geju.detailedSummary.includes('伤官(水)') && ms.geju.detailedSummary.includes('七杀(火・同属格局五行、忌混杂)'));
  assert.ok(ms.geju.verifiedClaims[0].conditionAudit.some((a) => a.includes('七殺（火・同屬格局五行、忌混雜破清）')));

  // 3. 滴天髓書名校準：不再將原著／劉伯溫原註標為《滴天髓輯要》
  for (const c of ms.wangshuai.classicalCitations) {
    if (c.citationId.startsWith('dts_')) {
      assert.equal(c.source.includes('滴天髓輯要'), false, `${c.citationId} must not misattribute to 滴天髓輯要`);
      assert.ok(c.source.includes('《滴天髓》'));
    }
  }
});

gate('Gate 10: v2.6.2 1979-07-09 00:42 civil female (己未 辛未 丁丑 庚子) — no false 純陰 branch match & calibrated weak-DM ShiShenGe', () => {
  const r = computePaipan({
    birthday: '1979-07-09',
    birth_time: '00:42',
    gender: 'female',
    use_true_solar_time: false,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-21T00:00:00Z',
  });
  assert.equal(r.ok, true);
  assertChartAntiHallucination(r.data, 'v262-1979-07-09-female');
  const p = extractPillars(r.data);
  assert.equal(`${p.year.ganzhi} ${p.month.ganzhi} ${p.day.ganzhi} ${p.hour.ganzhi}`, '己未 辛未 丁丑 庚子');

  const ms = r.data.multi_school_analysis;

  // 1. 窮通寶鑑 qt_丁未 不得對非純陰盤誤命中「皆一派丁未之類，此為純陰，終無大用」
  const qtCit = ms.tiaohou.classicalCitations.find((c) => c.citationId === 'qt_丁未');
  assert.ok(qtCit, 'qt_丁未 citation must exist');
  const matched = qtCit.matchedBranchQuotes || [];
  assert.equal(
    matched.some((m) => m.quote.includes('純陰') || m.quote.includes('一派丁未')),
    false,
    `qt_丁未 falsely matched 純陰/一派丁未 on 己未 辛未 丁丑 庚子: ${JSON.stringify(matched)}`
  );

  // 2. 傳統格局派：身弱食神格兼雙未沖丑，不可過譽為「成格清纯」或「成格有救应・次清」
  assert.equal(ms.geju.primaryPattern.name, '杂气食神格');
  assert.equal(ms.geju.patternStatus, '成中有瑕');
  assert.equal(ms.geju.purityLevel, '混杂');
  assert.ok(
    ms.geju.poGeFactors.some((f) => f.includes('身弱') && f.includes('食神')),
    `Expected weak-DM ShiShen flaw in poGeFactors: ${JSON.stringify(ms.geju.poGeFactors)}`
  );
  assert.ok(
    ms.geju.xiangShen.elements.includes('火') && ms.geju.xiangShen.elements.includes('木'),
    `Weak Ding DM ShiShenGe should prioritize 火/木 (印比) in xiangShen: ${JSON.stringify(ms.geju.xiangShen)}`
  );

  // 3. 新派空亡：月令未不落日空（日空申酉），新派只查日空不跨柱套用年空
  assert.equal(ms.xinpai_wuxing.xinpai.monthBranchVoid, false);
  assert.ok(ms.xinpai_wuxing.xinpai.strengthBasis.includes('月令「未」不落日空（实神有效）'));
  assert.equal(ms.xinpai_wuxing.xinpai.voidHits.some((v) => v.includes('落年空')), false);
});

gate('Gate 11: v2.6.3 2015-09-04 09:48 Chiayi female (乙未 甲申 癸未 丁巳) — calibrated clarity, GeJu void/layered damage, autumn humidity, & Liang gating', () => {
  const r = computePaipan({
    birthday: '2015-09-04',
    birth_time: '09:48',
    gender: 'female',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-21T00:00:00Z',
  });
  assert.equal(r.ok, true);
  assertChartAntiHallucination(r.data, 'v263-2015-09-04-Chiayi-female');
  const p = extractPillars(r.data);
  assert.equal(`${p.year.ganzhi} ${p.month.ganzhi} ${p.day.ganzhi} ${p.hour.ganzhi}`, '乙未 甲申 癸未 丁巳');

  const ms = r.data.multi_school_analysis;

  // 1. 旺衰派清濁：月令申落日空＋巳申刑合＋偏弱乏比劫印星透助，絕不可誤評「一清到底」
  assert.equal(ms.wangshuai.strengthLevel, '偏弱');
  assert.notEqual(ms.wangshuai.clarityAndTruth?.clarity, '一清到底');
  assert.equal(ms.wangshuai.clarityAndTruth?.clarity, '半浊半清');
  assert.ok(
    (ms.wangshuai.hiddenArches || []).some((a) => a.archedBranch === '午' && a.note.includes('不成完整三合／三会局')),
    `hiddenArches note must clarify 兩字不成完整三合／三會局: ${JSON.stringify(ms.wangshuai.hiddenArches)}`
  );

  // 2. 傳統格局派：偏弱正印格兼月令落日空、巳申刑合、財星與層層食傷透干且無比劫護印，不可過譽為「成格有救应・次清」
  assert.equal(ms.geju.primaryPattern.name, '正印格');
  assert.equal(ms.geju.patternStatus, '成中有瑕');
  assert.equal(ms.geju.purityLevel, '混杂');
  assert.ok(ms.geju.poGeFactors.some((f) => f.includes('巳申刑合')), 'geju must flag 巳申刑合');
  assert.ok(ms.geju.poGeFactors.some((f) => f.includes('旬空')), 'geju must flag 月令落日柱旬空');

  // 3. 調候派：初秋申月不可過重評為「極燥」，且不應無關附掛梁湘潤「辛日寅月／獨一用神」特例引文
  assert.equal(ms.tiaohou.climateDiagnosis.humidity, '偏燥');
  assert.equal(
    ms.tiaohou.classicalCitations.some((c) => c.citationId === 'liang_qiongtong_duyi'),
    false,
    'liang_qiongtong_duyi should not be attached to irrelevant 癸申 chart'
  );

  // 4. 新派空亡：月令申落日空（申酉空），依年支未重定為新派身弱
  assert.equal(ms.xinpai_wuxing.xinpai.monthBranchVoid, true);
});

gate('Gate 12: v2.8.0 JinBuHuan 120-entry DaYun table & SanMing 120-entry Day-Hour auxiliary corpus integrity', () => {
  const jbhCorpus = require('../src/data/jinbuhuan-dayun.json');
  const smCorpus = require('../src/data/sanming-dayhour.json');

  // 1. JinBuHuan exhaustive 120-entry sweep
  assert.equal(Object.keys(jbhCorpus.entries).length, 120);
  assert.equal(jbhCorpus.sourceType, 'verbatim_modern_book');
  for (const stem of STEMS) {
    for (const br of BRANCHES) {
      const k = `${stem}${br}`;
      const e = jbhCorpus.entries[k];
      assert.ok(e, `Missing jinbuhuan key ${k}`);
      assert.equal(
        e.favorableDayunBranches.some((b) => e.unfavorableDayunBranches.includes(b)),
        false,
        `Overlapping fav/unfav branches in ${k}`
      );
      assert.equal(/[夭死]|壽損/.test(e.structuralNote), false, `Scare word in jinbuhuan ${k}`);
      assert.equal(SIMPLIFIED_LEAK_RE.test(e.structuralNote), false, `Simplified leak in jinbuhuan ${k}`);
    }
  }

  // 2. SanMing exhaustive 120-entry + dayPillarClauses sweep
  assert.equal(Object.keys(smCorpus.entries).length, 120);
  assert.equal(smCorpus.sourceType, 'verbatim_classic');
  assert.equal(smCorpus.auxiliaryOnly, true);
  assert.equal(Object.keys(smCorpus.entries['乙日辛巳'].dayPillarClauses).length, 0, '乙日辛巳 must reject cross-hour 庚辰時 garbage');

  let dpTotal = 0;
  for (const [k, e] of Object.entries(smCorpus.entries)) {
    assert.ok(e.generalPoem.length > 0 && e.generalProse.length > 0, `Empty general text in ${k}`);
    const hourGz = k.slice(2, 4);
    for (const [dp, clause] of Object.entries(e.dayPillarClauses)) {
      dpTotal++;
      assert.ok(clause.includes(hourGz), `${k}/${dp} clause must match hour ${hourGz}`);
    }
    const concat = `${e.generalPoem}${e.generalProse}${Object.values(e.dayPillarClauses).join('')}`;
    assert.equal(/(夭|法死|惡死|凶死|刑死|死不全屍|屍不全死|不得善終|難善終|自縊|橫死|#\s*\d+-\d+|\b[12]-\d{2,3}\b)/.test(concat), false, `Unsafe/private leak in SanMing ${k}`);
    assert.equal(SIMPLIFIED_LEAK_RE.test(concat), false, `Simplified leak in SanMing ${k}`);
  }
  assert.ok(dpTotal >= 690, `Expected >=690 validated dayPillarClauses, got ${dpTotal}`);

  // 3. Runtime integration check on 1980-07-16 09:55 Chiayi (庚申 癸未 庚寅 辛巳)
  const r = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-21T00:00:00Z',
  });
  const ms = r.data.multi_school_analysis;
  assert.equal(ms.tiaohou.jinBuHuanDayun.key, '庚未');
  assert.deepEqual(ms.tiaohou.jinBuHuanDayun.favorableDayunBranches, ['寅', '卯', '巳']);
  assert.deepEqual(ms.tiaohou.jinBuHuanDayun.unfavorableDayunBranches, ['戌', '丑']);
  assert.equal(ms.tiaohou.jinBuHuanDayun.currentDayunBranchHit.dayunBranch, '子');
  assert.equal(ms.geju.sanMingDayHour.key, '庚日辛巳');
  assert.equal(ms.geju.sanMingDayHour.auxiliaryOnly, true);
  assert.ok(ms.geju.sanMingDayHour.dayPillarClause.startsWith('庚寅日辛巳時'));
});

gate('Gate 13: v2.9.0 six-pillar mode (hour_unknown), deceased_year cutoff, lunar parity, & historicalCalibration', () => {
  // 1. Six-pillar mode: omitting birth_time (no hour guessing)
  const six1 = computePaipan({
    birthday: '1990-05-15',
    gender: 'male',
    now: '2026-12-21T00:00:00Z',
  });
  assert.equal(six1.ok, true);
  assert.equal(six1.data.hour_unknown, true);
  assert.equal(six1.data.bazi.hour_pillar.heavenly_stem, '');
  assert.equal(six1.data.bazi.hour_pillar.earthly_branch, '');
  assert.equal(six1.data.minggong, '');
  assert.equal(six1.data.shenggong, '');
  assertChartAntiHallucination(six1.data, 'v290-six-pillar-omitted');
  const sixFlags = six1.data.multi_school_analysis.synthesis.epistemicBoundaries.uncertaintyFlags;
  assert.ok(sixFlags.some((f) => f.code === 'HOUR_PILLAR_UNKNOWN'), 'six-pillar mode must emit HOUR_PILLAR_UNKNOWN');
  assert.equal(sixFlags.some((f) => f.code === 'SHICHEN_BOUNDARY_WARNING'), false, 'six-pillar mode must skip SHICHEN_BOUNDARY_WARNING');
  assert.equal(six1.data.multi_school_analysis.geju.sanMingDayHour, undefined);
  assert.equal(six1.data.multi_school_analysis.xinpai_wuxing.xinpai.adjacentThreeChars.length, 2);

  // Also test explicit birth_time: '未知'
  const six2 = computePaipan({
    birthday: '1990-05-15',
    birth_time: '未知',
    gender: 'male',
    now: '2026-12-21T00:00:00Z',
  });
  assert.equal(six2.ok, true);
  assert.equal(six2.data.hour_unknown, true);

  // 2. Deceased year cutoff: truncate da_yun & liu_nian strictly <= deceased_year
  const dec = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    deceased_year: 2010,
  });
  assert.equal(dec.ok, true);
  assert.equal(dec.data.deceased_year, 2010);
  assertChartAntiHallucination(dec.data, 'v290-deceased-2010');
  const decMs = dec.data.multi_school_analysis;
  assert.equal(decMs.timing_context.targetYear, 2010);
  assert.equal(decMs.timing_context.deceasedYear, 2010);
  for (const dy of dec.data.da_yun) {
    assert.ok(dy.start_year <= 2010, `DaYun start_year ${dy.start_year} exceeds deceased_year 2010`);
    for (const ln of dy.liu_nian || []) {
      assert.ok(ln.year <= 2010, `LiuNian year ${ln.year} exceeds deceased_year 2010`);
    }
  }
  assert.ok(
    decMs.synthesis.epistemicBoundaries.uncertaintyFlags.some((f) => f.code === 'DECEASED_YEAR_ANCHORED'),
    'deceased_year must emit DECEASED_YEAR_ANCHORED'
  );
  const decCal = decMs.synthesis.timingConsensus.historicalCalibration;
  assert.ok(decCal && decCal.anchorYear === 2010);
  for (const cp of decCal.checkpoints) {
    assert.ok(cp.year < 2010, `deceased historical checkpoint ${cp.year} must be < 2010`);
  }

  // 3. Lunar input direct parity with Solar 1990-05-15 12:00 (農曆 1990-04-21)
  const lunar = computePaipan({
    birthday: '1990-04-21',
    birth_time: '12:00',
    gender: 'male',
    is_lunar: true,
    use_true_solar_time: false,
    now: '2026-12-21T00:00:00Z',
  });
  const solar = computePaipan({
    birthday: '1990-05-15',
    birth_time: '12:00',
    gender: 'male',
    use_true_solar_time: false,
    now: '2026-12-21T00:00:00Z',
  });
  assert.equal(lunar.ok, true);
  assert.equal(solar.ok, true);
  const lp = extractPillars(lunar.data);
  const sp = extractPillars(solar.data);
  assert.equal(
    `${lp.year.ganzhi} ${lp.month.ganzhi} ${lp.day.ganzhi} ${lp.hour.ganzhi}`,
    `${sp.year.ganzhi} ${sp.month.ganzhi} ${sp.day.ganzhi} ${sp.hour.ganzhi}`
  );

  // 4. Historical calibration checkpoints on 1980-07-16 Chiayi + graceful unavailable for young child
  const adult = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-21T00:00:00Z',
  });
  const cal = adult.data.multi_school_analysis.synthesis.timingConsensus.historicalCalibration;
  assert.ok(cal, 'historicalCalibration missing');
  assert.equal(cal.available, true);
  assert.equal(cal.anchorYear, 2026);
  assert.ok(cal.checkpoints.length >= 2 && cal.checkpoints.length <= 3, `Expected 2-3 checkpoints, got ${cal.checkpoints.length}`);
  for (const cp of cal.checkpoints) {
    assert.ok(cp.year < 2026 && cp.age >= 14, `Checkpoint year=${cp.year}, age=${cp.age} out of bounds`);
    assert.ok(cp.liunianPillar.length === 2 && cp.dayunPillar.length === 2);
    assert.ok(cp.triggerBasis.length > 5 && cp.verificationPrompt.length > 10);
  }

  const child = computePaipan({
    birthday: '2020-01-01',
    birth_time: '10:00',
    gender: 'female',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-21T00:00:00Z',
  });
  assert.equal(child.ok, true);
  const childCal = child.data.multi_school_analysis.synthesis.timingConsensus.historicalCalibration;
  assert.equal(childCal.available, false);
  assert.equal(childCal.checkpoints.length, 0);
});

gate('Gate 14: v3.0.0 3-pillar direct mode, full 12-DaYun timeline (+ deceased_year truncation), & 12-LiuYue 5-school scanner', () => {
  const { analyzeAnnualLiuYue } = require('../dist/core/schools/TimelineAnalyzer.js');
  const { LocalChartAdapter } = require('../dist/core/LocalChartAdapter.js');

  // 1. Three-pillar direct mode (no hour)
  const three = computePaipan({
    input_mode: 'pillars',
    gender: 'male',
    direct_pillars: { year: '庚申', month: '癸未', day: '庚寅' },
  });
  assert.equal(three.ok, true);
  assert.equal(three.data.hour_unknown, true);
  assert.equal(three.data.bazi.hour_pillar.heavenly_stem, '');
  assert.equal(three.data.bazi.hour_pillar.earthly_branch, '');
  assertChartAntiHallucination(three.data, 'v300-three-pillar-direct');
  assert.ok(
    three.data.multi_school_analysis.synthesis.epistemicBoundaries.uncertaintyFlags.some(
      (f) => f.code === 'HOUR_PILLAR_UNKNOWN'
    )
  );

  // 2. Full 12-DaYun timeline on Chiayi 1980 + deceased_year truncation
  const full = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    now: '2026-12-21T00:00:00Z',
  });
  const tl = full.data.multi_school_analysis.synthesis.timingConsensus.dayunTimeline;
  assert.ok(tl && tl.available === true);
  assert.equal(tl.totalSteps, 12);
  assert.equal(tl.steps.length, 12);
  assert.ok(tl.steps.some((s) => s.pillar === '戊子' && s.isCurrent === true));
  assert.equal(SIMPLIFIED_LEAK_RE.test(JSON.stringify(tl)), false, 'dayunTimeline must be pure Traditional Chinese');

  const dec = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    deceased_year: 2010,
  });
  const decTl = dec.data.multi_school_analysis.synthesis.timingConsensus.dayunTimeline;
  assert.equal(decTl.truncatedAtDeceasedYear, 2010);
  assert.ok(decTl.steps.length < 12 && decTl.steps.every((s) => (s.startYear || 0) <= 2010 && (s.endYear || 0) <= 2010));

  // 3. 12-LiuYue five-school scanner for 2026
  const adapter = new LocalChartAdapter();
  const baseMonths = adapter.buildFlowMonths(2026, '庚');
  const scan = analyzeAnnualLiuYue(full.data, 2026, baseMonths);
  assert.equal(scan.available, true);
  assert.equal(scan.targetYear, 2026);
  assert.equal(scan.liunianPillar, '丙午');
  assert.equal(scan.dayunPillar, '戊子');
  assert.equal(scan.months.length, 12);
  assert.ok(scan.annualSummary.taiSuiClashMonth && scan.annualSummary.taiSuiClashMonth.includes('庚子'));
  assert.equal(SIMPLIFIED_LEAK_RE.test(JSON.stringify(scan)), false, 'annual liuyue scan must be pure Traditional Chinese');
});

gate('Gate 15: v3.2.0 Option A Five Elements flat static (30-day exact) x dynamic (month x2 + 1.5/1.2/1.0/0.8/0.6) + methodologyBoundary', () => {
  const ELS = ['木', '火', '土', '金', '水'];

  // 1. All 5 seasonal regimes (Spring 寅, Summer 午, Autumn 申, Winter 子, Four-Season Earth 未)
  const seasonCases = [
    { name: '春寅月', pillars: { year: '甲寅', month: '丙寅', day: '甲寅', hour: '丙寅' }, expectWang: '木', expectXiang: '火', expectXiu: '水', expectQiu: '金', expectSi: '土' },
    { name: '夏午月', pillars: { year: '甲午', month: '庚午', day: '丙午', hour: '甲午' }, expectWang: '火', expectXiang: '土', expectXiu: '木', expectQiu: '水', expectSi: '金' },
    { name: '秋申月', pillars: { year: '庚申', month: '甲申', day: '庚申', hour: '甲申' }, expectWang: '金', expectXiang: '水', expectXiu: '土', expectQiu: '火', expectSi: '木' },
    { name: '冬子月', pillars: { year: '壬子', month: '壬子', day: '壬子', hour: '庚子' }, expectWang: '水', expectXiang: '木', expectXiu: '金', expectQiu: '土', expectSi: '火' },
    { name: '四季未月', pillars: { year: '庚申', month: '癸未', day: '庚寅', hour: '辛巳' }, expectWang: '土', expectXiang: '金', expectXiu: '火', expectQiu: '木', expectSi: '水' },
  ];

  for (const sc of seasonCases) {
    const r = computePaipan({ input_mode: 'pillars', gender: 'male', direct_pillars: sc.pillars });
    assert.equal(r.ok, true, `${sc.name} failed: ${r.message}`);
    const prop = r.data.wu_xing_proportion;
    assert.ok(prop, `${sc.name}: wu_xing_proportion missing`);
    assert.deepEqual(prop, r.data.multi_school_analysis.wangshuai.quantitative.wuxingProportions);

    // Flat static total = 240 (4 stems x 30 + 4 branches x 30)
    assert.equal(prop.staticTotal, 240, `${sc.name}: staticTotal must be 240`);
    assert.equal(prop.weightsSpec.monthBranchDynamicMultiplier, 2);

    // Month branch has dynamic multiplier 2.0; non-month branches have 1.0
    for (const pb of prop.pillarBreakdown) {
      assert.equal(pb.stem.staticScore, 30);
      assert.equal(pb.branch.baseWeight, 30);
      assert.equal(pb.branch.monthBranchMultiplier, pb.pillar === 'month' ? 2 : 1);
      const daysSum = pb.branch.hiddenStems.reduce((s, h) => s + h.days, 0);
      assert.equal(daysSum, 30, `${sc.name}/${pb.pillar}: hidden stem days sum ${daysSum} != 30`);
    }

    // Exact 100.0% sum for both static & dynamic percentages
    const staticSum = Number(ELS.reduce((acc, el) => acc + prop.staticPercentages[el], 0).toFixed(1));
    const dynSum = Number(ELS.reduce((acc, el) => acc + prop.dynamicPercentages[el], 0).toFixed(1));
    assert.equal(staticSum, 100.0, `${sc.name}: staticPercentages sum ${staticSum} != 100.0`);
    assert.equal(dynSum, 100.0, `${sc.name}: dynamicPercentages sum ${dynSum} != 100.0`);

    // Option A seasonal 旺相休囚死 states & multipliers (1.5 / 1.2 / 1.0 / 0.8 / 0.6)
    assert.equal(prop.elements[sc.expectWang].seasonalState, '旺');
    assert.equal(prop.elements[sc.expectWang].seasonalMultiplier, 1.5);
    assert.equal(prop.elements[sc.expectXiang].seasonalState, '相');
    assert.equal(prop.elements[sc.expectXiang].seasonalMultiplier, 1.2);
    assert.equal(prop.elements[sc.expectXiu].seasonalState, '休');
    assert.equal(prop.elements[sc.expectXiu].seasonalMultiplier, 1.0);
    assert.equal(prop.elements[sc.expectQiu].seasonalState, '囚');
    assert.equal(prop.elements[sc.expectQiu].seasonalMultiplier, 0.8);
    assert.equal(prop.elements[sc.expectSi].seasonalState, '死');
    assert.equal(prop.elements[sc.expectSi].seasonalMultiplier, 0.6);

    // Exact static decomposition: staticTotalScore === stem + main + mid + residue
    for (const el of ELS) {
      const e = prop.elements[el];
      const recon = Number((e.staticStemScore + e.staticBranchMainScore + e.staticBranchMidScore + e.staticBranchResidueScore).toFixed(2));
      assert.ok(Math.abs(recon - e.staticTotalScore) <= 0.02, `${sc.name}/${el}: static breakdown mismatch ${recon} vs ${e.staticTotalScore}`);
    }

    // Methodology boundary transparency
    assert.ok(prop.methodologyBoundary && prop.methodologyBoundary.classicalBasis.length >= 3);
    assert.ok(prop.methodologyBoundary.modernQuantificationCoefficients.length >= 2);
    assert.ok(prop.methodologyBoundary.usageNote.length > 20);
    assert.equal(SIMPLIFIED_LEAK_RE.test(JSON.stringify(prop)), false, `${sc.name}: simplified char leaked in wu_xing_proportion`);
  }

  // 2. Exact 30-day 人元分野 verification on 巳 (丙16/庚9/戊5), 申 (庚17/戊10/壬3), 寅 (甲16/丙7/戊7)
  //    using 1980-07-16 (庚申 癸未 庚寅 辛巳) which contains all three four-birth branches!
  const b1980 = computePaipan({ input_mode: 'pillars', gender: 'male', direct_pillars: { year: '庚申', month: '癸未', day: '庚寅', hour: '辛巳' } });
  const pb1980 = b1980.data.wu_xing_proportion.pillarBreakdown;
  const shenMap = Object.fromEntries(pb1980[0].branch.hiddenStems.map((h) => [h.stem, h]));
  assert.equal(shenMap['庚'].days, 17);
  assert.equal(shenMap['戊'].days, 10);
  assert.equal(shenMap['壬'].days, 3);
  const yinMap = Object.fromEntries(pb1980[2].branch.hiddenStems.map((h) => [h.stem, h]));
  assert.equal(yinMap['甲'].days, 16);
  assert.equal(yinMap['丙'].days, 7);
  assert.equal(yinMap['戊'].days, 7);
  const siMap = Object.fromEntries(pb1980[3].branch.hiddenStems.map((h) => [h.stem, h]));
  assert.equal(siMap['丙'].days, 16);
  assert.equal(siMap['庚'].days, 9);
  assert.equal(siMap['庚'].role, '中氣');
  assert.equal(siMap['戊'].days, 5);
  assert.equal(siMap['戊'].role, '餘氣');

  // 3. Exact 2015-09-04 09:48 Chiayi female (乙未 甲申 癸未 丁巳) Option A benchmark
  const b2015 = computePaipan({
    birthday: '2015-09-04',
    birth_time: '09:48',
    gender: 'female',
    birth_place: '嘉義市',
    longitude: 120.45,
    use_true_solar_time: true,
    now: '2026-12-21T00:00:00Z',
  });
  const p2015 = b2015.data.wu_xing_proportion;
  assert.deepEqual(p2015.staticPercentages, { 金: 10.8, 土: 21.3, 火: 26.7, 水: 13.7, 木: 27.5 });
  assert.deepEqual(p2015.dynamicPercentages, { 金: 24.9, 土: 23.5, 火: 19.7, 水: 16.6, 木: 15.3 });

  // 4. Hidden stem residue inclusion: 1979-07-09 00:42 civil (己未 辛未 丁丑 庚子) has surface 木=0,
  //    but two 未 branches carry residue 乙木 (3 days each = 6/240 = 2.5%), so staticBranchResidueScore === 6 and dynamicPercentage > 0!
  const hiddenWood = computePaipan({
    birthday: '1979-07-09',
    birth_time: '00:42',
    gender: 'female',
    use_true_solar_time: false,
    now: '2026-12-21T00:00:00Z',
  });
  const hwProp = hiddenWood.data.wu_xing_proportion;
  assert.equal(hwProp.elements.木.surfaceCount, 0);
  assert.equal(hwProp.elements.木.staticBranchResidueScore, 6);
  assert.ok(hwProp.elements.木.dynamicPercentage > 0, '納入藏干後木占比不可為 0%');
  assert.equal(hwProp.missingElements.includes('木'), false, '兩未藏乙木，計入藏干後不得判為完全缺木');

  // 5. Six-pillar mode (hour_unknown): excludes hour pillar cleanly (staticTotal = 180), sums to exact 100.0%
  const six = computePaipan({ birthday: '1990-05-15', gender: 'male', now: '2026-12-21T00:00:00Z' });
  const sixProp = six.data.wu_xing_proportion;
  assert.equal(sixProp.hourUnknown, true);
  assert.equal(sixProp.staticTotal, 180);
  assert.equal(sixProp.pillarBreakdown.length, 3);
  assert.equal(Number(ELS.reduce((acc, el) => acc + sixProp.staticPercentages[el], 0).toFixed(1)), 100.0);
  assert.equal(Number(ELS.reduce((acc, el) => acc + sixProp.dynamicPercentages[el], 0).toFixed(1)), 100.0);
});

gate('Gate 16: v3.3.0 4-chart NotebookLM calibration red-team regression (7 precision fixes)', () => {
  // Chart A: 2015-09-04 09:48 Chiayi female (乙未 甲申 癸未 丁巳)
  // Fix 1 (XinPai follow-weak after month void), Fix 6 (dual-track DaYun), Fix 7 (zz_xingchong_poge caveat)
  const r2015 = computePaipan({
    birthday: '2015-09-04',
    birth_time: '09:48',
    gender: 'female',
    birth_place: '嘉義市',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    use_true_solar_time: true,
    now: '2026-12-26T00:00:00Z',
  });
  assert.equal(r2015.ok, true);
  assertChartAntiHallucination(r2015.data, 'v330-2015-female');
  const ms15 = r2015.data.multi_school_analysis;
  assert.equal(ms15.xinpai_wuxing.xinpai.xinpaiStrength, '新派从弱', '2015 申空無實神印比必須判新派從弱');
  assert.deepEqual(ms15.xinpai_wuxing.xinpai.favorableElements, ['木', '火', '土']);
  assert.deepEqual(ms15.xinpai_wuxing.xinpai.unfavorableElements, ['水', '金']);
  const dy15 = ms15.synthesis.timingConsensus.dayunTimeline;
  assert.ok(dy15 && dy15.dualTrackNote && dy15.steps.length >= 8);
  assert.ok(dy15.steps[1].traditionalRange && dy15.steps[1].blindRange, '2015 丙戌大運須並列傳統與盲派區間');
  assert.ok(dy15.steps[1].traditionalRange.startsWith('2026-12'));
  const zz15 = ms15.geju.classicalCitations.find((c) => c.citationId === 'zz_xingchong_poge');
  if (zz15) {
    assert.ok(zz15.explanation.includes('他造舉例'), 'zz_xingchong_poge 須醒目標註他造舉例');
  }

  // Chart B: 1979-07-09 00:42 Chiayi female with DST & TST -> 1979-07-08 23:38 (己未 辛未 丙子 庚子)
  // Fix 2 (no cross-pillar year-void & zero 未未落空), Fix 3a (丙辛合 no Fire->Earth->Metal contradiction),
  // Fix 4a (GeJu 子未相害 + branch 傷官見官, NOT 成格清纯), Fix 5 (TiaoHou cooling offset)
  const r1979 = computePaipan({
    birthday: '1979-07-09',
    birth_time: '00:42',
    gender: 'female',
    birth_place: '嘉義市',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    use_true_solar_time: true,
    now: '2026-12-26T00:00:00Z',
  });
  assert.equal(r1979.ok, true);
  assertChartAntiHallucination(r1979.data, 'v330-1979-bingzi');
  const p79 = extractPillars(r1979.data);
  assert.equal(`${p79.year.ganzhi} ${p79.month.ganzhi} ${p79.day.ganzhi} ${p79.hour.ganzhi}`, '己未 辛未 丙子 庚子');
  const ms79 = r1979.data.multi_school_analysis;

  // GeJu must catch 子未相害 & branch 傷官見官 — NEVER 成格清纯!
  assert.notEqual(ms79.geju.patternStatus, '成格清纯', '兩未穿兩子兼地支傷官見官絕不可判成格清純');
  assert.ok(
    ms79.geju.poGeFactors.some((f) => f.includes('子未相害') || f.includes('穿害')),
    `Expected 子未相害 in poGeFactors: ${JSON.stringify(ms79.geju.poGeFactors)}`
  );
  assert.ok(
    ms79.geju.poGeFactors.some((f) => f.includes('伤官见官')),
    `Expected branch 伤官见官 in poGeFactors: ${JSON.stringify(ms79.geju.poGeFactors)}`
  );

  // WuXingPai: 丙辛合 removes 辛 and stops 丙 from generating 土 -> chains must be 土生金, NOT 火生土生金!
  assert.equal(
    ms79.xinpai_wuxing.wuxingPai.natalStemFlow.generationChains.some((c) => c.includes('火生土')),
    false,
    `Combined DM 丙 must not emit 火生土: ${JSON.stringify(ms79.xinpai_wuxing.wuxingPai.natalStemFlow)}`
  );
  assert.ok(ms79.xinpai_wuxing.wuxingPai.natalStemFlow.generationChains.includes('土生金'));

  // XinPai: strict day-only KongWang (丙子空申酉 -> 日支子 is NOT void, no 落年空, no 未未落空!)
  assert.equal(ms79.xinpai_wuxing.xinpai.voidHits.length, 0);
  const dayAdj79 = ms79.xinpai_wuxing.xinpai.adjacentThreeChars.find((a) => a.position === '日支');
  assert.equal(dayAdj79.isVoid, false, '日支子不可被年空判空亡');
  assert.equal(ms79.xinpai_wuxing.xinpai.strengthBasis.includes('未未落空'), false);
  assert.ok(ms79.xinpai_wuxing.xinpai.strengthBasis.includes('月令「未」不落日空（实神有效）'));

  // TiaoHou: dual 子 water cools the 未 month (waterColdIndex >= fireEarthIndex) -> effectiveUrgency downgraded from critical
  assert.ok(ms79.tiaohou.climateDiagnosis.waterColdIndex >= ms79.tiaohou.climateDiagnosis.fireEarthIndex);
  assert.equal(ms79.tiaohou.climateDiagnosis.monthInnateUrgency, 'critical');
  assert.notEqual(ms79.tiaohou.climateDiagnosis.effectiveUrgency, 'critical');
  assert.equal(ms79.tiaohou.climateDiagnosis.humidity, '中和');

  // Chart C: 1980-07-16 09:55 Chiayi male (庚申 癸未 庚寅 辛巳)
  // Fix 3b (Traditional track 丁亥+2026丙午 dayMasterUnderAttack must prescribe 土 ONLY, NEVER 木!),
  // Fix 4b (ZaQi basis notes 後世通融; ZhengYin XiangShen excludes 正官 when 癸傷官 is visible),
  // Fix 5 (TiaoHou effectiveUrgency calibrated), Fix 7b (gender rule in groundingContract)
  const r1980 = computePaipan({
    birthday: '1980-07-16',
    birth_time: '09:55',
    gender: 'male',
    birth_place: '嘉義市',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    use_true_solar_time: true,
    now: '2026-12-26T00:00:00Z',
  });
  assert.equal(r1980.ok, true);
  assertChartAntiHallucination(r1980.data, 'v330-1980-male');
  const ms80 = r1980.data.multi_school_analysis;
  assert.ok(ms80.geju.primaryPattern.ruleBasis.includes('后世通融之法'));
  assert.equal(ms80.geju.xiangShen.tenGods.includes('正官'), false, '月干透癸傷官時不可無條件並列正官進相神');
  assert.ok(ms80.geju.xiangShen.tenGods.includes('七杀'));
  assert.equal(ms80.tiaohou.climateDiagnosis.monthInnateUrgency, 'high');
  assert.equal(ms80.tiaohou.climateDiagnosis.effectiveUrgency, 'moderate');

  // Traditional track (丁亥 + 2026丙午) WuXingPai must NEVER recommend 木 when DM 庚 is under Fire attack!
  const tradTrack = ms80.synthesis.timingConsensus.dualTrackComparison;
  assert.ok(tradTrack && tradTrack.active);
  const wxSignal = tradTrack.traditionalSchoolSignals.find((s) => s.school.includes('五行派'));
  assert.ok(wxSignal && wxSignal.signal.includes('首取印星【土】'), `Expected 土 rescue on 丁亥+丙午: ${wxSignal?.signal}`);
  assert.ok(wxSignal.signal.includes('严禁先补【木】') || wxSignal.signal.includes('嚴禁先補【木】'));
  assert.equal(wxSignal.signal.includes('木、土'), false, '日主受剋時不可混列「木、土」通關');
  assert.ok(ms80.synthesis.groundingContract.mandatoryRules[0].includes('性別'));

  // Chart D: 2011-06-14 10:21 Chiayi female (辛卯 甲午 庚子 辛巳)
  // Fix 2b (zero 午未落空), Fix 6 (dual-track DaYun 2018-2027 blind vs 2019-03~2029-03 traditional)
  const r2011 = computePaipan({
    birthday: '2011-06-14',
    birth_time: '10:21',
    gender: 'female',
    birth_place: '嘉義市',
    longitude: 120.45,
    timezone_id: 'Asia/Taipei',
    use_true_solar_time: true,
    now: '2026-12-26T00:00:00Z',
  });
  assert.equal(r2011.ok, true);
  assertChartAntiHallucination(r2011.data, 'v330-2011-female');
  const ms11 = r2011.data.multi_school_analysis;
  assert.ok(ms11.xinpai_wuxing.xinpai.strengthBasis.includes('月令「午」不落日空（实神有效）'));
  const step0 = ms11.synthesis.timingConsensus.dayunTimeline.steps[0];
  assert.equal(step0.pillar, '乙未');
  assert.equal(step0.blindRange, '2018–2027');
  assert.ok(step0.traditionalRange && step0.traditionalRange.startsWith('2019-03'), `Expected 2019-03 traditionalRange, got ${step0.traditionalRange}`);
});

gate('Gate 17: v3.5.1 Universal property-based invariant sweep (180+ charts across all 10 stems x 12 months + 20 dayun-direction parity cases — zero per-birthday hardcoding)', () => {
  const { GENERATES, GENERATED_BY, CONTROLS, CONTROLLED_BY, STEM_ELEMENT, BRANCH_ELEMENT } = require('../dist/core/schools/shared');
  const STEMS_10 = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const BRANCHES_12 = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const VALID_GZ_BY_STEM = {};
  const VALID_GZ_BY_BRANCH = {};
  for (let i = 0; i < 60; i++) {
    const s = STEMS_10[i % 10];
    const b = BRANCHES_12[i % 12];
    const gz = s + b;
    (VALID_GZ_BY_STEM[s] = VALID_GZ_BY_STEM[s] || []).push(gz);
    (VALID_GZ_BY_BRANCH[b] = VALID_GZ_BY_BRANCH[b] || []).push(gz);
  }
  const pickGzByBranch = (b, preferParityIdx = 0) => VALID_GZ_BY_BRANCH[b][preferParityIdx % VALID_GZ_BY_BRANCH[b].length];
  const pickGzByStem = (s, preferIdx = 0) => VALID_GZ_BY_STEM[s][preferIdx % VALID_GZ_BY_STEM[s].length];

  // Universal Law Verifier executed on EVERY generated chart regardless of birthday
  function verifyUniversalLaws(chartData, label) {
    const p = extractPillars(chartData);
    const ms = chartData.multi_school_analysis;
    const dayEl = STEM_ELEMENT[p.day.stem];
    const resEl = GENERATED_BY[dayEl];
    const wealthEl = CONTROLS[dayEl];
    const offEl = CONTROLLED_BY[dayEl];
    const geju = ms.geju;
    const ws = ms.wangshuai;
    const sub = geju.primaryPattern.subPattern || '';
    const resourceBranches = ['year', 'month', 'day', 'hour'].filter((k) => BRANCH_ELEMENT[p[k].branch] === resEl);
    const visibleTenGods = ['year', 'month', 'hour'].map((k) => p[k].tenGod);
    const nonMonthBranchTenGods = ['year', 'day', 'hour'].map((k) => p[k].branchMainTenGod);

    // Law 1: Sub-pattern XiangShen / JiShen strict Ziping Zhenquan coherence
    if (geju.primaryPattern.tenGodCategory === '伤官') {
      if (sub === '伤官佩印') {
        assert.ok(geju.xiangShen.elements.includes(resEl), `${label}: 伤官佩印相神必含印星(${resEl})`);
        assert.ok(geju.xiangShen.elements.includes(offEl), `${label}: 伤官佩印相神必含官杀(${offEl})`);
        assert.equal(geju.xiangShen.elements.includes(wealthEl), false, `${label}: 伤官佩印相神不得混入财星(${wealthEl})`);
        assert.ok(geju.jiShen.elements.includes(wealthEl), `${label}: 伤官佩印忌神必含财星(${wealthEl})`);
        assert.equal(geju.jiShen.elements.includes(offEl), false, `${label}: 伤官佩印忌神不得列官杀(${offEl})`);
      } else if (sub === '金水伤官见官（调候特例）') {
        assert.ok(geju.xiangShen.elements.includes('火'), `${label}: 金水伤官见官相神必含火`);
        assert.equal(geju.jiShen.elements.includes('火'), false, `${label}: 金水伤官见官忌神不得含火`);
      } else if (sub === '伤官生财') {
        assert.ok(geju.xiangShen.elements.includes(wealthEl), `${label}: 伤官生财相神必含财星(${wealthEl})`);
        assert.equal(geju.jiShen.elements.includes(wealthEl), false, `${label}: 伤官生财忌神不得含财星(${wealthEl})`);
      }
    }
    if ((geju.primaryPattern.tenGodCategory === '食神' || geju.primaryPattern.tenGodCategory === '七杀') && sub === '食神制杀') {
      assert.equal(geju.xiangShen.elements.includes(wealthEl), false, `${label}: 食神制杀相神不得含财星(${wealthEl})`);
      assert.ok(geju.jiShen.elements.includes(wealthEl), `${label}: 食神制杀忌神必含财星(${wealthEl})`);
    }
    if (geju.primaryPattern.tenGodCategory === '七杀' && sub === '杀印相生') {
      assert.ok(geju.xiangShen.elements.includes(resEl), `${label}: 杀印相生相神必含印星(${resEl})`);
      assert.ok(geju.jiShen.elements.includes(wealthEl), `${label}: 杀印相生忌神必含财星(${wealthEl})`);
    }

    // Law 1b (v3.5.0–3.5.1): JianLu / YueJie / YangRen universal direction, XiangShen/JiShen coherence, & external-use-god flaw audit
    if (geju.primaryPattern.tenGodCategory === '比肩' || geju.primaryPattern.tenGodCategory === '劫财') {
      if (sub === '禄劫用官') {
        assert.equal(geju.primaryPattern.direction, '月令非用・外取吉神顺用', `${label}: 禄劫用官须标为月令非用・外取吉神顺用，不得误标逆用凶神`);
        assert.equal(geju.xiangShen.tenGods.includes('伤官'), false, `${label}: 禄劫用官相神绝不可混入伤官`);
        assert.equal(geju.xiangShen.tenGods.includes('食神'), false, `${label}: 禄劫用官相神绝不可混入食神`);
        assert.ok(geju.jiShen.tenGods.includes('伤官'), `${label}: 禄劫用官忌神必含伤官`);
        if (visibleTenGods.includes('伤官')) {
          assert.ok(geju.poGeFactors.length >= 1, `${label}: 禄劫用官透伤官必列伤官见官破格因素`);
          assert.notEqual(geju.patternStatus, '成格清纯', `${label}: 禄劫用官透伤官绝不可评为成格清纯`);
        }
        if (visibleTenGods.includes('七杀') || nonMonthBranchTenGods.includes('七杀')) {
          assert.ok(geju.poGeFactors.length >= 1, `${label}: 禄劫用官见七杀必列官杀混杂破格因素`);
          assert.notEqual(geju.patternStatus, '成格清纯', `${label}: 禄劫用官见官杀混杂不可评为成格清纯`);
        }
      } else if (sub === '阳刃用官') {
        assert.equal(geju.primaryPattern.direction, '逆用（凶神）', `${label}: 阳刃用官属阳刃凶神逆用`);
        assert.equal(geju.xiangShen.tenGods.includes('伤官'), false, `${label}: 阳刃用官相神绝不可混入伤官`);
        if (visibleTenGods.includes('伤官')) {
          assert.ok(geju.poGeFactors.length >= 1, `${label}: 阳刃用官透伤官必列伤官见官破格因素`);
          assert.notEqual(geju.patternStatus, '成格清纯', `${label}: 阳刃用官透伤官不可评为成格清纯`);
        }
      } else if (sub === '禄劫用财' || sub === '禄劫用财带食伤' || sub === '木火通明' || sub === '金水相涵') {
        assert.equal(geju.primaryPattern.direction, '月令非用・外取吉神顺用', `${label}: ${sub} 属月令非用・外取吉神顺用`);
      } else if (sub === '禄劫用煞') {
        assert.equal(geju.primaryPattern.direction, '月令非用・外取凶神逆用', `${label}: 禄劫用煞属月令非用・外取凶神逆用`);
        assert.equal(geju.xiangShen.elements.includes(wealthEl), false, `${label}: 禄劫用煞相神不得含财星(${wealthEl})`);
      }
    }

    // Law 2: Universal multi-resource non-follow guardrail & CongEr-Ge strict zero-resource rule
    if (resourceBranches.length >= 2) {
      assert.notEqual(ws.strengthLevel, '极弱（从格候选）', `${label}: 地支见 ${resourceBranches.length} 印支不可判极弱从格`);
      assert.equal(
        geju.specialPatterns.some((sp) => sp.category === '从格'),
        false,
        `${label}: 地支多印不可立从格`
      );
    }
    if (geju.specialPatterns.some((sp) => sp.name === '从儿格')) {
      assert.equal(resourceBranches.length, 0, `${label}: 从儿格不得有印星本气地支`);
    }

    // Law 4 (v3.5.0): Deterministic gender & dayun_direction MUST mathematically match actual da_yun progression
    const yStemIdx = STEMS_10.indexOf(p.year.stem);
    const mStemIdx = STEMS_10.indexOf(p.month.stem);
    const mBrIdx = BRANCHES_12.indexOf(p.month.branch);
    const expectedForward = (chartData.gender === 'male' && yStemIdx % 2 === 0) || (chartData.gender === 'female' && yStemIdx % 2 === 1);
    assert.equal(chartData.dayun_direction_forward, expectedForward, `${label}: dayun_direction_forward must match Yin-Yang gender parity`);
    assert.equal(chartData.dayun_direction, expectedForward ? '順行' : '逆行', `${label}: dayun_direction label mismatch`);
    assert.equal(chartData.gender_label, chartData.gender === 'male' ? '乾造（男命）' : '坤造（女命）', `${label}: gender_label mismatch`);
    assert.ok(typeof chartData.dayun_direction_basis === 'string' && chartData.dayun_direction_basis.includes(chartData.dayun_direction), `${label}: dayun_direction_basis missing direction`);
    const firstDy = chartData.da_yun?.[0];
    if (firstDy) {
      const expDyStem = STEMS_10[(mStemIdx + (expectedForward ? 1 : 9)) % 10];
      const expDyBr = BRANCHES_12[(mBrIdx + (expectedForward ? 1 : 11)) % 12];
      assert.equal(firstDy.pillar, expDyStem + expDyBr, `${label}: first DaYun pillar must mathematically match ${chartData.dayun_direction}`);
    }

    // Law 5 (v3.5.1): Two-layer climate contrast note when innate early-spring/winter month meets warm+dry full chart
    const th = ms.tiaohou;
    if (
      (p.month.branch === '寅' || ['亥', '子', '丑'].includes(p.month.branch)) &&
      (th.climateDiagnosis.temperature === '偏暖' || th.climateDiagnosis.temperature === '炎热') &&
      (th.climateDiagnosis.humidity === '偏燥' || th.climateDiagnosis.humidity === '极燥')
    ) {
      assert.ok(
        th.climateDiagnosis.summary.includes('兩層氣候對照'),
        `${label}: 寅/冬月卻全盤偏暖偏燥時須附兩層氣候對照說明`
      );
    }

    // Law 6 (v3.5.1): Taiwan WuXingPai concurrent Output-counters-Officer/Kill annotation when stem DM under attack
    const stemFlow = ms.xinpai_wuxing.wuxingPai.natalStemFlow;
    const dmOutputEl = GENERATES[dayEl];
    if (stemFlow.dayMasterUnderAttack && stemFlow.survivingElements.includes(dmOutputEl)) {
      assert.ok(
        stemFlow.prescriptionNote.includes('攻守并见'),
        `${label}: 天干日主受克且同時有食傷(${dmOutputEl})反制官殺時須並陳攻守說明`
      );
    }
  }

  const ZHI_ZI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const ZHI_YIN = ['寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子', '丑'];
  const makeValidDirectPillars = (yearGz, monthBr, dayGz, hourBr) => {
    const yStemIdx = STEMS_10.indexOf(yearGz[0]);
    const mOffset = ZHI_YIN.indexOf(monthBr);
    const mStem = STEMS_10[((yStemIdx % 5) * 2 + 2 + mOffset) % 10];
    const dStemIdx = STEMS_10.indexOf(dayGz[0]);
    const hOffset = ZHI_ZI.indexOf(hourBr);
    const hStem = STEMS_10[((dStemIdx % 5) * 2 + hOffset) % 10];
    return { year: yearGz, month: mStem + monthBr, day: dayGz, hour: hStem + hourBr };
  };

  // Sweep 1: Exhaustive 10 Day Masters x 12 Month Branches (120 calendrically valid charts)
  let checkedCount = 0;
  for (let si = 0; si < STEMS_10.length; si++) {
    const dayStem = STEMS_10[si];
    for (let bi = 0; bi < BRANCHES_12.length; bi++) {
      const monthBr = BRANCHES_12[bi];
      const dayGz = pickGzByStem(dayStem, si + bi);
      const yearGz = pickGzByBranch(BRANCHES_12[(bi + 3) % 12], si);
      const hourBr = BRANCHES_12[(bi + 7) % 12];
      const direct = makeValidDirectPillars(yearGz, monthBr, dayGz, hourBr);
      const r = computePaipan({
        input_mode: 'pillars',
        gender: (si + bi) % 2 === 0 ? 'male' : 'female',
        direct_pillars: direct,
      });
      assert.equal(r.ok, true, `Failed paipan for ${JSON.stringify(direct)}: ${r.message || ''}`);
      verifyUniversalLaws(r.data, `sweep-${direct.year}-${direct.month}-${direct.day}-${direct.hour}`);
      checkedCount++;
    }
  }

  // Sweep 2: Systematic multi-resource + drain-month stress matrix across ALL 5 Day-Master elements (40 charts)
  const drainMonthByEl = { 木: '午', 火: '未', 土: '申', 金: '亥', 水: '寅' };
  const resourceBranchesByEl = {
    木: ['子', '亥'],
    火: ['寅', '卯'],
    土: ['巳', '午'],
    金: ['丑', '未', '辰'],
    水: ['申', '酉'],
  };
  for (const dayStem of STEMS_10) {
    const dayEl = STEM_ELEMENT[dayStem];
    const drainBr = drainMonthByEl[dayEl];
    const resBrs = resourceBranchesByEl[dayEl];
    for (let k = 0; k < 4; k++) {
      const yGz = pickGzByBranch(resBrs[k % resBrs.length], k);
      const dGz = pickGzByStem(dayStem, k + 2);
      const hBr = resBrs[(k + 1) % resBrs.length];
      const direct = makeValidDirectPillars(yGz, drainBr, dGz, hBr);
      const r = computePaipan({
        input_mode: 'pillars',
        gender: k % 2 === 0 ? 'male' : 'female',
        direct_pillars: direct,
      });
      assert.equal(r.ok, true, `Failed multi-res paipan for ${JSON.stringify(direct)}: ${r.message || ''}`);
      verifyUniversalLaws(r.data, `multi-res-${dayStem}-${k}`);
      checkedCount++;
    }
  }

  // Sweep 3 (v3.5.0): Exhaustive 10 Year Stems x 2 Genders (20 combinations) DaYun direction parity + JianLu/YangRen stress matrix
  const luBranchByStem = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };
  for (let yi = 0; yi < STEMS_10.length; yi++) {
    const yearStem = STEMS_10[yi];
    const yearGz = pickGzByStem(yearStem, yi);
    const dayStem = STEMS_10[(yi + 5) % 10]; // ensure diverse JianLu + external official/wealth/output mixes
    const dayGz = pickGzByStem(dayStem, yi + 1);
    const direct = makeValidDirectPillars(yearGz, luBranchByStem[dayStem], dayGz, BRANCHES_12[(yi * 3 + 4) % 12]);
    for (const gender of ['male', 'female']) {
      const r = computePaipan({
        input_mode: 'pillars',
        gender,
        direct_pillars: direct,
      });
      assert.equal(r.ok, true, `Failed parity/jianlu sweep for ${yearStem}-${gender}: ${r.message || ''}`);
      verifyUniversalLaws(r.data, `parity-jianlu-${yearStem}-${gender}-${direct.day}-${direct.month}`);
      checkedCount++;
    }
  }
  assert.ok(checkedCount >= 180, `Expected >=180 charts swept, got ${checkedCount}`);

  // Law 3: JinShen (乙丑/己巳/癸酉) MUST strictly bind to Day & Hour pillars, NEVER Year pillar
  for (const jsGz of ['乙丑', '己巳', '癸酉']) {
    const directYearOnly = makeValidDirectPillars(jsGz, '亥', '甲寅', '寅');
    const rYearOnly = computePaipan({
      input_mode: 'pillars',
      gender: 'male',
      direct_pillars: directYearOnly,
    });
    assert.equal(rYearOnly.ok, true, `Failed JinShen year-only ${JSON.stringify(directYearOnly)}: ${rYearOnly.message || ''}`);
    assert.equal((rYearOnly.data.shen_sha?.year || []).includes('金神'), false, `年柱 ${jsGz} 不可誤標金神`);

    // 日柱金神必須命中
    const directDayHit = makeValidDirectPillars('甲寅', '寅', jsGz, '寅');
    const rDayHit = computePaipan({
      input_mode: 'pillars',
      gender: 'male',
      direct_pillars: directDayHit,
    });
    assert.equal(rDayHit.ok, true, `Failed JinShen day-hit ${JSON.stringify(directDayHit)}: ${rDayHit.message || ''}`);
    assert.ok((rDayHit.data.shen_sha?.day || []).includes('金神'), `日柱 ${jsGz} 必須正確標記金神`);

    // 甲日五鼠遁：丑時=乙丑、巳時=己巳、酉時=癸酉，三組皆合法時柱金神
    const directHourHit = makeValidDirectPillars('甲寅', '寅', '甲子', jsGz[1]);
    assert.equal(directHourHit.hour, jsGz);
    const rHourHit = computePaipan({
      input_mode: 'pillars',
      gender: 'male',
      direct_pillars: directHourHit,
    });
    assert.equal(rHourHit.ok, true, `Failed JinShen hour-hit ${JSON.stringify(directHourHit)}: ${rHourHit.message || ''}`);
    assert.ok((rHourHit.data.shen_sha?.hour || []).includes('金神'), `時柱 ${jsGz} 必須正確標記金神`);
  }
});

console.log(`\nCitation-integrity & anti-hallucination red-team gate: ${passed}/${passed} passed (120-chart sweep + 6 red-team traps + 180-chart universal laws + v2.6.0-3.5.1)`);
