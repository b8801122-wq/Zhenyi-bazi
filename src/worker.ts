// @ts-nocheck
/**
 * ZhenYi Bazi Paipan (真一盲派八字排盤) - Cloudflare Workers Native MCP Server
 *
 * 直接匯入本地核心模組：
 * - computePaipan (./api)
 * - BlindJudgmentEngine (./core/judgment/BlindJudgmentEngine)
 * - LocalChartAdapter (./core/LocalChartAdapter)
 *
 * 零外部依賴、無須設定 API Key 或 OAuth，同時提供標準 Streamable HTTP MCP (/mcp) 與 REST API。
 */

import { computePaipan } from "./api";
import { BlindJudgmentEngine } from "./core/judgment/BlindJudgmentEngine";
import { LocalChartAdapter } from "./core/LocalChartAdapter";

export interface Env {}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

const TOOLS = [
  {
    name: "zhenyi_bazi_paipan",
    description:
      "【真一盲派八字排盤】依郝金陽一脈盲派口徑排算四柱、真太陽時校正、盲派虛歲起運、年命納音交運、大運干支五年分運、200+神煞、墓庫狀態與第一主功 State Replay 判盤結果。",
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "命主姓名或命例名稱（選填）",
        },
        birthday: {
          type: "string",
          description: "出生日期，格式 YYYY-MM-DD（必填），例如 1980-07-16",
        },
        birth_time: {
          type: "string",
          description: "出生時間，格式 HH:mm（必填），例如 09:55",
        },
        gender: {
          type: "string",
          enum: ["male", "female"],
          description: "性別：male（男）或 female（女）",
        },
        is_lunar: {
          type: "boolean",
          default: false,
          description: "是否按農曆輸入（預設 false 為陽曆）",
        },
        is_leap: {
          type: "boolean",
          default: false,
          description: "農曆輸入時是否為閏月（預設 false）",
        },
        use_true_solar_time: {
          type: "boolean",
          default: true,
          description: "是否開啟真太陽時校正（預設 true）",
        },
        longitude: {
          type: "number",
          default: 120.45,
          description: "出生地東經度數（開啟真太陽時必填，預設 120.45 嘉義市；台北約 121.56）",
        },
        birth_region: {
          type: "string",
          description: "出生地展示名稱，例如 台灣嘉義市",
        },
        timezone_id: {
          type: "string",
          default: "Asia/Taipei",
          description: "IANA 時區 ID，預設 Asia/Taipei（可填 Asia/Shanghai 等）",
        },
      },
      required: ["birthday", "birth_time", "gender"],
    },
  },
  {
    name: "zhenyi_bazi_liuyue",
    description:
      "【真一盲派流月定位】按指定流年年份（1600-2200）與日主天干，依十二節令精確切換時刻與五虎遁生成全年 12 個流月干支。",
    inputSchema: {
      type: "object",
      properties: {
        year: {
          type: "integer",
          description: "西元流年年份，例如 2026 或 2027",
        },
        day_stem: {
          type: "string",
          enum: ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"],
          description: "日主天干（甲乙丙丁戊己庚辛壬癸之一）",
        },
      },
      required: ["year", "day_stem"],
    },
  },
  {
    name: "zhenyi_bazi_judgment",
    description:
      "【真一盲派第一主功判盤與歲運重演】對已存在的完整命盤 JSON 執行確定性規則判盤（含根氣分層、階段門 stage_gate、反客為主、動態墓庫狀態機與 State Replay）。",
    inputSchema: {
      type: "object",
      properties: {
        chart: {
          type: "object",
          description: "已由 zhenyi_bazi_paipan 取得的完整命盤物件（含 bazi、dayun/da_yun、liunian）",
        },
        now: {
          type: "string",
          description:
            "選填 ISO 8601 時間點（例如 2027-03-05T14:05:00Z），用於指定歲運重演時點；省略則按當前時間",
        },
      },
      required: ["chart"],
    },
  },
];

function executePaipan(input: Record<string, unknown>) {
  const payload = {
    use_true_solar_time: true,
    longitude: 120.45,
    timezone_id: "Asia/Taipei",
    ...input,
  };
  const out = computePaipan(payload);
  if (!out || !out.ok) {
    throw new Error(out?.message || "排盤計算失敗，請檢查出生日期、時間與經度參數");
  }
  return out;
}

function executeLiuyue(input: Record<string, unknown>) {
  const year = Number(input?.year);
  const dayStem = String(input?.day_stem ?? input?.dayStem ?? "").trim();

  if (!Number.isInteger(year) || year < 1600 || year > 2200) {
    throw new Error("流年年份應在 1600—2200 之間");
  }
  if (!"甲乙丙丁戊己庚辛壬癸".includes(dayStem) || dayStem.length !== 1) {
    throw new Error("缺少有效日主天干（甲乙丙丁戊己庚辛壬癸之一）");
  }

  const adapter = new LocalChartAdapter();
  return {
    ok: true,
    data: {
      year,
      months: adapter.buildFlowMonths(year, dayStem),
      rule: "十二节令切换 · 五虎遁月干 · 流月只作月份定位",
    },
  };
}

function executeJudgment(input: Record<string, unknown>) {
  const chart = input?.chart ?? input?.data ?? input;
  if (!chart || typeof chart !== "object" || Array.isArray(chart) || !chart.bazi) {
    throw new Error("缺少有效命盤數據（需包含 bazi 物件）");
  }

  const engine = new BlindJudgmentEngine();
  const nowRaw = input?.now ?? input?.at ?? null;
  const options: Record<string, unknown> = {};

  if (nowRaw) {
    const dt = new Date(String(nowRaw));
    if (Number.isNaN(dt.getTime())) {
      throw new Error("歲運定位時間格式無效，請使用 ISO 8601 格式");
    }
    options.now = dt.toISOString();
  }

  return {
    ok: true,
    data: engine.analyze(chart, options),
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

function jsonRpcOk(id: unknown, result: unknown, sessionId?: string): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    ...CORS_HEADERS,
  };
  if (sessionId) {
    headers["Mcp-Session-Id"] = sessionId;
  }
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      id: id ?? null,
      result,
    }),
    { status: 200, headers }
  );
}

function jsonRpcErr(id: unknown, code: number, message: string, status = 200): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message },
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...CORS_HEADERS,
      },
    }
  );
}

export default {
  async fetch(request: Request, _env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // 1. 健康檢查端點
    if (pathname === "/healthz" || pathname === "/") {
      return jsonResponse({
        status: "ok",
        service: "zhenyi-bazi-mcp",
        version: "2.0.2-standalone",
        transport: "streamable-http-jsonrpc",
        tools: ["zhenyi_bazi_paipan", "zhenyi_bazi_liuyue", "zhenyi_bazi_judgment"],
      });
    }

    // 2. 保留原生 REST API 相容端點 (/api/paipan, /api/liuyue, /api/judgment, /api.php)
    if (
      pathname === "/api/paipan" ||
      pathname === "/api.php" ||
      pathname === "/api/liuyue" ||
      pathname === "/api/judgment"
    ) {
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, message: "仅支持 POST 请求" }, 405);
      }
      let input: Record<string, unknown>;
      try {
        input = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonResponse({ ok: false, message: "请求数据格式无效" }, 400);
      }

      try {
        if (pathname === "/api/liuyue") {
          return jsonResponse(executeLiuyue(input), 200);
        }
        if (pathname === "/api/judgment") {
          return jsonResponse(executeJudgment(input), 200);
        }
        const out = computePaipan(input);
        return jsonResponse(out, out?.ok ? 200 : 422);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return jsonResponse({ ok: false, message }, 422);
      }
    }

    // 3. Streamable HTTP MCP 主端點 (/mcp)
    if (pathname === "/mcp" || pathname === "/sse") {
      if (request.method === "GET") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: {
            Allow: "POST, DELETE, OPTIONS",
            ...CORS_HEADERS,
          },
        });
      }

      if (request.method === "DELETE") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405, headers: CORS_HEADERS });
      }

      let payload: Record<string, unknown>;
      try {
        payload = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonRpcErr(null, -32700, "Parse error: Invalid JSON", 400);
      }

      const id = payload.id;
      const method = String(payload.method || "");
      const params = (payload.params as Record<string, unknown>) || {};

      if (id === undefined || (id === null && method.startsWith("notifications/"))) {
        return new Response(null, { status: 202, headers: CORS_HEADERS });
      }

      const incomingSessionId = request.headers.get("Mcp-Session-Id");
      const sessionId = incomingSessionId || crypto.randomUUID();

      if (method === "initialize") {
        const clientVersion =
          typeof params.protocolVersion === "string" ? params.protocolVersion : "2025-03-26";
        return jsonRpcOk(
          id,
          {
            protocolVersion: clientVersion,
            capabilities: {
              tools: {
                listChanged: false,
              },
            },
            serverInfo: {
              name: "zhenyi-bazi-mcp",
              version: "2.0.2",
            },
          },
          sessionId
        );
      }

      if (method === "ping") {
        return jsonRpcOk(id, {}, sessionId);
      }

      if (method === "tools/list") {
        return jsonRpcOk(id, { tools: TOOLS }, sessionId);
      }

      if (method === "tools/call") {
        const toolName = String(params.name || "");
        const toolArgs = (params.arguments as Record<string, unknown>) || {};

        try {
          let resultObj: unknown;
          if (toolName === "zhenyi_bazi_paipan") {
            resultObj = executePaipan(toolArgs);
          } else if (toolName === "zhenyi_bazi_liuyue") {
            resultObj = executeLiuyue(toolArgs);
          } else if (toolName === "zhenyi_bazi_judgment") {
            resultObj = executeJudgment(toolArgs);
          } else {
            throw new Error(`Unknown tool: ${toolName}`);
          }

          return jsonRpcOk(
            id,
            {
              content: [{ type: "text", text: JSON.stringify(resultObj, null, 2) }],
              isError: false,
            },
            sessionId
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return jsonRpcOk(
            id,
            {
              content: [{ type: "text", text: `執行真一八字工具失敗: ${message}` }],
              isError: true,
            },
            sessionId
          );
        }
      }

      return jsonRpcErr(id, -32601, `Method not found: ${method}`);
    }

    return new Response("Not Found. Use /mcp for Streamable HTTP MCP endpoint.", {
      status: 404,
      headers: CORS_HEADERS,
    });
  },
};
