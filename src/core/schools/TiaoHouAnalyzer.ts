import jinBuHuanRaw from '../../data/jinbuhuan-dayun.json';
import { buildTiaoHouCitations } from './classics-citations';
import { buildTiaoHouVerifiedClaims } from './evidence-builder';
import { lookupQiongTong } from './qiongtong-data';
import {
  BRANCH_ELEMENT,
  CONTROLLED_BY,
  PILLAR_KEYS,
  STEM_ELEMENT,
  getActivePillarKeys,
  stemsCombine,
  unique,
} from './shared';
import type {
  PillarKey,
  SchoolPillarInfo,
  TiaoHouResult,
  TiaoHouStemAudit,
  TimingContext,
  WuXingElement,
} from './types';

const WARM_BRANCHES = new Set(['巳', '午', '未', '戌', '寅']);
const COLD_BRANCHES = new Set(['亥', '子', '丑', '申', '酉', '辰']);
const DRY_BRANCHES = new Set(['巳', '午', '未', '戌']);
const WET_BRANCHES = new Set(['亥', '子', '丑', '辰']);

export class TiaoHouAnalyzer {
  analyze(
    pillars: Record<PillarKey, SchoolPillarInfo>,
    timing: TimingContext
  ): TiaoHouResult {
    const activeKeys = getActivePillarKeys(pillars);
    const dayStem = pillars.day.stem;
    const monthBranch = pillars.month.branch;
    const rule = lookupQiongTong(dayStem, monthBranch);

    // 1. 寒暖燥湿量化评估
    let fireEarthIndex = 0;
    let waterColdIndex = 0;
    let dryScore = 0;
    let wetScore = 0;

    for (const key of activeKeys) {
      const p = pillars[key];
      const stemWeight = key === 'month' ? 1.5 : 1.0;
      const branchWeight = key === 'month' ? 3.0 : key === 'day' ? 1.5 : 1.2;

      if (p.stemElement === '火') {
        fireEarthIndex += stemWeight * 1.4;
        dryScore += stemWeight * 1.2;
      } else if (p.stem === '戊') {
        fireEarthIndex += stemWeight * 0.5;
        dryScore += stemWeight * 0.6;
      } else if (p.stemElement === '水') {
        waterColdIndex += stemWeight * 1.4;
        wetScore += stemWeight * 1.2;
      } else if (p.stemElement === '金') {
        waterColdIndex += stemWeight * 0.6;
      }

      if (WARM_BRANCHES.has(p.branch)) fireEarthIndex += branchWeight * (p.branch === '午' || p.branch === '巳' ? 1.4 : 0.9);
      if (COLD_BRANCHES.has(p.branch)) waterColdIndex += branchWeight * (p.branch === '子' || p.branch === '亥' || p.branch === '丑' ? 1.4 : 0.8);
      if (DRY_BRANCHES.has(p.branch)) dryScore += branchWeight * (p.branch === '午' || p.branch === '未' || p.branch === '戌' ? 1.3 : 0.9);
      if (WET_BRANCHES.has(p.branch)) wetScore += branchWeight * (p.branch === '子' || p.branch === '亥' || p.branch === '丑' ? 1.3 : 1.0);
    }

    const WINTER_MONTHS = new Set(['亥', '子', '丑']);
    const SUMMER_MONTHS = new Set(['巳', '午', '未']);
    const tempDiff = fireEarthIndex - waterColdIndex;
    const temperature: TiaoHouResult['climateDiagnosis']['temperature'] =
      (WINTER_MONTHS.has(monthBranch) && tempDiff <= -3.5) || (!SUMMER_MONTHS.has(monthBranch) && tempDiff <= -7.5)
        ? '严寒'
        : tempDiff <= -1.5
          ? '偏寒'
          : (SUMMER_MONTHS.has(monthBranch) && tempDiff >= 3.5) || (!WINTER_MONTHS.has(monthBranch) && tempDiff >= 7.5)
            ? '炎热'
            : tempDiff >= 1.5
              ? '偏暖'
              : '平和';

    const humDiff = dryScore - wetScore;
    let humidity: TiaoHouResult['climateDiagnosis']['humidity'] =
      ((SUMMER_MONTHS.has(monthBranch) || monthBranch === '戌') && humDiff >= 4.0) ||
      (!WINTER_MONTHS.has(monthBranch) && humDiff >= 7.0)
        ? '极燥'
        : humDiff >= 1.5
          ? '偏燥'
          : ((WINTER_MONTHS.has(monthBranch) || monthBranch === '辰') && humDiff <= -4.0) ||
              (!SUMMER_MONTHS.has(monthBranch) && humDiff <= -7.0)
            ? '寒湿'
            : humDiff <= -1.5
              ? '偏湿'
              : '中和';

    // 結合原局水火寒暖實況，對月令先天急迫度做實測校準（避免「寒濕分 > 暖燥分」仍硬標偏燥/critical 的自相矛盾）
    const URGENCY_ORDER: Array<'critical' | 'high' | 'moderate' | 'low'> = ['critical', 'high', 'moderate', 'low'];
    const stepDownUrgency = (u: 'critical' | 'high' | 'moderate' | 'low'): 'critical' | 'high' | 'moderate' | 'low' => {
      const idx = URGENCY_ORDER.indexOf(u);
      return idx >= 0 && idx < URGENCY_ORDER.length - 1 ? URGENCY_ORDER[idx + 1] : u;
    };

    const monthInnateUrgency = rule.urgency;
    let effectiveUrgency: 'critical' | 'high' | 'moderate' | 'low' = monthInnateUrgency;
    let urgencyNote = `月令${monthBranch}先天調候急迫度為「${monthInnateUrgency}」，與原局實測氣候一致。`;
    let climateLayerContrastNote = '';

    if (SUMMER_MONTHS.has(monthBranch) && waterColdIndex >= fireEarthIndex) {
      // 夏月原局水金降溫已達平衡（如未月見雙子水），不可機械硬套極燥／偏燥與 critical
      if (humidity === '极燥') humidity = '偏燥';
      else if (humidity === '偏燥' && humDiff < 3.5) humidity = '中和';
      effectiveUrgency = stepDownUrgency(monthInnateUrgency);
      urgencyNote = `月令${monthBranch}先天調候急迫度為「${monthInnateUrgency}」，惟原局水寒分（${waterColdIndex.toFixed(2)}）已達或略高於暖燥分（${fireEarthIndex.toFixed(2)}），降溫顯著、實測氣場趨於平和，調候急迫度下調為「${effectiveUrgency}」，重點轉為核對主藥（${rule.primaryStems.join('、')}）是否透干得力。`;
      if (temperature === '偏寒' || temperature === '严寒') {
        climateLayerContrastNote = `【兩層氣候對照】月令${monthBranch}先天屬夏月炎燥，惟本盤原局水金寒氣匯聚反呈「${temperature}・${humidity}」，實務調候須分兩層權衡，切忌再一味猛添寒水。`;
      }
    } else if (WINTER_MONTHS.has(monthBranch) && fireEarthIndex >= waterColdIndex) {
      if (humidity === '寒湿') humidity = '偏湿';
      else if (humidity === '偏湿' && humDiff > -3.5) humidity = '中和';
      effectiveUrgency = stepDownUrgency(monthInnateUrgency);
      urgencyNote = `月令${monthBranch}先天調候急迫度為「${monthInnateUrgency}」，惟原局暖燥分（${fireEarthIndex.toFixed(2)}）已達或高於寒濕分（${waterColdIndex.toFixed(2)}），實測急迫度下調為「${effectiveUrgency}」，重點轉為核對主藥（${rule.primaryStems.join('、')}）透藏狀態。`;
      if ((temperature === '偏暖' || temperature === '炎热') && (humidity === '偏燥' || humidity === '极燥')) {
        climateLayerContrastNote = `【兩層氣候對照】月令${monthBranch}本氣先天嚴寒（故《窮通寶鑑》總論先言用火暖局），惟本盤原局火土偏盛反呈「${temperature}・${humidity}」，實務調候應兼顧潤燥之水，切忌再過度添燥。`;
      }
    } else if (
      (monthBranch === '寅' || WINTER_MONTHS.has(monthBranch)) &&
      (temperature === '偏暖' || temperature === '炎热') &&
      (humidity === '偏燥' || humidity === '极燥')
    ) {
      const waterMedicines = unique([...rule.primaryStems, ...rule.secondaryStems, ...rule.tertiaryStems]).filter(
        (s) => STEM_ELEMENT[s] === '水'
      );
      climateLayerContrastNote = `【兩層氣候對照】月令${monthBranch}本氣先天尚有餘寒（故《窮通寶鑑》總論先言用火暖局），惟本盤原局火土匯聚反呈「${temperature}・${humidity}」（暖燥分 ${fireEarthIndex.toFixed(2)} vs 寒濕分 ${waterColdIndex.toFixed(2)}），實務調候應分兩層理解：潤燥之水（${waterMedicines.join('、') || '壬／癸'}）之救急價值反而高於再添猛火。`;
      urgencyNote = `${urgencyNote}${climateLayerContrastNote}`;
    } else if (temperature === '平和' && (monthInnateUrgency === 'critical' || monthInnateUrgency === 'high')) {
      effectiveUrgency = stepDownUrgency(monthInnateUrgency);
      urgencyNote = `月令${monthBranch}先天調候急迫度為「${monthInnateUrgency}」，惟原局整體寒暖尚屬平和（暖燥分 ${fireEarthIndex.toFixed(2)} vs 寒濕分 ${waterColdIndex.toFixed(2)}），實測急迫度調校為「${effectiveUrgency}」，核心關鍵在於主藥（${rule.primaryStems.join('、')}）是否透出得用。`;
    }

    // 2. 逐项检核调候药神与忌神在原局的状态
    const visibleOtherStems = activeKeys.filter((k) => k !== 'day').map((k) => ({
      pillar: pillars[k].label,
      stem: pillars[k].stem,
      element: pillars[k].stemElement,
    }));

    const auditStem = (
      stem: string,
      priority: TiaoHouStemAudit['priority']
    ): TiaoHouStemAudit => {
      const element = STEM_ELEMENT[stem];
      const visiblePositions: string[] = [];
      const hiddenPositions: string[] = [];
      const interference: string[] = [];

      for (const k of activeKeys) {
        const p = pillars[k];
        if (k !== 'day' && p.stem === stem) {
          visiblePositions.push(`${p.label}干`);
        }
        for (const h of p.hiddenStems) {
          if (h.stem === stem) {
            hiddenPositions.push(`${p.label}支(${p.branch}藏${h.label})`);
          }
        }
      }

      // 检查是否被天干合绊或被克制
      if (visiblePositions.length > 0) {
        for (const other of visibleOtherStems) {
          if (other.stem === stem) continue;
          const combo = stemsCombine(stem, other.stem);
          if (combo) {
            interference.push(`与${other.pillar}干${other.stem}构成${combo.label}，须防合绊减力`);
          }
          if (CONTROLLED_BY[element] === other.element) {
            interference.push(`受${other.pillar}干${other.stem}(${other.element})克制`);
          }
        }
      }

      // 检查是否有同类地支通根
      const hasSameElementRoot = activeKeys.some(
        (k) =>
          BRANCH_ELEMENT[pillars[k].branch] === element ||
          pillars[k].hiddenStems.some((h) => h.element === element)
      );

      let status: TiaoHouStemAudit['status'];
      if (visiblePositions.length > 0) {
        if (interference.length > 0 && !hasSameElementRoot) {
          status = '透干受制';
        } else if (hasSameElementRoot) {
          status = interference.length > 0 ? '透干受制' : '透干有力';
        } else {
          status = '透干虚浮';
        }
      } else if (hiddenPositions.length > 0) {
        status = '藏干得气';
      } else {
        status = '原局缺如';
      }

      return {
        stem,
        element,
        priority,
        status,
        visiblePositions,
        hiddenPositions,
        interference,
      };
    };

    const medicineAudit: TiaoHouStemAudit[] = [
      ...rule.primaryStems.map((s) => auditStem(s, 'primary')),
      ...rule.secondaryStems.map((s) => auditStem(s, 'secondary')),
      ...rule.tertiaryStems.map((s) => auditStem(s, 'tertiary')),
      ...rule.avoidStems.map((s) => auditStem(s, 'avoid')),
    ];

    // 3. 调候成败分级
    const primaryAudits = medicineAudit.filter((a) => a.priority === 'primary');
    const secondaryAudits = medicineAudit.filter((a) => a.priority === 'secondary');
    const primaryStrong = primaryAudits.some((a) => a.status === '透干有力');
    const primaryPresent = primaryAudits.some((a) => a.status === '透干有力' || a.status === '透干虚浮');
    const primaryHidden = primaryAudits.some((a) => a.status === '藏干得气');
    const primaryDamaged = primaryAudits.some((a) => a.status === '透干受制');
    const secondaryGood = secondaryAudits.some((a) => a.status === '透干有力' || a.status === '藏干得气');

    let grade: TiaoHouResult['grade'];
    if (primaryStrong && (secondaryGood || secondaryAudits.length === 0)) {
      grade = '上格·调候得力';
    } else if (primaryStrong || primaryPresent) {
      grade = '中上·主药可用';
    } else if (primaryHidden) {
      grade = '中平·藏而待透';
    } else if (primaryDamaged) {
      grade = '偏弱·调候受制';
    } else {
      grade = '欠缺·急需岁运调候';
    }

    const favorableStems = unique([...rule.primaryStems, ...rule.secondaryStems, ...rule.tertiaryStems]);
    const unfavorableStems = unique(rule.avoidStems);
    const favorableElements = unique(favorableStems.map((s) => STEM_ELEMENT[s]).filter(Boolean));
    const unfavorableElements = unique(
      unfavorableStems
        .map((s) => STEM_ELEMENT[s])
        .filter((el) => Boolean(el) && !favorableElements.includes(el))
    );

    // 4. 岁运调候评估
    const evalLuckPillar = (label: string, stem: string | null, branch: string | null): string => {
      if (!stem || !branch) return `${label}未定位`;
      const sEl = STEM_ELEMENT[stem];
      const bEl = BRANCH_ELEMENT[branch];
      const hitsFavStem = favorableStems.includes(stem);
      const hitsFavEl = favorableElements.includes(sEl) || favorableElements.includes(bEl);
      const hitsAvoidStem = unfavorableStems.includes(stem);
      const hitsAvoidEl = unfavorableElements.includes(sEl) || unfavorableElements.includes(bEl);

      if (hitsFavStem) {
        return `${label}${stem}${branch}直透调候用神「${stem}」，暖润得力，主环境改善、贵人助力与顺遂度提升`;
      }
      if (hitsFavEl && !hitsAvoidEl) {
        return `${label}${stem}${branch}助益调候五行（${favorableElements.join('、')}），气候趋于舒畅`;
      }
      if (hitsAvoidStem || (hitsAvoidEl && !hitsFavEl)) {
        return `${label}${stem}${branch}加重气候偏颇或触犯调候忌神，易感阻滞操劳，宜顺势守成`;
      }
      return `${label}${stem}${branch}对原局寒暖燥湿呈中性作用，以配合其他门派主线综判`;
    };

    const timingAssessment = timing.available
      ? {
          available: true,
          dayunEffect: evalLuckPillar('当前大运', timing.dayunStem, timing.dayunBranch),
          liunianEffect: evalLuckPillar(`${timing.targetYear ?? ''}流年`, timing.liunianStem, timing.liunianBranch),
          summary: `${evalLuckPillar('大运', timing.dayunStem, timing.dayunBranch)}；${evalLuckPillar('流年', timing.liunianStem, timing.liunianBranch)}。`,
        }
      : {
          available: false,
          dayunEffect: '未提供具体岁运定位时间',
          liunianEffect: '未提供具体岁运定位时间',
          summary: '当前为无岁运定位模式，仅输出原局气候调候结论。',
        };

    const climateSummary = `${dayStem}日主生于${monthBranch}月・${rule.season}，原局气场偏「${temperature}・${humidity}」，${rule.climateProfile}。${climateLayerContrastNote}`;
    const primaryStatusText = primaryAudits.map((a) => `${a.stem}(${a.status})`).join('、') || '无特定主药';
    const secondaryStatusText = secondaryAudits.map((a) => `${a.stem}(${a.status})`).join('、') || '无';

    // 梁湘润《穷通宝鉴栏江网评注》总纲：独一用神／双用神／调候不用乙、唯辛日寅月用己特例
    const key = `${dayStem}${monthBranch}`;
    const DUYI_MAP: Record<string, string> = {
      乙巳: '梁湘润《评注》列为「独一用神」：乙日巳月独用癸水调候润局。',
      乙子: '梁湘润《评注》列为「独一用神」：乙日子月寒木向阳，独用丙火解冻。',
      乙丑: '梁湘润《评注》列为「独一用神」：乙日丑月湿寒冰封，独用丙火暖局。',
      辛巳: '梁湘润《评注》列为「独一用神」：辛日巳月火旺熔金，取壬癸水淘洗并重辛金本气。',
      辛申: '梁湘润《评注》列为「独一用神」：辛日申月金旺秋凉，先重壬水淘洗或丁火锻制。',
    };
    let qiongtongStructure: NonNullable<TiaoHouResult['qiongtongStructure']>;
    if (DUYI_MAP[key]) {
      qiongtongStructure = { mode: '独一用神', liangNote: DUYI_MAP[key] };
    } else if (key === '辛寅') {
      qiongtongStructure = {
        mode: '双用神·分势/四时配用',
        liangNote: '梁湘润《评注》特别标明：穷通调候总纲基本不用乙木，用己土为调候用神者全书仅「辛日寅月」为唯一特例（己土生金润局配壬水）。',
      };
    } else if (rule.primaryStems.length >= 2 || (rule.primaryStems.length === 1 && rule.secondaryStems.length >= 1)) {
      qiongtongStructure = {
        mode: '双用神·分势/四时配用',
        liangNote: `依梁湘润《评注》「双用神」原理，本组合须以主药【${rule.primaryStems.join('、')}】配辅药【${rule.secondaryStems.join('、') || '无'}】相须为用（分势双用／月令日主双五行并用），单见一字次之、两字皆透方成佳构。`,
      };
    } else {
      qiongtongStructure = {
        mode: '主次兼用',
        liangNote: `以主调候【${rule.primaryStems.join('、')}】为第一优先，辅以次药配合岁运平衡寒暖燥湿。`,
      };
    }

    const classicalCitations = buildTiaoHouCitations(rule, grade, climateSummary, pillars);
    const jbhEntry = (jinBuHuanRaw.entries as Record<string, {
      tiaoHouPreferStems: string[];
      tiaoHouAvoidStems: string[];
      favorableDayunBranches: string[];
      unfavorableDayunBranches: string[];
      structuralNote: string;
    }>)[key];

    let jinBuHuanDayun: TiaoHouResult['jinBuHuanDayun'];
    if (jbhEntry) {
      let currentDayunBranchHit: NonNullable<TiaoHouResult['jinBuHuanDayun']>['currentDayunBranchHit'];
      if (timing.available && timing.dayunBranch) {
        const dyBr = timing.dayunBranch;
        if (jbhEntry.favorableDayunBranches.includes(dyBr)) {
          currentDayunBranchHit = {
            dayunBranch: dyBr,
            alignment: '喜行地支',
            note: `當前大運地支「${dyBr}」落於《金不換大運》所列喜行地支（${jbhEntry.favorableDayunBranches.join('、')}），有助氣候調候順遂（輔助參考）。`,
          };
        } else if (jbhEntry.unfavorableDayunBranches.includes(dyBr)) {
          currentDayunBranchHit = {
            dayunBranch: dyBr,
            alignment: '忌行地支',
            note: `當前大運地支「${dyBr}」落於《金不換大運》所列避忌地支（${jbhEntry.unfavorableDayunBranches.join('、')}），宜留意節奏與壓力調適（輔助參考，須合參全局旺衰與格局）。`,
          };
        } else {
          currentDayunBranchHit = {
            dayunBranch: dyBr,
            alignment: '中性地支',
            note: `當前大運地支「${dyBr}」不在《金不換大運》該格主喜／主忌地支清單內，以五派主線合參為準。`,
          };
        }
      }
      jinBuHuanDayun = {
        source: jinBuHuanRaw.source,
        sourceType: 'verbatim_modern_book',
        key,
        tiaoHouPreferStems: jbhEntry.tiaoHouPreferStems,
        tiaoHouAvoidStems: jbhEntry.tiaoHouAvoidStems,
        favorableDayunBranches: jbhEntry.favorableDayunBranches,
        unfavorableDayunBranches: jbhEntry.unfavorableDayunBranches,
        structuralNote: jbhEntry.structuralNote,
        ...(currentDayunBranchHit ? { currentDayunBranchHit } : {}),
        caveat: jinBuHuanRaw.caveat,
      };
    }

    const baseResult: Omit<TiaoHouResult, 'verifiedClaims'> = {
      school: '调候派（穷通派）',
      classics: ['《穷通宝鉴》（栏江网）', '梁湘润《穷通宝鉴栏江网评注》', '梁湘润《金不换大运》'],
      dayMaster: dayStem,
      monthBranch,
      season: rule.season,
      climateDiagnosis: {
        temperature,
        humidity,
        summary: climateSummary,
        fireEarthIndex: +fireEarthIndex.toFixed(2),
        waterColdIndex: +waterColdIndex.toFixed(2),
        dryScore: +dryScore.toFixed(2),
        wetScore: +wetScore.toFixed(2),
        urgency: effectiveUrgency,
        monthInnateUrgency,
        effectiveUrgency,
        urgencyNote,
      },
      qiongtongRule: {
        key,
        primaryStems: rule.primaryStems,
        secondaryStems: rule.secondaryStems,
        tertiaryStems: rule.tertiaryStems,
        avoidStems: rule.avoidStems,
        principle: rule.principle,
        classicNote: rule.classicNote,
      },
      qiongtongStructure,
      medicineAudit,
      grade,
      favorableStems,
      unfavorableStems,
      favorableElements,
      unfavorableElements,
      ...(jinBuHuanDayun ? { jinBuHuanDayun } : {}),
      timingAssessment,
      classicalCitations,
      detailedSummary: `${climateSummary}《穷通宝鉴》取用原则：${rule.principle}（${qiongtongStructure.mode}）。原局主调候：${primaryStatusText}；辅佐：${secondaryStatusText}；综合评定「${grade}」。${rule.classicNote}。`,
    };
    return {
      ...baseResult,
      verifiedClaims: buildTiaoHouVerifiedClaims(pillars, baseResult, classicalCitations),
    };
  }
}
