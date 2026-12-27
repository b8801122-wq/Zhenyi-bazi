import { buildWangShuaiCitations } from './classics-citations';
import { buildWangShuaiVerifiedClaims } from './evidence-builder';
import { computeFiveElementProportions } from './FiveElementProportionCalculator';
import {
  BRANCH_ELEMENT,
  CONTROLLED_BY,
  CONTROLS,
  GENERATED_BY,
  GENERATES,
  PILLAR_KEYS,
  STEM_ELEMENT,
  WUXING_LIST,
  branchesClash,
  branchesSixCombine,
  branchesSixHarm,
  detectHiddenArches,
  getActivePillarKeys,
  getSeasonalState,
  getTenGodGroupForElement,
  unique,
} from './shared';
import type {
  PillarKey,
  RootDetail,
  SchoolPillarInfo,
  TimingContext,
  WangShuaiResult,
  WuXingElement,
} from './types';

const STORAGE_BRANCHES = new Set(['辰', '戌', '丑', '未']);
const STRONG_LIFE_STAGES = new Set(['长生', '临官', '帝旺']);

export class WangShuaiAnalyzer {
  analyze(
    chart: any,
    pillars: Record<PillarKey, SchoolPillarInfo>,
    timing: TimingContext
  ): WangShuaiResult {
    const activeKeys = getActivePillarKeys(pillars);
    const dayStem = pillars.day.stem;
    const dayElement = pillars.day.stemElement;
    const monthBranch = pillars.month.branch;
    const seasonalState = getSeasonalState(monthBranch, dayElement);

    const resourceElement = GENERATED_BY[dayElement]; // 印枭
    const outputElement = GENERATES[dayElement]; // 食伤
    const wealthElement = CONTROLS[dayElement]; // 财星
    const officerElement = CONTROLLED_BY[dayElement]; // 官杀

    // 1. 得令判定（月令旺相休囚死）
    const deLingObtained = seasonalState === '旺' || seasonalState === '相';
    const deLingWeight =
      seasonalState === '旺' ? 40 :
      seasonalState === '相' ? 30 :
      seasonalState === '休' ? 14 :
      seasonalState === '囚' ? 8 : 4;
    const deLingDetail = `${dayStem}(${dayElement})生于${monthBranch}月处「${seasonalState}」地，月支本气为${pillars.month.hiddenStems[0]?.stem ?? ''}(${pillars.month.branchMainTenGod})，${deLingObtained ? '属于得令，具备身旺根基' : '属于失令，需察地支通根与天干印比补救'}`;

    // 2. 得地判定（逐柱通根与受冲减力裁定）
    const roots: RootDetail[] = [];
    for (const key of activeKeys) {
      const p = pillars[key];
      const clashedBy = activeKeys
        .filter((other) => other !== key && branchesClash(p.branch, pillars[other].branch))
        .map((other) => `${pillars[other].label}支${pillars[other].branch}`);

      for (const h of p.hiddenStems) {
        if (h.element !== dayElement) continue;
        let strengthType: RootDetail['strengthType'];
        let baseWeight: number;
        if (h.label === '本气' && !STORAGE_BRANCHES.has(p.branch)) {
          strengthType = '本气禄旺根';
          baseWeight = key === 'month' ? 18 : key === 'day' ? 15 : 12;
        } else if (STORAGE_BRANCHES.has(p.branch) && (h.label === '本气' || h.label === '中气' || h.label === '余气')) {
          strengthType = h.label === '本气' ? '本气禄旺根' : '墓库根';
          baseWeight = h.label === '本气' ? 12 : h.label === '中气' ? 7 : 4;
        } else if (STRONG_LIFE_STAGES.has(p.lifeStage)) {
          strengthType = '长生正根';
          baseWeight = 10;
        } else if (h.label === '中气') {
          strengthType = '中气根';
          baseWeight = 7;
        } else {
          strengthType = '余气根';
          baseWeight = 4;
        }

        let multiplier = 1.0;
        let clashStatus = '未受冲（根气稳固）';
        if (clashedBy.length > 0) {
          const isStorageEarthClash = STORAGE_BRANCHES.has(p.branch) && dayElement === '土';
          const isRemoteOnly =
            (key === 'year' && clashedBy.every((c) => c.startsWith('时柱'))) ||
            (key === 'hour' && clashedBy.every((c) => c.startsWith('年柱')));
          if (isStorageEarthClash) {
            multiplier = 0.85;
            clashStatus = '土库同类相冲（土动根犹存）';
          } else if (isRemoteOnly) {
            multiplier = 0.75;
            clashStatus = '年时遥冲（减力有限）';
          } else if (deLingObtained) {
            multiplier = 0.65;
            clashStatus = '得令逢冲（余气犹存但根基动摇）';
          } else {
            multiplier = 0.35;
            clashStatus = '失令逢冲（根气大损）';
          }
        }

        roots.push({
          pillar: key,
          pillarLabel: p.label,
          branch: p.branch,
          stem: h.stem,
          hiddenRole: h.label,
          strengthType,
          weight: baseWeight,
          clashStatus,
          clashedBy,
          effectiveWeight: +(baseWeight * multiplier).toFixed(2),
        });
      }
    }

    const effectiveRootScore = +roots.reduce((sum, r) => sum + r.effectiveWeight, 0).toFixed(2);
    const deDiObtained = effectiveRootScore >= 10;
    const deDiDetail = roots.length
      ? `地支共有 ${roots.length} 处同类通根（有效根分 ${effectiveRootScore}）：${roots.map((r) => `${r.pillarLabel}${r.branch}[${r.stem}·${r.strengthType}·${r.clashStatus}]`).join('；')}`
      : '原局地支均无日主同类通根，属于虚浮失地之象';

    // 3. 得势判定（天干印比 vs 财官食伤）
    const supportStems: string[] = [];
    const drainStems: string[] = [];
    let deShiWeight = 0;

    for (const key of activeKeys) {
      if (key === 'day') continue;
      const p = pillars[key];
      const posWeight = key === 'month' || key === 'hour' ? 10 : 7;
      if (p.stemElement === dayElement || p.stemElement === resourceElement) {
        supportStems.push(`${p.label}干${p.stem}(${p.tenGod})`);
        deShiWeight += posWeight;
      } else {
        drainStems.push(`${p.label}干${p.stem}(${p.tenGod})`);
      }
    }
    const deShiObtained = supportStems.length >= 2 || (supportStems.length === 1 && deShiWeight >= 10);
    const deShiDetail = `天干生扶党羽：${supportStems.length ? supportStems.join('、') : '无'}；克泄耗党羽：${drainStems.length ? drainStems.join('、') : '无'}`;

    // 4. 子平正宗月令旺相休囚死加权量化打分（不混入纳音，月令提纲占 42% 核心权重）
    const seasonalMultiplier = (el: WuXingElement): number => {
      const state = getSeasonalState(monthBranch, el);
      switch (state) {
        case '旺': return 1.25;
        case '相': return 1.12;
        case '休': return 0.88;
        case '囚': return 0.76;
        case '死': return 0.65;
      }
    };
    const stemBaseWeights: Record<PillarKey, number> = { year: 6, month: 9, day: 0, hour: 9 };
    const branchBaseWeights: Record<PillarKey, number> = { year: 9, month: 42, day: 14, hour: 11 };
    const wuxingAcc: Record<WuXingElement, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };

    for (const key of activeKeys) {
      const p = pillars[key];
      const sw = stemBaseWeights[key];
      if (sw > 0 && p.stemElement) {
        wuxingAcc[p.stemElement] += sw * seasonalMultiplier(p.stemElement);
      }
      const bw = branchBaseWeights[key];
      const hiddens = p.hiddenStems;
      const ratios =
        hiddens.length === 1
          ? [1.0]
          : hiddens.length === 2
            ? [0.7, 0.3]
            : STORAGE_BRANCHES.has(p.branch)
              ? [0.6, 0.25, 0.15]
              : [0.65, 0.25, 0.1];
      const isNonMonthClashed =
        key !== 'month' &&
        activeKeys.some((other) => other !== key && branchesClash(p.branch, pillars[other].branch));
      const clashFactor = isNonMonthClashed ? 0.8 : 1.0;
      hiddens.forEach((h, idx) => {
        const ratio = ratios[idx] ?? 0.1;
        if (h.element) {
          wuxingAcc[h.element] += bw * ratio * seasonalMultiplier(h.element) * clashFactor;
        }
      });
    }

    const wuxingScores: Record<WuXingElement, number> = {
      木: +wuxingAcc['木'].toFixed(2),
      火: +wuxingAcc['火'].toFixed(2),
      土: +wuxingAcc['土'].toFixed(2),
      金: +wuxingAcc['金'].toFixed(2),
      水: +wuxingAcc['水'].toFixed(2),
    };
    const sameElementScore = wuxingScores[dayElement];
    const resourceElementScore = wuxingScores[resourceElement];
    const outputElementScore = wuxingScores[outputElement];
    const wealthElementScore = wuxingScores[wealthElement];
    const officerElementScore = wuxingScores[officerElement];

    const selfScore = +(sameElementScore + resourceElementScore).toFixed(2);
    const totalScore = +WUXING_LIST.reduce((acc, el) => acc + wuxingScores[el], 0).toFixed(2);
    const otherScore = +(totalScore - selfScore).toFixed(2);
    const selfRatio = totalScore > 0 ? +(selfScore / totalScore).toFixed(4) : 0.5;

    // 5. 七级强弱定性（结合三得、月令加权量化比例与严格专旺／从格门槛）
    // 通用不从护栏（《滴天髓》《子平基础概要》）：地支印星本气支 ≥ 2 柱（多印贴身成党），或日支坐印比且尚存同类通根时，不得轻率判为极弱弃命从格
    const strongRootPresent = roots.some((r) => r.effectiveWeight >= 8);
    const hasMainLuRoot = roots.some((r) => r.strengthType === '本气禄旺根');
    const resourceMainBranchCount = activeKeys.filter((k) => pillars[k].branchElement === resourceElement).length;
    const dayBranchSupportsDM =
      pillars.day.branchElement === dayElement || pillars.day.branchElement === resourceElement;
    const hasMultiResourceGuard = resourceMainBranchCount >= 2;
    const hasSeatedSupportWithRootGuard = dayBranchSupportsDM && roots.length >= 1;

    let strengthLevel: WangShuaiResult['strengthLevel'];
    if (
      selfRatio >= 0.82 &&
      deLingObtained &&
      strongRootPresent &&
      officerElementScore < totalScore * 0.05
    ) {
      strengthLevel = '极旺（专旺候选）';
    } else if (selfRatio >= 0.62 || (selfRatio >= 0.55 && deLingObtained && deDiObtained)) {
      strengthLevel = '身强';
    } else if (selfRatio >= 0.52 || (selfRatio >= 0.48 && deLingObtained && deDiObtained)) {
      strengthLevel = '偏强';
    } else if (selfRatio >= 0.44) {
      strengthLevel = '中和';
    } else if (selfRatio >= 0.34) {
      strengthLevel = '偏弱';
    } else if (
      selfRatio <= 0.16 &&
      !deLingObtained &&
      effectiveRootScore < 4 &&
      !hasMainLuRoot &&
      supportStems.length === 0 &&
      !hasMultiResourceGuard &&
      !hasSeatedSupportWithRootGuard
    ) {
      strengthLevel = '极弱（从格候选）';
    } else {
      strengthLevel = '身弱';
    }

    // 6. 五行流通与两行交战通关分析
    const avgScore = totalScore / 5;
    const dominantElements = WUXING_LIST.filter((el) => wuxingScores[el] >= avgScore * 1.45);
    const missingElements = WUXING_LIST.filter((el) => wuxingScores[el] < 0.05);

    const conflicts: WangShuaiResult['flowAndMediation']['conflicts'] = [];
    for (const a of dominantElements) {
      const b = CONTROLS[a];
      if (dominantElements.includes(b)) {
        const mediator = GENERATES[a]; // a生mediator，mediator生b
        const present = wuxingScores[mediator] >= avgScore * 0.45;
        conflicts.push({
          pair: `${a}克${b}交战`,
          mediator,
          presentInChart: present,
          note: present
            ? `原局有「${mediator}」通关（${a}生${mediator}、${mediator}生${b}），可化战为生`
            : `原局缺「${mediator}」通关，${a}、${b}直接相战，岁运见${mediator}为关键通关药神`,
        });
      }
    }

    // 找出连续顺生链（长度为 3+ 且各元素都有分）
    const chains: string[] = [];
    for (const start of WUXING_LIST) {
      if (wuxingScores[start] < avgScore * 0.35) continue;
      const chain: WuXingElement[] = [start];
      let cur = start;
      for (let i = 0; i < 4; i++) {
        const next = GENERATES[cur];
        if (wuxingScores[next] >= avgScore * 0.35 && !chain.includes(next)) {
          chain.push(next);
          cur = next;
        } else {
          break;
        }
      }
      if (chain.length >= 3) {
        const s = chain.join('→');
        if (!chains.some((existing) => existing.includes(s))) chains.push(s);
      }
    }

    const flowStatus: WangShuaiResult['flowAndMediation']['status'] =
      conflicts.some((c) => !c.presentInChart) ? '两行交战需通关' :
      missingElements.length >= 2 ? '五行偏枯' :
      chains.some((c) => c.split('→').length >= 4) ? '顺生流通' : '基本平衡';

    // 7. 喜用忌仇闲五神与取用策略
    let strategy: WangShuaiResult['strategy'];
    let yongShen: WuXingElement[];
    let xiShen: WuXingElement[];
    let jiShen: WuXingElement[];
    let chouShen: WuXingElement[];

    if (strengthLevel === '极旺（专旺候选）') {
      strategy = '顺势·从旺';
      yongShen = [dayElement, outputElement];
      xiShen = [resourceElement];
      jiShen = [officerElement];
      chouShen = [wealthElement];
    } else if (strengthLevel === '极弱（从格候选）') {
      strategy = '顺势·从弱';
      const sortedOther: WuXingElement[] = [outputElement, wealthElement, officerElement].sort(
        (a, b) => wuxingScores[b] - wuxingScores[a]
      );
      yongShen = [sortedOther[0]];
      xiShen = sortedOther.slice(1);
      jiShen = [dayElement, resourceElement];
      chouShen = [];
    } else if (strengthLevel === '身强' || strengthLevel === '偏强') {
      strategy = '扶抑·抑旺';
      // 印重优先财克印、比劫重优先官杀制比劫或食伤泄秀
      if (resourceElementScore > sameElementScore * 1.1) {
        yongShen = [wealthElement, outputElement];
        xiShen = [officerElement];
      } else {
        yongShen = [officerElement, outputElement];
        xiShen = [wealthElement];
      }
      jiShen = [dayElement, resourceElement];
      chouShen = [];
    } else if (strengthLevel === '身弱' || strengthLevel === '偏弱') {
      strategy = '扶抑·扶弱';
      // 官杀重优先印化杀、财重优先比劫任财、食伤重优先印制食伤
      if (officerElementScore >= wealthElementScore && officerElementScore >= outputElementScore) {
        yongShen = [resourceElement];
        xiShen = [dayElement];
      } else if (wealthElementScore > officerElementScore && wealthElementScore >= outputElementScore) {
        yongShen = [dayElement];
        xiShen = [resourceElement];
      } else {
        yongShen = [resourceElement, dayElement];
        xiShen = [];
      }
      jiShen = [officerElement, wealthElement];
      chouShen = [outputElement];
    } else {
      const hasUnmediated = conflicts.some((c) => !c.presentInChart);
      const mediators = unique(conflicts.filter((c) => !c.presentInChart).map((c) => c.mediator));
      if (hasUnmediated && mediators.length) {
        strategy = '通关调和';
        yongShen = mediators;
        xiShen = [dayElement];
        const heavyOpposer = [officerElement, wealthElement, outputElement]
          .filter((el) => !yongShen.includes(el) && !xiShen.includes(el))
          .sort((a, b) => wuxingScores[b] - wuxingScores[a])[0];
        jiShen = heavyOpposer ? [heavyOpposer] : [];
        chouShen = [];
      } else if (officerElementScore >= totalScore * 0.24) {
        // 中和但官杀偏重（如三杀围克、杀印相生）：切忌再取财星生杀坏印，以印化杀、食伤制杀、比劫任杀为用喜
        strategy = '平衡随运';
        yongShen = [resourceElement, outputElement];
        xiShen = [dayElement];
        jiShen = [wealthElement];
        chouShen = [officerElement];
      } else if (selfRatio >= 0.5) {
        strategy = '平衡随运';
        yongShen = [outputElement, wealthElement];
        xiShen = [officerElement];
        jiShen = [dayElement, resourceElement];
        chouShen = [];
      } else {
        strategy = '平衡随运';
        yongShen = [resourceElement, dayElement];
        xiShen = [];
        jiShen = [officerElement, wealthElement];
        chouShen = [outputElement];
      }
    }

    // 若存在未通关交战，在正格下把通关神纳入喜用提示
    const unmediated = unique(conflicts.filter((c) => !c.presentInChart).map((c) => c.mediator));
    if (unmediated.length && strategy !== '顺势·从旺' && strategy !== '顺势·从弱') {
      for (const m of unmediated) {
        if (!yongShen.includes(m) && !xiShen.includes(m)) {
          xiShen = [...xiShen, m];
          jiShen = jiShen.filter((e) => e !== m);
          chouShen = chouShen.filter((e) => e !== m);
        }
      }
    }

    const assigned = new Set([...yongShen, ...xiShen, ...jiShen, ...chouShen]);
    const xianShen = WUXING_LIST.filter((el) => !assigned.has(el));
    const favAll = unique([...yongShen, ...xiShen]);
    const unfavAll = unique([...jiShen, ...chouShen]);

    const tenGodPreference = {
      favorable: unique(favAll.map((el) => getTenGodGroupForElement(dayElement, el))),
      unfavorable: unique(unfavAll.map((el) => getTenGodGroupForElement(dayElement, el))),
    };

    // 8. 岁运旺衰评价
    const evalLuck = (label: string, stem: string | null, branch: string | null): string => {
      if (!stem || !branch) return `${label}未定位`;
      const sEl = STEM_ELEMENT[stem];
      const bEl = BRANCH_ELEMENT[branch];
      const sFav = favAll.includes(sEl);
      const bFav = favAll.includes(bEl);
      const sUnfav = unfavAll.includes(sEl);
      const bUnfav = unfavAll.includes(bEl);
      if (sFav && bFav) return `${label}${stem}${branch}干支皆为喜用（${sEl}/${bEl}），助力显著、顺遂得力`;
      if (bFav && sUnfav) return `${label}${stem}${branch}截脚盖头之象：地支${branch}(${bEl})为喜用，天干${stem}(${sEl})偏忌，里顺外劳`;
      if (sFav && bUnfav) return `${label}${stem}${branch}天干${stem}(${sEl})为喜用但地支${branch}(${bEl})为忌，虚名易得而根基承压`;
      if (sUnfav && bUnfav) return `${label}${stem}${branch}干支皆落忌仇（${sEl}/${bEl}），失衡承压，宜稳健保守`;
      return `${label}${stem}${branch}喜忌参半（干${sEl}、支${bEl}），平中求进`;
    };

    const timingAssessment = timing.available
      ? {
          available: true,
          dayunEffect: evalLuck('当前大运', timing.dayunStem, timing.dayunBranch),
          liunianEffect: evalLuck(`${timing.targetYear ?? ''}流年`, timing.liunianStem, timing.liunianBranch),
          summary: `${evalLuck('大运', timing.dayunStem, timing.dayunBranch)}；${evalLuck('流年', timing.liunianStem, timing.liunianBranch)}。`,
        }
      : {
          available: false,
          dayunEffect: '未提供岁运定位',
          liunianEffect: '未提供岁运定位',
          summary: '当前未定位具体岁运，仅评估原局旺衰平衡。',
        };

    // 8b. 暗拱暗会检核（李铭城《子平命学计量奥秘》）与清浊评定（陈素庵《滴天髓辑要·清浊论》）
    const orderedBranches = activeKeys.map((k) => ({ label: pillars[k].label, branch: pillars[k].branch }));
    const rawArches = detectHiddenArches(orderedBranches);
    const hiddenArches: NonNullable<WangShuaiResult['hiddenArches']> = rawArches.map((arch) => {
      const roleGroup = getTenGodGroupForElement(dayElement, arch.archedElement);
      const isFav = favAll.includes(arch.archedElement);
      const isUnfav = unfavAll.includes(arch.archedElement);
      const effect = isFav ? '暗助喜用（表面似弱实具暗援）' : isUnfav ? '暗增忌神气势，须防暗耗' : '暗藏中性气机';
      return {
        pair: arch.pair,
        archedBranch: arch.archedBranch,
        archedElement: arch.archedElement,
        kind: arch.kind,
        roleForDayMaster: roleGroup,
        note: `${arch.pair}呈「${arch.kind}」候选（暗指「${arch.archedBranch}（${arch.archedElement}·${roleGroup}）」，惟两字仅具拱夹气势、不成完整三合／三会局，须待原局或岁运填实方显），${effect}`,
      };
    });

    const allBranches = activeKeys.map((k) => pillars[k].branch);
    const branchSet = new Set(allBranches);
    const hasThreePunishment =
      (branchSet.has('寅') && branchSet.has('巳') && branchSet.has('申')) ||
      (branchSet.has('丑') && branchSet.has('戌') && branchSet.has('未'));
    const hasZiMaoPunishment = branchSet.has('子') && branchSet.has('卯');
    const hasSiShenXingHe = branchSet.has('巳') && branchSet.has('申') && !hasThreePunishment;
    const monthInDayVoid = Boolean(pillars.day.kongWang && pillars.day.kongWang.includes(monthBranch));
    const hasWeakUnprotectedDM =
      (strengthLevel === '偏弱' || strengthLevel === '身弱') && supportStems.length === 0 && roots.length <= 1;

    let hasBranchClash = false;
    let hasSixHarm = false;
    const clashedBranches = new Set<string>();
    for (let i = 0; i < activeKeys.length; i++) {
      for (let j = i + 1; j < activeKeys.length; j++) {
        const a = pillars[activeKeys[i]].branch;
        const b = pillars[activeKeys[j]].branch;
        if (branchesClash(a, b)) {
          hasBranchClash = true;
          clashedBranches.add(a);
          clashedBranches.add(b);
        }
        if (branchesSixHarm(a, b)) {
          hasSixHarm = true;
        }
      }
    }
    const hasBranchClashOrPunishment = hasThreePunishment || hasBranchClash;
    const hasBranchFriction = hasBranchClashOrPunishment || hasZiMaoPunishment || hasSixHarm || hasSiShenXingHe;
    let hasSixComboMitigation = false;
    if (hasBranchFriction) {
      const involved = new Set<string>([
        ...clashedBranches,
        ...(branchSet.has('寅') && branchSet.has('巳') && branchSet.has('申') ? ['寅', '巳', '申'] : []),
        ...(branchSet.has('丑') && branchSet.has('戌') && branchSet.has('未') ? ['丑', '戌', '未'] : []),
      ]);
      for (let i = 0; i < activeKeys.length; i++) {
        for (let j = i + 1; j < activeKeys.length; j++) {
          const a = pillars[activeKeys[i]].branch;
          const b = pillars[activeKeys[j]].branch;
          if (branchesSixCombine(a, b) && (involved.size === 0 || involved.has(a) || involved.has(b))) {
            hasSixComboMitigation = true;
          }
        }
      }
    }

    const unmediatedCount = conflicts.filter((c) => !c.presentInChart).length;
    const mediatedCount = conflicts.filter((c) => c.presentInChart).length;
    let clarity: NonNullable<WangShuaiResult['clarityAndTruth']>['clarity'];
    let clarityNote: string;
    if (
      flowStatus === '顺生流通' &&
      unmediatedCount === 0 &&
      missingElements.length === 0 &&
      !hasBranchFriction &&
      !monthInDayVoid &&
      !hasWeakUnprotectedDM
    ) {
      clarity = '一清到底';
      clarityNote = '原局五行顺生流通且地支安稳无刑冲破害与月令空亡牵制，合《滴天髓·清浊论》「一清到底有精神」之气象。';
    } else if (monthInDayVoid && hasWeakUnprotectedDM && (hasSiShenXingHe || hasBranchFriction)) {
      clarity = '半浊半清';
      clarityNote = `原局虽见五行顺生链，惟月令${monthBranch}落日柱旬空（${pillars.day.kongWang}空）${hasSiShenXingHe ? '兼见「巳申刑合」' : ''}且日主偏弱乏干头比劫印星帮扶，绝非纯粹无瑕之一清到底，属清浊并见（半浊半清）之象，须借岁运填实扶清方稳。`;
    } else if (
      (mediatedCount > 0 && unmediatedCount === 0) ||
      ((hasBranchFriction || monthInDayVoid || hasWeakUnprotectedDM) &&
        unmediatedCount === 0 &&
        (flowStatus === '顺生流通' || hasSixComboMitigation))
    ) {
      clarity = '澄浊求清';
      clarityNote = hasBranchClashOrPunishment
        ? '原局地支虽见刑冲交战（非纯粹无瑕之一清到底），幸得五行顺生流通或六合牵制化解，属《滴天髓·清浊论》「澄浊求清清得去，时来寒谷也生春」之象。'
        : hasSiShenXingHe || hasZiMaoPunishment || hasSixHarm
          ? `原局地支见${hasSiShenXingHe ? '「巳申刑合」' : hasZiMaoPunishment ? '「子卯相刑」' : '六害'}牵扯（非绝对无瑕之一清到底），幸得五行顺生流通化解，属《滴天髓·清浊论》「澄浊求清」之象。`
          : monthInDayVoid
            ? `原局月令${monthBranch}落日柱旬空（${pillars.day.kongWang}空），气机略有虚浮（非绝对无瑕之一清到底），幸得五行流通，属「澄浊求清」之象。`
            : '原局虽见两行相战或身弱泄耗，幸有通关流通机制化克为生，属《滴天髓》「澄浊求清清得去，时来寒谷也生春」之象。';
    } else if (unmediatedCount >= 2 || (unmediatedCount >= 1 && missingElements.length >= 2)) {
      clarity = '满盘浊气';
      clarityNote = '原局多处交战且缺通关之神，气机阻滞偏枯，亟须岁运补足通关药神以扫浊取清。';
    } else {
      clarity = '半浊半清';
      clarityNote = hasBranchFriction
        ? '原局地支见刑冲、刑合或六害交战且流通化解偏弱，属清浊并见之局，须借岁运合解去病方能稳步发挥。'
        : '原局清浊并见，须借岁运去病扶清方能稳定发挥；防半浊半清无去取而致起伏。';
    }
    const clarityAndTruth: NonNullable<WangShuaiResult['clarityAndTruth']> = {
      clarity,
      note: clarityNote,
    };

    const strengthSummary = `日主${dayStem}(${dayElement})，${deLingObtained ? '得令' : '失令'}（${seasonalState}）、${deDiObtained ? '得地' : '失地'}（有效根分${effectiveRootScore}）、${deShiObtained ? '得势' : '失势'}；自党占比 ${(selfRatio * 100).toFixed(1)}%（生扶 ${selfScore} vs 克泄耗 ${otherScore}），定性为「${strengthLevel}」。`;

    const classicalCitations = buildWangShuaiCitations(
      dayStem,
      strengthLevel,
      strategy,
      flowStatus,
      conflicts.length > 0,
      {
        clarity,
        hasHiddenArch: hiddenArches.length > 0,
        hasHeavyOfficer:
          (strengthLevel === '中和' || strengthLevel === '偏弱' || strengthLevel === '身弱') &&
          totalScore > 0 &&
          officerElementScore / totalScore >= 0.22,
      }
    );

    const wuxingProportions = computeFiveElementProportions(pillars, Boolean(chart?.hour_unknown));

    const baseResult: Omit<WangShuaiResult, 'verifiedClaims'> = {
      school: '旺衰平衡派（强弱派）',
      classics: ['《滴天髓》（原著・刘伯温原注／任铁樵《滴天髓阐微》）', '韦千里《千里命稿》', '李铭城《子平命学计量奥秘》'],
      dayMaster: dayStem,
      dayElement,
      monthBranch,
      seasonalState,
      threeGains: {
        deLing: { obtained: deLingObtained, status: seasonalState, weight: deLingWeight, detail: deLingDetail },
        deDi: { obtained: deDiObtained, rootCount: roots.length, effectiveRootScore, roots, detail: deDiDetail },
        deShi: { obtained: deShiObtained, supportStems, drainStems, weight: deShiWeight, detail: deShiDetail },
      },
      quantitative: {
        wuxingScores,
        wuxingProportions,
        selfScore,
        otherScore,
        totalScore,
        selfRatio,
        sameElementScore,
        resourceElementScore,
        outputElementScore,
        wealthElementScore,
        officerElementScore,
      },
      strengthLevel,
      strengthSummary,
      strategy,
      hiddenArches,
      clarityAndTruth,
      flowAndMediation: {
        status: flowStatus,
        dominantElements,
        missingElements,
        conflicts,
        chains,
      },
      fiveGodsRoles: {
        yongShen,
        xiShen,
        jiShen,
        chouShen,
        xianShen,
        tenGodPreference,
      },
      timingAssessment,
      classicalCitations,
      detailedSummary: `${strengthSummary}取用策略「${strategy}」：用神【${yongShen.join('、') || '随运'}】、喜神【${xiShen.join('、') || '无'}】、忌神【${jiShen.join('、') || '无'}】、仇神【${chouShen.join('、') || '无'}】。五行流转状态：${flowStatus}（清浊：${clarity}）${conflicts.length ? `（${conflicts.map((c) => c.pair).join('、')}）` : ''}${hiddenArches.length ? `；暗拱：${hiddenArches.map((a) => `${a.pair}${a.kind}${a.archedBranch}`).join('、')}` : ''}。`,
    };
    return {
      ...baseResult,
      verifiedClaims: buildWangShuaiVerifiedClaims(pillars, baseResult, classicalCitations),
    };
  }
}
