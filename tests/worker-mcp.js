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

  console.log(`\nWorker MCP tests: ${passed}/${passed} passed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
