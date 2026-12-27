const assert = require('node:assert/strict');
const workerModule = require('../dist/worker');
const worker = workerModule.default || workerModule;

const BASE = 'https://zhenyi-bazi.test';

async function callWorker(path, init = {}) {
  const req = new Request(BASE + path, init);
  return worker.fetch(req, {});
}

async function rpc(body, extraHeaders = {}) {
  const res = await callWorker('/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...extraHeaders,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  return { res, status: res.status, text, json: text ? JSON.parse(text) : null };
}

async function run() {
  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  }

  // Silence structured logs during test run to keep output clean
  const origLog = console.log;
  const origErr = console.error;
  const quiet = async (fn) => {
    console.log = () => {};
    console.error = () => {};
    try {
      return await fn();
    } finally {
      console.log = origLog;
      console.error = origErr;
    }
  };

  await test('GET /healthz returns service metadata, schools list, and MCP endpoint', async () => {
    const res = await callWorker('/healthz');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'zhenyi-bazi-mcp');
    assert.equal(data.mcpEndpoint, `${BASE}/mcp`);
    assert.equal(data.schools.length, 5);
    assert.deepEqual(data.tools, [
      'zhenyi_bazi_paipan',
      'zhenyi_bazi_liuyue',
      'zhenyi_bazi_judgment',
      'zhenyi_bazi_multi_school',
    ]);
  });

  await test('OPTIONS /mcp exposes explicit MCP CORS headers', async () => {
    const res = await callWorker('/mcp', { method: 'OPTIONS' });
    assert.equal(res.status, 204);
    const allowHeaders = res.headers.get('access-control-allow-headers') || '';
    assert.match(allowHeaders, /Mcp-Session-Id/i);
    assert.match(allowHeaders, /MCP-Protocol-Version/i);
  });

  await test('GET /mcp returns 405, DELETE /mcp returns 204, GET /sse returns 404', async () => {
    const getRes = await callWorker('/mcp', { method: 'GET' });
    assert.equal(getRes.status, 405);
    assert.equal(getRes.headers.get('cache-control'), 'no-store');

    const delRes = await callWorker('/mcp', { method: 'DELETE' });
    assert.equal(delRes.status, 204);

    const sseRes = await callWorker('/sse', { method: 'GET' });
    assert.equal(sseRes.status, 404);
  });

  await test('initialize negotiates supported protocol versions and stays stateless', async () => {
    const r1 = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26', capabilities: {} },
      })
    );
    assert.equal(r1.status, 200);
    assert.equal(r1.res.headers.get('mcp-session-id'), null);
    assert.equal(r1.res.headers.get('cache-control'), 'no-store');
    assert.equal(r1.json.result.protocolVersion, '2025-03-26');

    const r2 = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 2,
        method: 'initialize',
        params: { protocolVersion: '9999-01-01', capabilities: {} },
      })
    );
    assert.equal(r2.status, 200);
    assert.equal(r2.json.result.protocolVersion, '2025-06-18');
  });

  await test('notifications/initialized returns 202 and ping handles id: 0', async () => {
    const n = await quiet(() => rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }));
    assert.equal(n.status, 202);
    assert.equal(n.text, '');

    const p = await quiet(() => rpc({ jsonrpc: '2.0', id: 0, method: 'ping' }));
    assert.equal(p.status, 200);
    assert.equal(p.json.id, 0);
    assert.deepEqual(p.json.result, {});
  });

  await test('tools/list declares 4 tools with readOnly annotations and multi-school support', async () => {
    const r = await quiet(() => rpc({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: {} }));
    assert.equal(r.status, 200);
    const tools = r.json.result.tools;
    assert.equal(tools.length, 4);
    for (const t of tools) {
      assert.equal(t.annotations?.readOnlyHint, true);
      assert.equal(t.annotations?.destructiveHint, false);
      assert.equal(t.annotations?.idempotentHint, true);
      assert.equal(t.annotations?.openWorldHint, false);
    }
    const judgmentTool = tools.find((t) => t.name === 'zhenyi_bazi_judgment');
    assert.ok(judgmentTool);
    assert.equal(judgmentTool.inputSchema.required, undefined);
    assert.ok(judgmentTool.inputSchema.properties.birthday);
    assert.ok(judgmentTool.inputSchema.properties.direct_pillars);
    assert.ok(judgmentTool.inputSchema.properties.chart);

    const multiTool = tools.find((t) => t.name === 'zhenyi_bazi_multi_school');
    assert.ok(multiTool);
    assert.ok(multiTool.inputSchema.properties.birthday);
    assert.ok(multiTool.inputSchema.properties.now);
  });

  let fullChartForLegacyTest;

  await test('zhenyi_bazi_paipan returns 100% full lossless detailed chart + five-school analysis in compact JSON', async () => {
    const r = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_paipan',
          arguments: {
            birthday: '1980-7-16',
            birth_time: '9:55:00',
            gender: 'male',
            name: '測試命例',
            now: '2027-03-05T14:05:00Z',
          },
        },
      })
    );
    assert.equal(r.status, 200);
    assert.equal(r.json.result.isError, false);
    const text = r.json.result.content[0].text;
    // Compact JSON: no pretty-print indentation newlines
    assert.equal(text.includes('\n  '), false);

    const parsed = JSON.parse(text);
    assert.equal(parsed.ok, true);
    const d = parsed.data;
    fullChartForLegacyTest = d;

    // Verify all detailed sections remain intact (no trimming)
    assert.equal(d.da_yun.length, 12);
    assert.equal(d.da_yun[0].liu_nian.length, 10);
    assert.ok(Array.isArray(d.da_yun[0].liu_nian[0].shen_sha));
    assert.ok(Array.isArray(d.shen_sha_full) && d.shen_sha_full.length > 0);
    assert.ok(Array.isArray(d.jiaoyun.events) && d.jiaoyun.events.length > 0);
    assert.equal(d.blind_judgment.ok, true);
    assert.equal(d.blind_judgment.timing.current_year, 2027);
    assert.ok(d.blind_judgment.timing.state_replay);
    assert.ok(d.blind_judgment.timing.identity_resolutions);
    assert.ok(d.blind_judgment.roots);
    assert.ok(d.blind_judgment.relations);

    // Verify five-school analysis is attached
    assert.equal(d.multi_school_analysis.ok, true);
    assert.ok(d.multi_school_analysis.tiaohou);
    assert.ok(d.multi_school_analysis.geju);
    assert.ok(d.multi_school_analysis.wangshuai);
    assert.ok(d.multi_school_analysis.xinpai_wuxing);
    assert.equal(d.multi_school_analysis.synthesis.schoolVerdicts.length, 5);
  });

  await test('zhenyi_bazi_paipan rejects non-Taiwan timezone without longitude when true solar time is enabled', async () => {
    const r = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_paipan',
          arguments: {
            birthday: '1990-05-15',
            birth_time: '14:30',
            gender: 'female',
            timezone_id: 'America/New_York',
            birth_region: '紐約',
          },
        },
      })
    );
    assert.equal(r.status, 200);
    assert.equal(r.json.result.isError, true);
    assert.match(r.json.result.content[0].text, /longitude/);

    // Providing longitude succeeds with accurate offset
    const okTokyo = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_paipan',
          arguments: {
            birthday: '1980-07-16',
            birth_time: '09:55',
            gender: 'male',
            timezone_id: 'Asia/Tokyo',
            longitude: 139.69,
          },
        },
      })
    );
    assert.equal(okTokyo.json.result.isError, false);
    const tokyoData = JSON.parse(okTokyo.json.result.content[0].text).data;
    assert.match(tokyoData.solar_time_description, /真太阳时\+/);

    // Turning off true solar time without longitude also succeeds
    const civilNy = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_paipan',
          arguments: {
            birthday: '1990-05-15',
            birth_time: '14:30',
            gender: 'female',
            timezone_id: 'America/New_York',
            use_true_solar_time: false,
          },
        },
      })
    );
    assert.equal(civilNy.json.result.isError, false);
  });

  await test('zhenyi_bazi_paipan supports four-pillars direct mode', async () => {
    const r = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 8,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_paipan',
          arguments: {
            input_mode: 'pillars',
            gender: 'male',
            direct_pillars: { year: '庚申', month: '癸未', day: '丙午', hour: '癸巳' },
            direct_birth_year: 1980,
            direct_qiyun_year: 7,
          },
        },
      })
    );
    assert.equal(r.json.result.isError, false);
    const parsed = JSON.parse(r.json.result.content[0].text);
    assert.equal(parsed.data.input_mode, 'pillars');
    assert.equal(parsed.data.bazi.day_pillar.heavenly_stem, '丙');
  });

  await test('zhenyi_bazi_judgment works directly with birth params, pillars, and legacy chart', async () => {
    const rDirect = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 9,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_judgment',
          arguments: {
            birthday: '1980-07-16',
            birth_time: '09:55',
            gender: 'male',
            now: '2028-06-01T00:00:00Z',
          },
        },
      })
    );
    assert.equal(rDirect.json.result.isError, false);
    const directOut = JSON.parse(rDirect.json.result.content[0].text);
    assert.equal(directOut.ok, true);
    assert.equal(directOut.data.ok, true);
    assert.equal(directOut.data.timing.current_year, 2028);
    assert.ok(directOut.chart_meta?.bazi);

    const rLegacy = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 10,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_judgment',
          arguments: {
            chart: fullChartForLegacyTest,
            now: '2028-06-01T00:00:00Z',
          },
        },
      })
    );
    assert.equal(rLegacy.json.result.isError, false);
    const legacyOut = JSON.parse(rLegacy.json.result.content[0].text);
    assert.equal(legacyOut.data.timing.current_year, 2028);
    assert.equal(legacyOut.data.mainline.summary, directOut.data.mainline.summary);
    assert.equal(directOut.multi_school_analysis.ok, true);
    assert.equal(legacyOut.multi_school_analysis.ok, true);
  });

  await test('zhenyi_bazi_multi_school MCP tool and /api/multi-school REST return full five-school report', async () => {
    const r = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 11,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_multi_school',
          arguments: {
            birthday: '1980-07-16',
            birth_time: '09:55',
            gender: 'male',
            now: '2027-03-05T14:05:00Z',
          },
        },
      })
    );
    assert.equal(r.json.result.isError, false);
    const out = JSON.parse(r.json.result.content[0].text);
    assert.equal(out.ok, true);
    assert.ok(out.data.chart_profile.bazi);
    assert.equal(out.data.chart_profile.da_yun_overview.length, 12);
    assert.equal(out.data.blind_judgment.ok, true);
    assert.equal(out.data.multi_school_analysis.ok, true);
    assert.equal(out.data.multi_school_analysis.synthesis.schoolVerdicts.length, 5);
    assert.equal(out.data.multi_school_analysis.timing_context.targetYear, 2027);

    const rest = await quiet(() =>
      callWorker('/api/multi-school', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ birthday: '1980-07-16', birth_time: '09:55', gender: 'male' }),
      })
    );
    assert.equal(rest.status, 200);
    const restBody = await rest.json();
    assert.equal(restBody.ok, true);
    assert.equal(restBody.data.multi_school_analysis.synthesis.schoolVerdicts.length, 5);
  });

  await test('zhenyi_bazi_liuyue returns 12 flow months', async () => {
    const r = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 12,
        method: 'tools/call',
        params: { name: 'zhenyi_bazi_liuyue', arguments: { year: 2026, day_stem: '甲' } },
      })
    );
    assert.equal(r.json.result.isError, false);
    const out = JSON.parse(r.json.result.content[0].text);
    assert.equal(out.data.months.length, 12);
  });

  await test('JSON-RPC 2.0 error handling: null, primitive, invalid JSON, empty batch, valid batch, unknown tool', async () => {
    const rNull = await quiet(() => rpc('null'));
    assert.equal(rNull.status, 400);
    assert.equal(rNull.json.error.code, -32600);

    const rNum = await quiet(() => rpc('123'));
    assert.equal(rNum.status, 400);
    assert.equal(rNum.json.error.code, -32600);

    const rBad = await quiet(() => rpc('{bad json'));
    assert.equal(rBad.status, 400);
    assert.equal(rBad.json.error.code, -32700);

    const rEmpty = await quiet(() => rpc(''));
    assert.equal(rEmpty.status, 400);
    assert.equal(rEmpty.json.error.code, -32700);

    const rEmptyBatch = await quiet(() => rpc([]));
    assert.equal(rEmptyBatch.status, 400);
    assert.equal(rEmptyBatch.json.error.code, -32600);

    const rBatch = await quiet(() =>
      rpc([
        { jsonrpc: '2.0', id: 20, method: 'ping' },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 21, method: 'tools/list' },
      ])
    );
    assert.equal(rBatch.status, 200);
    assert.ok(Array.isArray(rBatch.json));
    assert.equal(rBatch.json.length, 2);
    assert.equal(rBatch.json[0].id, 20);
    assert.equal(rBatch.json[1].id, 21);

    const rNotifBatch = await quiet(() => rpc([{ jsonrpc: '2.0', method: 'notifications/initialized' }]));
    assert.equal(rNotifBatch.status, 202);

    const rUnknownMethod = await quiet(() =>
      rpc({ jsonrpc: '2.0', id: 22, method: 'resources/list' })
    );
    assert.equal(rUnknownMethod.json.error.code, -32601);

    const rUnknownTool = await quiet(() =>
      rpc({ jsonrpc: '2.0', id: 23, method: 'tools/call', params: { name: 'no_such_tool', arguments: {} } })
    );
    assert.equal(rUnknownTool.json.error.code, -32602);
  });

  await test('Oversized request body is rejected with HTTP 413', async () => {
    const huge = 'x'.repeat(2 * 1024 * 1024 + 100);
    const res = await quiet(() =>
      callWorker('/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: huge,
      })
    );
    assert.equal(res.status, 413);
  });

  await test('REST compatibility endpoints reject null body with 400 and handle valid requests', async () => {
    const bad = await quiet(() =>
      callWorker('/api/paipan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'null',
      })
    );
    assert.equal(bad.status, 400);

    const ok = await quiet(() =>
      callWorker('/api/liuyue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year: 2026, day_stem: '甲' }),
      })
    );
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.ok, true);
    assert.equal(body.data.months.length, 12);
  });

  await test('v3.0.0: lossless MCP dedup, 100% Traditional Chinese gate, 3-pillar direct mode, dayunTimeline, & 12-LiuYue 5-school scan', async () => {
    // 1. Multi-school wire dedup & pure Traditional Chinese sweep
    const msRes = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 30,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_multi_school',
          arguments: {
            birthday: '1980-07-16',
            birth_time: '09:55',
            gender: 'male',
            now: '2026-12-21T00:00:00Z',
          },
        },
      })
    );
    assert.equal(msRes.json.result.isError, false);
    const msPayload = JSON.parse(msRes.json.result.content[0].text).data;
    const ms = msPayload.multi_school_analysis;
    assert.equal(ms.engine_version, 'zhenyi-multischool-3.5.1');
    assert.equal(msPayload.chart_profile.gender, 'male');
    assert.equal(msPayload.chart_profile.gender_label, '乾造（男命）');
    assert.equal(msPayload.chart_profile.dayun_direction, '順行');
    assert.equal(msPayload.chart_profile.dayun_direction_forward, true);
    assert.ok(
      typeof msPayload.chart_profile.dayun_direction_basis === 'string' &&
        msPayload.chart_profile.dayun_direction_basis.includes('陽男'),
      'chart_profile.dayun_direction_basis must explain 陽男順行'
    );
    assert.ok(msPayload.chart_profile.wu_xing_proportion, 'chart_profile.wu_xing_proportion missing');
    assert.ok(
      msPayload.chart_profile.wu_xing_proportion.methodologyBoundary?.classicalBasis?.length >= 3,
      'chart_profile.wu_xing_proportion.methodologyBoundary missing'
    );
    assert.deepEqual(
      msPayload.chart_profile.wu_xing_proportion.dynamicPercentages,
      ms.wangshuai.quantitative.wuxingProportions.dynamicPercentages
    );

    // School verdicts deduplicated via IDs while authoritative school nodes retain full citations & claims
    for (const v of ms.synthesis.schoolVerdicts) {
      assert.equal(v.classicalCitations, undefined, `schoolVerdict ${v.schoolKey} must not duplicate classicalCitations on wire`);
      assert.equal(v.verifiedClaims, undefined, `schoolVerdict ${v.schoolKey} must not duplicate verifiedClaims on wire`);
      assert.ok(Array.isArray(v.citationIds) && v.citationIds.length >= 1);
      assert.ok(Array.isArray(v.verifiedClaimIds) && v.verifiedClaimIds.length >= 1);
    }
    assert.ok(ms.tiaohou.classicalCitations.length >= 1 && ms.tiaohou.verifiedClaims.length >= 1);
    assert.ok(ms.geju.classicalCitations.length >= 1 && ms.geju.verifiedClaims.length >= 1);
    assert.ok(ms.wangshuai.classicalCitations.length >= 1 && ms.wangshuai.verifiedClaims.length >= 1);
    assert.ok(ms.xinpai_wuxing.classicalCitations.length >= 1 && ms.xinpai_wuxing.verifiedClaims.length >= 1);
    assert.ok(ms.synthesis.blindCitations.length >= 1 && ms.synthesis.blindVerifiedClaims.length >= 1);

    // 100% pure Traditional Chinese across entire multi_school_analysis wire JSON
    const SIMPLIFIED_CHECK = /[运势强伤杀财阳阴冲决虚实断论机过赢输湿温严调穷鉴栏诠阐诀盘门级紧贴补应岁节纳库闭开药疗卫护关转顺专从极杂损败纯贵禄寿灾祸难险压劳扰显现见观视觉识评证说话语释义点条项类别对与为无当时须虽则仅复还进达远边处属层体宾归结构统综总线经纲组织续细终给维带帮广场块坏坚执报择担换扩扬数权标检残毕汇济泽洁浊测浑润渊渐满滥灭灵炼炽烧热独环产畅发盖尽稳积称竞简荣获营规触计认议讯记讲许设详误请诸读谋谓贫贯责贤质贪资赋赏赔赖趋跃软轻较载辅辉迁这连适选递遗遥邻郁钟钢铁锁锋错锻镇长问闰闲闷闻阁阅阔阶际陆随隐离静顶顽顾顿预领颇频题颠风飞养馆马驭驱驾验骑鲜凤齐龄龙龟绶枭泄克个众优会传伦余侧债倾仪储儿党兰兴内农况冻净准减几凭击刚创剂剑剧劝办务动励劲区医华协单却历厉参双变叠叶号听启员响团园围国图圆圣夺奋奖奥妇学宁宝审宫宽导将尔尘尝届屡岂岭师庄庆废异弃张弥录彻径忧怀态恋恶恼悬惊惧惨惯愿战抛拥拦拨挂挡挥舍据携摆摇摊撑敛斩旧旷昼晓书术栋树样桥档梦楼横毁汤沟没沧泪洒浇涂涌涛涨游湾溃滩灯灿炉烛烟牵状犹狭狱猪琐琼硕确礼种筑筹签粮红纤约纪纵纷纸练绊绕绘络绝继绩绪绵绿缓编缘缚缠缩网罗罚罢联聪声职肃肤肾胆胜脉脏脑脚脱脸腊腾临艰艺苍苏荐莲萧蚀装誉丰贝贞负买费贸贺贼赏赐赔赚赛赞赠赶躯车轨轮辞辟辩酿里钥铭锐银铸链销镜阵韵页饱鱼鸟鸣鸿齿东业丝两丧丽举么乌乐习乡乱争亏云亚亲们价伟伪偿兑兽写军凉划刘删卖厅厌县叙叹吗吴唤墙够夹妈孙寻岛帅帐庙弯弹忆戏扑扫抚拟拢拣挣挤捣掷摄敌斋斗晒晕暂柜栈欢欧壳洼滚滤滨烦爱爷牺献码祷禅窃窝窥篮纠纹纺纽绅缝缴卧舰舱艳蓝袭裤贩贿赌轰辆辑钱钻铜铺键闪闯闹队颁颂颗额饥饭饮饰驰驻骗骤鲁鹏鹰钺穑煅于并备滞碍锚绑迟违迈译试诗询该谈谨谢谦贷逻户占]/;
    const msJsonStr = JSON.stringify(ms);
    assert.equal(
      SIMPLIFIED_CHECK.test(msJsonStr),
      false,
      `Simplified leak in MCP multi_school_analysis: ${msJsonStr.match(SIMPLIFIED_CHECK)?.[0]}`
    );

    // Full 12-DaYun timeline present & well-formed
    const tl = ms.synthesis.timingConsensus.dayunTimeline;
    assert.ok(tl && tl.available === true);
    assert.equal(tl.totalSteps, 12);
    assert.equal(tl.steps.length, 12);
    assert.ok(tl.steps.some((s) => s.pillar === '戊子' && s.isCurrent === true));

    // 2. Three-pillar direct mode (direct_pillars without hour)
    const threeRes = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 31,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_paipan',
          arguments: {
            input_mode: 'pillars',
            gender: 'male',
            direct_pillars: { year: '庚申', month: '癸未', day: '庚寅' },
          },
        },
      })
    );
    assert.equal(threeRes.json.result.isError, false);
    const threeData = JSON.parse(threeRes.json.result.content[0].text).data;
    assert.equal(threeData.hour_unknown, true);
    assert.equal(threeData.bazi.hour_pillar.heavenly_stem, '');
    assert.equal(threeData.multi_school_analysis.geju.sanMingDayHour, undefined);
    assert.ok(
      threeData.multi_school_analysis.synthesis.epistemicBoundaries.uncertaintyFlags.some(
        (f) => f.code === 'HOUR_PILLAR_UNKNOWN'
      )
    );

    // 3. Upgraded zhenyi_bazi_liuyue 12-month five-school scanner
    const lyRes = await quiet(() =>
      rpc({
        jsonrpc: '2.0',
        id: 32,
        method: 'tools/call',
        params: {
          name: 'zhenyi_bazi_liuyue',
          arguments: {
            year: 2026,
            birthday: '1980-07-16',
            birth_time: '09:55',
            gender: 'male',
          },
        },
      })
    );
    assert.equal(lyRes.json.result.isError, false);
    const lyData = JSON.parse(lyRes.json.result.content[0].text).data;
    assert.equal(lyData.year, 2026);
    assert.equal(lyData.day_stem, '庚');
    assert.equal(lyData.months.length, 12);
    const scan = lyData.multi_school_liuyue_scan;
    assert.ok(scan && scan.available === true);
    assert.equal(scan.liunianPillar, '丙午');
    assert.equal(scan.dayunPillar, '戊子');
    assert.equal(scan.months.length, 12);
    assert.ok(scan.annualSummary.taiSuiClashMonth && scan.annualSummary.taiSuiClashMonth.includes('庚子'));
    assert.equal(
      SIMPLIFIED_CHECK.test(JSON.stringify(scan)),
      false,
      `Simplified leak in liuyue scan: ${JSON.stringify(scan).match(SIMPLIFIED_CHECK)?.[0]}`
    );
  });

  console.log(`\nWorker MCP tests: ${passed}/${passed} passed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
