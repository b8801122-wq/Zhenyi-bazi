/**
 * ZhenYi Bazi Paipan (真一盲派八字排盤) - Cloudflare Workers Native MCP Server
 *
 * 直接匯入本地核心模組：
 * - computePaipan (./api)
 * - BlindJudgmentEngine (./core/judgment/BlindJudgmentEngine)
 * - LocalChartAdapter (./core/LocalChartAdapter)
 *
 * 零外部依賴、無須設定 API Key 或 OAuth，同時提供標準 Streamable HTTP MCP (/mcp) 與 REST API。
 * 保留完整詳盡排盤與盲派判盤輸出（不精簡欄位），並針對 Gemini Connector 與 Cloudflare Workers 最佳化。
 */

import { computePaipan } from "./api";
import { BlindJudgmentEngine } from "./core/judgment/BlindJudgmentEngine";
import { LocalChartAdapter } from "./core/LocalChartAdapter";
import { MultiSchoolJudgmentEngine } from "./core/schools/MultiSchoolJudgmentEngine";
import { deepToTraditional } from "./core/schools/classics-citations";
import { analyzeAnnualLiuYue } from "./core/schools/TimelineAnalyzer";

export interface Env {}

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponseBody {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

class PayloadTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`請求體超過上限 (${maxBytes} bytes)`);
    this.name = "PayloadTooLargeError";
  }
}

class InvalidJsonError extends Error {
  constructor() {
    super("Parse error: Invalid JSON");
    this.name = "InvalidJsonError";
  }
}

class UnknownToolError extends Error {
  constructor(toolName: string) {
    super(`Unknown tool: ${toolName}`);
    this.name = "UnknownToolError";
  }
}

const SERVICE_NAME = "zhenyi-bazi-mcp";
const SERVICE_VERSION = "3.5.0";
const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;
const DEFAULT_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];
const MAX_REQUEST_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_BATCH_SIZE = 20;

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, MCP-Protocol-Version",
};

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const DIRECT_PILLARS_SCHEMA = {
  type: "object",
  description: "四柱直排（或三柱六字直排）的干支物件（僅 input_mode='pillars' 時使用）；時辰未知時可省略 hour",
  properties: {
    year: { type: "string", description: "年柱干支，例如 庚申" },
    month: { type: "string", description: "月柱干支，例如 癸未" },
    day: { type: "string", description: "日柱干支，例如 丙午" },
    hour: { type: "string", description: "時柱干支（選填；不知時辰可省略或填「未知」啟用六字模式），例如 癸巳" },
  },
  required: ["year", "month", "day"],
};

const TOOLS = [
  {
    name: "zhenyi_bazi_paipan",
    description:
      "【真一八字五派合參完整排盤（v3.0.0 十二大運全週期走勢＋六字模式＋已故截止年份＋前事驗盤＋純台灣正體＋去重瘦身）】完整排算四柱（或時辰未知六字三柱）、陽曆／農曆（含閏月）輸入、真太陽時校正、盲派與傳統子平精算雙軌起運、十二大運全生命週期五派走勢總覽（dayunTimeline）、120流年（支援 deceased_year 截止）、200+神煞、月令人元司令分野（monthCommander）、《金不換大運》（jinBuHuanDayun）、《三命通會》日時輔助象義（sanMingDayHour）、五大門派詳盡批命、原子證據鏈（verifiedClaims）、三級核校典籍引文（classicalCitations）、邊界預警（epistemicBoundaries）與前事驗盤（historicalCalibration）。【強制遵循 groundingContract】每派完整典籍與證據鏈位於各派欄位（tiaohou/geju/wangshuai/xinpai_wuxing 與 synthesis.blindCitations），schoolVerdicts 以 citationIds/verifiedClaimIds 參照去重；解讀時僅逐字引用回傳原文與但書，六字模式嚴禁猜時柱。",
    annotations: {
      title: "真一八字五派合參完整排盤（v3.0.0）",
      ...READ_ONLY_ANNOTATIONS,
    },
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "命主姓名或命例名稱（選填）",
        },
        input_mode: {
          type: "string",
          enum: ["datetime", "pillars"],
          default: "datetime",
          description: "排盤模式：datetime（出生日期時間排盤，預設）或 pillars（四柱／三柱干支直排）",
        },
        birthday: {
          type: "string",
          description: "出生日期，格式 YYYY-MM-DD（亦容錯 YYYY-M-D，日期排盤必填），例如 1980-07-16",
        },
        birth_time: {
          type: "string",
          description: "出生時間，格式 HH:mm（亦容錯 H:mm 或 HH:mm:ss）；若不知出生時辰可省略、填「未知」或設 hour_unknown=true 啟用六字模式",
        },
        hour_unknown: {
          type: "boolean",
          default: false,
          description: "是否為時辰未知（六字模式，預設 false）：設為 true 或省略 birth_time 時僅排年月日三柱六字，不瞎猜時柱",
        },
        deceased_year: {
          type: "integer",
          minimum: 1600,
          maximum: 2200,
          description: "（選填）已故截止年份（例如歷史人物或生平復盤）：自動將大運、流年與歲運重演嚴格截斷於該年份以內",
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
          minimum: -180,
          maximum: 180,
          description:
            "出生地經度（東經為正、西經為負，例如台北 121.56、嘉義 120.45、北京 116.40、東京 139.69、紐約 -74.01）。未指定非台灣時區時預設 120.45；若指定非 Asia/Taipei 時區且開啟真太陽時，必須提供當地經度。",
        },
        birth_region: {
          type: "string",
          description: "出生地展示名稱，例如 台灣嘉義市、日本東京",
        },
        timezone_id: {
          type: "string",
          description:
            "IANA 時區 ID，未指定時預設 Asia/Taipei（例如 Asia/Shanghai、Asia/Tokyo、America/New_York）",
        },
        timezone_offset: {
          type: "number",
          minimum: -14,
          maximum: 14,
          description: "UTC 時區偏移小時數（未提供 timezone_id 時使用，例如 8、9、-5）",
        },
        now: {
          type: "string",
          description:
            "選填 ISO 8601 時間點（例如 2027-03-05T14:05:00Z），用於指定盲派判盤與歲運重演時點；省略則按當前時間",
        },
        direct_pillars: DIRECT_PILLARS_SCHEMA,
        direct_birth_year: {
          type: "integer",
          description: "四柱直排時選填西元出生年份（1600-2200），填寫後可推算交運與歲運年份",
        },
        direct_qiyun_year: {
          type: "integer",
          description: "四柱直排時選填手動盲派起運虛歲（1-10）",
        },
        direct_qiyun_month: {
          type: "integer",
          description: "四柱直排時選填手動起運補充月份（0-11）",
        },
      },
      required: ["gender"],
    },
  },
  {
    name: "zhenyi_bazi_liuyue",
    description:
      "【全年 12 流月定位＋五派節奏掃描（v3.0.0）】依十二節令精確切換時刻與五虎遁生成指定流年（1600–2200）全年 12 個流月干支、藏干、十神與納音；若同時提供出生資料（birthday、gender 等）、direct_pillars 或 chart，將自動附加確定性「12 流月五派節奏掃描（multi_school_liuyue_scan）」：逐月實跑台灣五行派（原局＋大運＋流年＋流月合剋、日主受剋預警與通關藥神）、李涵辰新派斷流月旺衰／沖太歲月，以及五派共識喜忌與有利／留意月份總結，徹底杜絕模型心算流月合剋幻覺。",
    annotations: {
      title: "全年 12 流月定位與五派節奏掃描",
      ...READ_ONLY_ANNOTATIONS,
    },
    inputSchema: {
      type: "object",
      properties: {
        year: {
          type: "integer",
          minimum: 1600,
          maximum: 2200,
          description: "西元流年年份，例如 2026 或 2027",
        },
        day_stem: {
          type: "string",
          enum: ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"],
          description: "日主天干（僅查流月月曆時必填；若提供 birthday / direct_pillars / chart 則自動推算可省略）",
        },
        birthday: {
          type: "string",
          description: "（選填）提供命主出生日期 YYYY-MM-DD 以啟用全年 12 流月五派節奏掃描",
        },
        birth_time: {
          type: "string",
          description: "（選填）出生時間 HH:mm；不知時辰可省略或設 hour_unknown=true",
        },
        hour_unknown: {
          type: "boolean",
          default: false,
          description: "（選填）是否為時辰未知六字模式",
        },
        gender: {
          type: "string",
          enum: ["male", "female"],
          description: "（選填）性別：male 或 female（啟用流月五派掃描時建議提供以定位大運）",
        },
        is_lunar: { type: "boolean", default: false, description: "（選填）是否農曆輸入" },
        is_leap: { type: "boolean", default: false, description: "（選填）農曆閏月" },
        use_true_solar_time: { type: "boolean", default: true, description: "（選填）是否開啟真太陽時" },
        longitude: { type: "number", minimum: -180, maximum: 180, description: "（選填）出生地經度" },
        timezone_id: { type: "string", description: "（選填）IANA 時區 ID" },
        timezone_offset: { type: "number", minimum: -14, maximum: 14, description: "（選填）UTC 時區偏移" },
        direct_pillars: DIRECT_PILLARS_SCHEMA,
        direct_birth_year: { type: "integer", description: "（選填）四柱直排西元出生年" },
        direct_qiyun_year: { type: "integer", description: "（選填）四柱直排起運虛歲" },
        chart: { type: "object", description: "（選填）已排好之完整命盤物件" },
      },
      required: ["year"],
    },
  },
  {
    name: "zhenyi_bazi_judgment",
    description:
      "【真一盲派第一主功判盤＋五派合參歲運重演（v3.0.0 十二大運全週期走勢＋六字模式＋已故年份截止＋前事驗盤＋純台灣正體）】執行完整確定性真一盲派規則判盤與 State Replay，並附帶五大門派完整分析、十二大運全週期走勢（dayunTimeline）、原子證據鏈（verifiedClaims）、三級核校典籍引文（classicalCitations）、認知邊界（epistemicBoundaries）、前事驗盤（historicalCalibration）與 groundingContract 封閉世界防幻覺協議。",
    annotations: {
      title: "真一盲派判盤與五派歲運重演（v3.0.0）",
      ...READ_ONLY_ANNOTATIONS,
    },
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "命主姓名或命例名稱（選填）",
        },
        input_mode: {
          type: "string",
          enum: ["datetime", "pillars"],
          description: "直接排盤判盤模式：datetime（預設）或 pillars（四柱／三柱直排）",
        },
        birthday: {
          type: "string",
          description: "出生日期 YYYY-MM-DD（直接依出生時間判盤時必填）",
        },
        birth_time: {
          type: "string",
          description: "出生時間 HH:mm（不知時辰可省略、填「未知」或設 hour_unknown=true）",
        },
        hour_unknown: {
          type: "boolean",
          default: false,
          description: "是否為時辰未知（六字模式，預設 false）",
        },
        deceased_year: {
          type: "integer",
          minimum: 1600,
          maximum: 2200,
          description: "（選填）已故截止年份，自動截斷大運與流年至該年止",
        },
        gender: {
          type: "string",
          enum: ["male", "female"],
          description: "性別：male（男）或 female（女）",
        },
        is_lunar: {
          type: "boolean",
          default: false,
          description: "是否按農曆輸入（預設 false）",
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
          minimum: -180,
          maximum: 180,
          description:
            "出生地經度（東經為正、西經為負）。未指定非台灣時區時預設 120.45；指定非 Asia/Taipei 時區且開啟真太陽時時必填。",
        },
        birth_region: {
          type: "string",
          description: "出生地展示名稱（選填）",
        },
        timezone_id: {
          type: "string",
          description: "IANA 時區 ID，未指定時預設 Asia/Taipei",
        },
        timezone_offset: {
          type: "number",
          minimum: -14,
          maximum: 14,
          description: "UTC 時區偏移小時數（未提供 timezone_id 時使用）",
        },
        direct_pillars: DIRECT_PILLARS_SCHEMA,
        direct_birth_year: {
          type: "integer",
          description: "四柱直排時選填西元出生年份（1600-2200）",
        },
        direct_qiyun_year: {
          type: "integer",
          description: "四柱直排時選填手動起運虛歲（1-10）",
        },
        direct_qiyun_month: {
          type: "integer",
          description: "四柱直排時選填手動起運補充月份（0-11）",
        },
        now: {
          type: "string",
          description:
            "選填 ISO 8601 時間點（例如 2027-03-05T14:05:00Z），用於指定歲運重演時點；省略則按當前時間",
        },
        chart: {
          type: "object",
          description:
            "（選填向下相容）已存在的完整命盤物件（含 bazi、da_yun）；若已提供出生日期或四柱參數則無需提供此欄",
        },
      },
    },
  },
  {
    name: "zhenyi_bazi_multi_school",
    description:
      "【五大門派綜合批命會診（v3.0.0 五層防幻覺＋十二大運全週期走勢＋雙軌大運＋六字模式＋已故截止年份＋前事驗盤＋純台灣正體）】專為全面深度批命設計，一次詳盡輸出：(1) 本命四柱（或時辰未知六字三柱）・陽曆／農曆支援・十神・藏干・納音・空亡・神煞・真太陽時・盲派與傳統子平精算雙軌起運與十二大運全生命週期五派走勢總覽（timingConsensus.dayunTimeline，支援 deceased_year 截止）、(2) 月令人元司令分野（monthCommander）、《金不換大運》（jinBuHuanDayun）與《三命通會》日時象義（sanMingDayHour）、(3) 五派原子證據鏈（verifiedClaims）與三級核校典籍引文（classicalCitations，完整存於各派欄位與 synthesis.blindCitations，schoolVerdicts 以 ID 參照去重）、(4) 認知邊界（epistemicBoundaries）與前事驗盤校準節點（timingConsensus.historicalCalibration）、(5) groundingContract 封閉世界防幻覺協議。【強制規範】逐派依 verifiedClaims 論述、僅逐字引用回傳原文與但書、六字模式嚴禁猜時柱；如需細看特定流年 12 個流月吉凶，請呼叫 zhenyi_bazi_liuyue 並傳入出生資料。",
    annotations: {
      title: "五大門派綜合批命會診（v3.0.0）",
      ...READ_ONLY_ANNOTATIONS,
    },
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "命主姓名或命例名稱（選填）",
        },
        input_mode: {
          type: "string",
          enum: ["datetime", "pillars"],
          default: "datetime",
          description: "排盤模式：datetime（出生日期時間，預設）或 pillars（四柱干支直排）",
        },
        birthday: {
          type: "string",
          description: "出生日期 YYYY-MM-DD（容錯 YYYY-M-D，日期排盤必填）",
        },
        birth_time: {
          type: "string",
          description: "出生時間 HH:mm（容錯 H:mm 或 HH:mm:ss；不知出生時辰可省略、填「未知」或設 hour_unknown=true 啟用六字模式）",
        },
        hour_unknown: {
          type: "boolean",
          default: false,
          description: "是否為時辰未知（六字模式，預設 false）：僅排年月日三柱六字，不瞎猜時柱",
        },
        deceased_year: {
          type: "integer",
          minimum: 1600,
          maximum: 2200,
          description: "（選填）已故截止年份（1600-2200），自動截斷大運流年並錨定歷史人物復盤時點",
        },
        gender: {
          type: "string",
          enum: ["male", "female"],
          description: "性別：male（男）或 female（女）",
        },
        is_lunar: {
          type: "boolean",
          default: false,
          description: "是否按農曆輸入（預設 false）",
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
          minimum: -180,
          maximum: 180,
          description:
            "出生地經度（東經為正、西經為負）。未指定非台灣時區時預設 120.45；指定非 Asia/Taipei 時區且開啟真太陽時時必填。",
        },
        birth_region: {
          type: "string",
          description: "出生地展示名稱（選填）",
        },
        timezone_id: {
          type: "string",
          description: "IANA 時區 ID，未指定時預設 Asia/Taipei",
        },
        timezone_offset: {
          type: "number",
          minimum: -14,
          maximum: 14,
          description: "UTC 時區偏移小時數（未提供 timezone_id 時使用）",
        },
        direct_pillars: DIRECT_PILLARS_SCHEMA,
        direct_birth_year: {
          type: "integer",
          description: "四柱直排時選填西元出生年份（1600-2200）",
        },
        direct_qiyun_year: {
          type: "integer",
          description: "四柱直排時選填手動起運虛歲（1-10）",
        },
        direct_qiyun_month: {
          type: "integer",
          description: "四柱直排時選填手動起運補充月份（0-11）",
        },
        now: {
          type: "string",
          description:
            "選填 ISO 8601 時間點（例如 2027-03-05T14:05:00Z），用於指定五派歲運聯動評估時點；省略則按當前時間",
        },
        chart: {
          type: "object",
          description: "（選填向下相容）已存在的完整命盤物件",
        },
      },
    },
  },
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeDateString(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  const trimmed = raw.trim();
  const match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
}

function normalizeTimeString(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  const trimmed = raw.trim();
  const match = /^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[1].padStart(2, "0")}:${match[2].padStart(2, "0")}`;
}

function parseBoolDefaultTrue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const s = String(value).trim().toLowerCase();
  if (["false", "0", "no", "n"].includes(s)) return false;
  return true;
}

function parseBoolDefaultFalse(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const s = String(value).trim().toLowerCase();
  return ["true", "1", "yes", "y"].includes(s);
}

function isProvided(value: unknown): boolean {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function buildNormalizedPaipanPayload(input: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = { ...input };

  if (payload.birthday !== undefined) {
    payload.birthday = normalizeDateString(payload.birthday);
  }
  if (payload.birth_time !== undefined) {
    payload.birth_time = normalizeTimeString(payload.birth_time);
  }

  const rawMode = String(payload.input_mode ?? payload.mode ?? "").trim().toLowerCase();
  const hasDirectPillars = isPlainObject(payload.direct_pillars) || isPlainObject(payload.pillars);
  const isPillarsMode =
    rawMode === "pillars" ||
    rawMode === "four-pillars" ||
    rawMode === "sizhu" ||
    (!isProvided(payload.birthday) && hasDirectPillars);

  if (isPillarsMode) {
    payload.input_mode = "pillars";
    return payload;
  }

  // 時辰未知（六字模式）：省略 birth_time、傳「未知」/「unknown」或明確 hour_unknown=true
  const rawBirthTimeStr = String(payload.birth_time ?? "").trim().toLowerCase();
  const isHourUnknown =
    parseBoolDefaultFalse(payload.hour_unknown) ||
    !isProvided(payload.birth_time) ||
    ["未知", "unknown", "none", "null", "n/a", "不詳", "不详"].includes(rawBirthTimeStr);

  if (isHourUnknown) {
    payload.hour_unknown = true;
    payload.use_true_solar_time = false;
    return payload;
  }

  const useTrueSolarTime = parseBoolDefaultTrue(payload.use_true_solar_time);
  const hasLongitude = isProvided(payload.longitude);
  const rawTimezoneId = String(payload.timezone_id ?? payload.birth_timezone_id ?? "").trim();
  const hasTimezoneId = rawTimezoneId.length > 0;
  const rawTimezoneOffset = payload.timezone_offset ?? payload.birth_timezone_offset;
  const hasTimezoneOffset = isProvided(rawTimezoneOffset);

  if (!hasTimezoneId && !hasTimezoneOffset) {
    payload.timezone_id = "Asia/Taipei";
    if (useTrueSolarTime && !hasLongitude) {
      payload.longitude = 120.45;
    }
  } else if (hasTimezoneId && rawTimezoneId.toLowerCase() === "asia/taipei") {
    if (useTrueSolarTime && !hasLongitude) {
      payload.longitude = 120.45;
    }
  } else if (useTrueSolarTime && !hasLongitude) {
    const tzLabel = hasTimezoneId
      ? rawTimezoneId
      : `UTC${Number(rawTimezoneOffset) >= 0 ? "+" : ""}${rawTimezoneOffset}`;
    throw new Error(
      `已指定時區 ${tzLabel}，開啟真太陽時校正時請一併提供出生地經度 longitude（東經為正、西經為負，例如台北 121.56、北京 116.40、東京 139.69、紐約 -74.01），或將 use_true_solar_time 設為 false`
    );
  }

  if (payload.use_true_solar_time === undefined) {
    payload.use_true_solar_time = true;
  }

  return payload;
}

/**
 * 無損 MCP 傳輸最佳化（v3.0.0）：
 * 1. 去除 synthesis.schoolVerdicts 內重複序列化之 classicalCitations / verifiedClaims 副本（改以 citationIds / verifiedClaimIds 參照），
 *    完整原文與證據鏈 100% 保留於各派節點（tiaohou / geju / wangshuai / xinpai_wuxing 與 synthesis.blindCitations / blindVerifiedClaims），零資訊損失且大幅降低回應體積。
 * 2. 全欄位統一轉換為純台灣正體中文（deepToTraditional），避免 Gemini 連接器輸出混雜簡體字。
 */
function prepareMultiSchoolForMcp(ms: any): any {
  if (!ms || typeof ms !== "object") return ms;
  const cloned = deepToTraditional(ms);
  if (cloned?.synthesis && Array.isArray(cloned.synthesis.schoolVerdicts)) {
    cloned.synthesis.schoolVerdicts = cloned.synthesis.schoolVerdicts.map((v: any) => {
      const { classicalCitations, verifiedClaims, ...rest } = v;
      return {
        ...rest,
        citationIds: Array.isArray(classicalCitations)
          ? classicalCitations.map((c: any) => c.citationId)
          : [],
        verifiedClaimIds: Array.isArray(verifiedClaims)
          ? verifiedClaims.map((cl: any) => cl.claimId)
          : [],
      };
    });
  }
  return cloned;
}

function executePaipan(input: Record<string, unknown>) {
  const payload = buildNormalizedPaipanPayload(input);
  const out = computePaipan(payload);
  if (!out || !out.ok) {
    throw new Error(out?.message || "排盤計算失敗，請檢查出生日期、時間與經度參數");
  }
  if (out.data?.multi_school_analysis) {
    out.data = {
      ...out.data,
      multi_school_analysis: prepareMultiSchoolForMcp(out.data.multi_school_analysis),
    };
  }
  return out;
}

function executeLiuyue(input: Record<string, unknown>) {
  const year = Number(input?.year);
  if (!Number.isInteger(year) || year < 1600 || year > 2200) {
    throw new Error("流年年份應在 1600—2200 之間");
  }

  const candidateChart = (input?.chart ?? input?.data) as Record<string, unknown> | undefined;
  const hasExplicitChart = isPlainObject(candidateChart) && Boolean(candidateChart.bazi);
  const hasBirthInput =
    isProvided(input?.birthday) ||
    isPlainObject(input?.direct_pillars) ||
    isPlainObject(input?.pillars);

  let chart: any = null;
  let dayStem = String(input?.day_stem ?? input?.dayStem ?? "").trim();

  if (hasExplicitChart) {
    chart = candidateChart;
    if (!dayStem) {
      dayStem = String(
        (chart.day_master as any)?.stem ?? (chart.bazi as any)?.day_pillar?.heavenly_stem ?? ""
      ).trim();
    }
    if (!chart.multi_school_analysis) {
      const multiEngine = new MultiSchoolJudgmentEngine();
      chart = {
        ...chart,
        multi_school_analysis: multiEngine.analyze(chart, { now: `${year}-06-15T12:00:00.000Z` }),
      };
    }
  } else if (hasBirthInput) {
    const paipanPayload = buildNormalizedPaipanPayload({
      ...input,
      gender: isProvided(input?.gender) ? input.gender : "male",
      now: `${year}-06-15T12:00:00.000Z`,
    });
    const out = computePaipan(paipanPayload);
    if (!out || !out.ok) {
      throw new Error(out?.message || "流月五派掃描排盤失敗，請檢查出生資料或四柱參數");
    }
    chart = out.data;
    if (!dayStem) {
      dayStem = String(chart.day_master?.stem ?? chart.bazi?.day_pillar?.heavenly_stem ?? "").trim();
    }
  }

  if (!"甲乙丙丁戊己庚辛壬癸".includes(dayStem) || dayStem.length !== 1) {
    throw new Error("缺少有效日主天干（請提供 day_stem，或提供 birthday / direct_pillars / chart 以自動推算並啟用 12 流月五派掃描）");
  }

  const adapter = new LocalChartAdapter();
  const months = adapter.buildFlowMonths(year, dayStem);

  if (chart) {
    const scan = deepToTraditional(analyzeAnnualLiuYue(chart, year, months));
    return {
      ok: true,
      data: {
        year,
        day_stem: dayStem,
        months,
        multi_school_liuyue_scan: scan,
        rule: "十二節令切換 · 五虎遁月干 · 全年 12 流月五派合剋／新派旺衰確定性掃描（v3.0.0）",
      },
    };
  }

  return {
    ok: true,
    data: {
      year,
      months,
      rule: "十二节令切换 · 五虎遁月干 · 流月只作月份定位",
    },
  };
}

function executeJudgment(input: Record<string, unknown>) {
  const candidateChart = (input?.chart ?? input?.data ?? input) as Record<string, unknown>;
  const hasExplicitChart = isPlainObject(candidateChart) && Boolean(candidateChart.bazi);

  if (!hasExplicitChart) {
    const hasBirthInput =
      isProvided(input?.birthday) ||
      isPlainObject(input?.direct_pillars) ||
      isPlainObject(input?.pillars);
    if (!hasBirthInput) {
      throw new Error(
        "缺少有效命盤數據：請提供出生日期時間（birthday、birth_time、gender）、四柱（direct_pillars、gender）或完整 chart 物件"
      );
    }
    const paipanOut = executePaipan(input);
    const chart = paipanOut.data;
    return {
      ok: true,
      data: chart.blind_judgment,
      multi_school_analysis: chart.multi_school_analysis,
      chart_meta: {
        input_mode: chart.input_mode,
        gender: chart.gender ?? null,
        gender_label: chart.gender_label ?? null,
        dayun_direction: chart.dayun_direction ?? null,
        dayun_direction_forward: typeof chart.dayun_direction_forward === "boolean" ? chart.dayun_direction_forward : null,
        dayun_direction_basis: chart.dayun_direction_basis ?? null,
        hour_unknown: Boolean(chart.hour_unknown),
        deceased_year: chart.deceased_year ?? null,
        bazi: chart.bazi,
        day_master: chart.day_master,
        true_solar_time: chart.true_solar_time,
        civil_time: chart.civil_time,
        solar_time_description: chart.solar_time_description,
        qiyun: chart.qiyun,
        jiaoyun_desc: chart.jiaoyun?.desc ?? "",
      },
    };
  }

  const engine = new BlindJudgmentEngine();
  const multiEngine = new MultiSchoolJudgmentEngine();
  const nowRaw = input?.now ?? input?.at ?? null;
  const options: { now?: string } = {};

  if (isProvided(nowRaw)) {
    const dt = new Date(String(nowRaw));
    if (Number.isNaN(dt.getTime())) {
      throw new Error("歲運定位時間格式無效，請使用 ISO 8601 格式");
    }
    options.now = dt.toISOString();
  }

  const blindResult = engine.analyze(candidateChart, options);
  const chartWithBlind = { ...candidateChart, blind_judgment: blindResult };
  return {
    ok: true,
    data: blindResult,
    multi_school_analysis: prepareMultiSchoolForMcp(multiEngine.analyze(chartWithBlind, options)),
  };
}

function executeMultiSchool(input: Record<string, unknown>) {
  const candidateChart = (input?.chart ?? input?.data ?? input) as Record<string, unknown>;
  const hasExplicitChart = isPlainObject(candidateChart) && Boolean(candidateChart.bazi);

  let chart: any;
  let nowIso: string | undefined;
  const nowRaw = input?.now ?? input?.at ?? null;
  if (isProvided(nowRaw)) {
    const dt = new Date(String(nowRaw));
    if (Number.isNaN(dt.getTime())) {
      throw new Error("歲運定位時間格式無效，請使用 ISO 8601 格式");
    }
    nowIso = dt.toISOString();
  }

  if (!hasExplicitChart) {
    const hasBirthInput =
      isProvided(input?.birthday) ||
      isPlainObject(input?.direct_pillars) ||
      isPlainObject(input?.pillars);
    if (!hasBirthInput) {
      throw new Error(
        "缺少有效命盤數據：請提供出生日期時間（birthday、birth_time、gender）、四柱（direct_pillars、gender）或完整 chart 物件"
      );
    }
    chart = executePaipan(input).data;
  } else {
    const blindEngine = new BlindJudgmentEngine();
    const multiEngine = new MultiSchoolJudgmentEngine();
    const blindResult = blindEngine.analyze(candidateChart, nowIso ? { now: nowIso } : {});
    chart = {
      ...candidateChart,
      blind_judgment: blindResult,
    };
    chart.multi_school_analysis = prepareMultiSchoolForMcp(
      multiEngine.analyze(chart, nowIso ? { now: nowIso } : {})
    );
  }

  return {
    ok: true,
    data: {
      chart_profile: {
        input_mode: chart.input_mode,
        gender: chart.gender ?? null,
        gender_label: chart.gender_label ?? null,
        dayun_direction: chart.dayun_direction ?? null,
        dayun_direction_forward: typeof chart.dayun_direction_forward === "boolean" ? chart.dayun_direction_forward : null,
        dayun_direction_basis: chart.dayun_direction_basis ?? null,
        hour_unknown: Boolean(chart.hour_unknown),
        deceased_year: chart.deceased_year ?? null,
        solar_date: chart.solar_date,
        lunar: chart.lunar,
        animal: chart.animal,
        true_solar_time: chart.true_solar_time,
        civil_time: chart.civil_time,
        solar_time_description: chart.solar_time_description,
        bazi: chart.bazi,
        day_master: chart.day_master,
        shi_shen: chart.shi_shen,
        hidden_stems: chart.hidden_stems,
        five_elements: chart.five_elements,
        wu_xing_score: chart.wu_xing_score,
        wu_xing_proportion:
          chart.wu_xing_proportion ??
          chart.multi_school_analysis?.wangshuai?.quantitative?.wuxingProportions ??
          null,
        day_master_strength: chart.day_master_strength,
        nayin: chart.nayin,
        kong_wang: chart.kong_wang,
        zi_zuo: chart.zi_zuo,
        xing_yun: chart.xing_yun,
        taiyuan: chart.taiyuan,
        minggong: chart.minggong,
        shenggong: chart.shenggong,
        taixi: chart.taixi,
        jieqi: chart.jieqi,
        qiyun: chart.qiyun,
        jiaoyun: chart.jiaoyun ? {
          year: chart.jiaoyun.year,
          month: chart.jiaoyun.month,
          day: chart.jiaoyun.day,
          desc: chart.jiaoyun.desc,
          rule: chart.jiaoyun.rule,
          first_event: chart.jiaoyun.first_event,
        } : null,
        shen_sha: chart.shen_sha,
        shen_sha_full: chart.shen_sha_full,
        da_yun_overview: Array.isArray(chart.da_yun)
          ? chart.da_yun.map((dy: any) => ({
              index: dy.index,
              pillar: dy.pillar,
              start_age: dy.start_age,
              end_age: dy.end_age,
              start_year: dy.start_year,
              stem_shi_shen: dy.stem_shi_shen,
              branch_shi_shen: dy.branch_shi_shen,
              nayin: dy.nayin,
              shen_sha: dy.shen_sha,
            }))
          : [],
      },
      blind_judgment: chart.blind_judgment,
      multi_school_analysis: chart.multi_school_analysis,
    },
  };
}

async function readJsonBody(request: Request, maxBytes = MAX_REQUEST_BYTES): Promise<unknown> {
  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new PayloadTooLargeError(maxBytes);
    }
  }

  if (!request.body) {
    throw new InvalidJsonError();
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        // Ignore cancel errors on already-aborted streams
      }
      throw new PayloadTooLargeError(maxBytes);
    }
    chunks.push(value);
  }

  if (totalBytes === 0) {
    throw new InvalidJsonError();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const rawText = new TextDecoder().decode(merged);
  try {
    return JSON.parse(rawText);
  } catch {
    throw new InvalidJsonError();
  }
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

function makeRpcOk(id: string | number | null, result: unknown): JsonRpcResponseBody {
  return {
    jsonrpc: "2.0",
    id,
    result,
  };
}

function makeRpcErr(id: string | number | null, code: number, message: string): JsonRpcResponseBody {
  return {
    jsonrpc: "2.0",
    id,
    error: { code, message },
  };
}

function negotiateProtocolVersion(requested: unknown): string {
  if (typeof requested === "string") {
    const found = (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).find((v) => v === requested);
    if (found) return found;
  }
  return DEFAULT_PROTOCOL_VERSION;
}

function logStructured(level: "info" | "error", payload: Record<string, unknown>): void {
  const line = JSON.stringify({
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    ...payload,
  });
  if (level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}

function handleSingleRpc(rawItem: unknown): { response: JsonRpcResponseBody | null; rpcMethod: string; toolName?: string } {
  if (!isPlainObject(rawItem)) {
    return {
      response: makeRpcErr(null, -32600, "Invalid Request: expected JSON-RPC 2.0 object"),
      rpcMethod: "invalid",
    };
  }

  const jsonrpc = rawItem.jsonrpc;
  const method = rawItem.method;
  const hasId = Object.prototype.hasOwnProperty.call(rawItem, "id") && rawItem.id !== undefined;
  const rawId = rawItem.id;
  const validId =
    !hasId || rawId === null || typeof rawId === "string" || typeof rawId === "number";

  if (jsonrpc !== "2.0" || typeof method !== "string" || method.length === 0 || !validId) {
    return {
      response: makeRpcErr(
        validId && hasId ? (rawId as string | number | null) : null,
        -32600,
        "Invalid Request: malformed JSON-RPC 2.0 message"
      ),
      rpcMethod: typeof method === "string" ? method : "invalid",
    };
  }

  const req = rawItem as unknown as JsonRpcRequest;
  const params = isPlainObject(req.params) ? req.params : {};

  // JSON-RPC Notification (no id, or null id on notifications/*) -> no response body
  if (!hasId || (rawId === null && method.startsWith("notifications/"))) {
    return { response: null, rpcMethod: method };
  }

  const id = rawId as string | number | null;

  if (method === "initialize") {
    const protocolVersion = negotiateProtocolVersion(params.protocolVersion);
    return {
      rpcMethod: method,
      response: makeRpcOk(id, {
        protocolVersion,
        capabilities: {
          tools: {
            listChanged: false,
          },
        },
        serverInfo: {
          name: SERVICE_NAME,
          version: SERVICE_VERSION,
        },
      }),
    };
  }

  if (method === "ping") {
    return { rpcMethod: method, response: makeRpcOk(id, {}) };
  }

  if (method === "tools/list") {
    return { rpcMethod: method, response: makeRpcOk(id, { tools: TOOLS }) };
  }

  if (method === "tools/call") {
    const toolName = typeof params.name === "string" ? params.name : "";
    const toolArgs = isPlainObject(params.arguments) ? params.arguments : {};

    if (!toolName) {
      return {
        rpcMethod: method,
        toolName,
        response: makeRpcErr(id, -32602, "Invalid params: missing tool name"),
      };
    }

    try {
      let resultObj: unknown;
      if (toolName === "zhenyi_bazi_paipan") {
        resultObj = executePaipan(toolArgs);
      } else if (toolName === "zhenyi_bazi_liuyue") {
        resultObj = executeLiuyue(toolArgs);
      } else if (toolName === "zhenyi_bazi_judgment") {
        resultObj = executeJudgment(toolArgs);
      } else if (toolName === "zhenyi_bazi_multi_school") {
        resultObj = executeMultiSchool(toolArgs);
      } else {
        throw new UnknownToolError(toolName);
      }

      // 緊湊 JSON 序列化：完整保留 100% 詳盡排盤與判盤欄位，同時消除近半空白膨脹
      return {
        rpcMethod: method,
        toolName,
        response: makeRpcOk(id, {
          content: [{ type: "text", text: JSON.stringify(resultObj) }],
          isError: false,
        }),
      };
    } catch (err) {
      if (err instanceof UnknownToolError) {
        return {
          rpcMethod: method,
          toolName,
          response: makeRpcErr(id, -32602, err.message),
        };
      }
      const message = err instanceof Error ? err.message : String(err);
      logStructured("error", {
        event: "mcp_tool_error",
        tool: toolName,
        error: message,
      });
      return {
        rpcMethod: method,
        toolName,
        response: makeRpcOk(id, {
          content: [{ type: "text", text: `執行真一八字工具失敗: ${message}` }],
          isError: true,
        }),
      };
    }
  }

  return {
    rpcMethod: method,
    response: makeRpcErr(id, -32601, `Method not found: ${method}`),
  };
}

export default {
  async fetch(request: Request, _env: Env): Promise<Response> {
    const startedAt = Date.now();
    let pathname = "/";

    try {
      const url = new URL(request.url);
      pathname = url.pathname.replace(/\/+$/, "") || "/";

      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      // 1. 健康檢查端點
      if (pathname === "/healthz" || pathname === "/") {
        return jsonResponse({
          status: "ok",
          service: SERVICE_NAME,
          version: `${SERVICE_VERSION}-standalone`,
          transport: "streamable-http-jsonrpc",
          protocolVersions: SUPPORTED_PROTOCOL_VERSIONS,
          mcpEndpoint: `${url.origin}/mcp`,
          schools: [
            "真一盲派八字",
            "调候派（穷通派）",
            "传统格局派（书房派／子平派）",
            "旺衰平衡派（强弱派）",
            "现代新派／五行派",
          ],
          tools: TOOLS.map((t) => t.name),
        });
      }

      // 2. 原生 REST API 相容端點 (/api/paipan, /api/liuyue, /api/judgment, /api/multi-school, /api.php)
      if (
        pathname === "/api/paipan" ||
        pathname === "/api.php" ||
        pathname === "/api/liuyue" ||
        pathname === "/api/judgment" ||
        pathname === "/api/multi-school"
      ) {
        if (request.method !== "POST") {
          return jsonResponse({ ok: false, message: "仅支持 POST 请求" }, 405);
        }

        let rawBody: unknown;
        try {
          rawBody = await readJsonBody(request);
        } catch (err) {
          if (err instanceof PayloadTooLargeError) {
            return jsonResponse({ ok: false, message: err.message }, 413);
          }
          return jsonResponse({ ok: false, message: "请求数据格式无效" }, 400);
        }

        if (!isPlainObject(rawBody)) {
          return jsonResponse({ ok: false, message: "请求数据格式无效" }, 400);
        }

        try {
          let resp: Response;
          if (pathname === "/api/liuyue") {
            resp = jsonResponse(executeLiuyue(rawBody), 200);
          } else if (pathname === "/api/judgment") {
            resp = jsonResponse(executeJudgment(rawBody), 200);
          } else if (pathname === "/api/multi-school") {
            resp = jsonResponse(executeMultiSchool(rawBody), 200);
          } else {
            const out = computePaipan(rawBody);
            resp = jsonResponse(out, out?.ok ? 200 : 422);
          }
          logStructured("info", {
            event: "rest_request",
            method: request.method,
            path: pathname,
            status: resp.status,
            durationMs: Date.now() - startedAt,
          });
          return resp;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          logStructured("error", {
            event: "rest_error",
            method: request.method,
            path: pathname,
            error: message,
            durationMs: Date.now() - startedAt,
          });
          return jsonResponse({ ok: false, message }, 422);
        }
      }

      // 3. Streamable HTTP MCP 主端點 (/mcp)
      if (pathname === "/mcp") {
        if (request.method === "GET") {
          return new Response("Method Not Allowed: use POST /mcp for Streamable HTTP MCP", {
            status: 405,
            headers: {
              Allow: "POST, DELETE, OPTIONS",
              "Cache-Control": "no-store",
              ...CORS_HEADERS,
            },
          });
        }

        if (request.method === "DELETE") {
          return new Response(null, {
            status: 204,
            headers: {
              "Cache-Control": "no-store",
              ...CORS_HEADERS,
            },
          });
        }

        if (request.method !== "POST") {
          return new Response("Method Not Allowed", {
            status: 405,
            headers: {
              Allow: "POST, DELETE, OPTIONS",
              "Cache-Control": "no-store",
              ...CORS_HEADERS,
            },
          });
        }

        let parsed: unknown;
        try {
          parsed = await readJsonBody(request);
        } catch (err) {
          if (err instanceof PayloadTooLargeError) {
            return jsonResponse(makeRpcErr(null, -32600, err.message), 413);
          }
          return jsonResponse(makeRpcErr(null, -32700, "Parse error: Invalid JSON"), 400);
        }

        // JSON-RPC Batch 支援（相容 MCP 2025-03-26）
        if (Array.isArray(parsed)) {
          if (parsed.length === 0) {
            return jsonResponse(makeRpcErr(null, -32600, "Invalid Request: empty batch"), 400);
          }
          if (parsed.length > MAX_BATCH_SIZE) {
            return jsonResponse(
              makeRpcErr(null, -32600, `Invalid Request: batch size exceeds ${MAX_BATCH_SIZE}`),
              400
            );
          }
          const responses: JsonRpcResponseBody[] = [];
          const methods: string[] = [];
          for (const item of parsed) {
            const { response, rpcMethod } = handleSingleRpc(item);
            methods.push(rpcMethod);
            if (response !== null) responses.push(response);
          }
          const status = responses.length === 0 ? 202 : 200;
          logStructured("info", {
            event: "mcp_batch",
            path: pathname,
            batchSize: parsed.length,
            methods,
            status,
            durationMs: Date.now() - startedAt,
          });
          if (responses.length === 0) {
            return new Response(null, {
              status: 202,
              headers: { "Cache-Control": "no-store", ...CORS_HEADERS },
            });
          }
          return jsonResponse(responses, 200);
        }

        const { response, rpcMethod, toolName } = handleSingleRpc(parsed);
        const status =
          response === null
            ? 202
            : response.error?.code === -32600
              ? 400
              : 200;

        logStructured("info", {
          event: "mcp_request",
          path: pathname,
          rpcMethod,
          ...(toolName ? { tool: toolName } : {}),
          status,
          durationMs: Date.now() - startedAt,
        });

        if (response === null) {
          return new Response(null, {
            status: 202,
            headers: { "Cache-Control": "no-store", ...CORS_HEADERS },
          });
        }
        return jsonResponse(response, status);
      }

      if (pathname === "/sse") {
        return jsonResponse(
          {
            error: "Legacy SSE endpoint is not enabled. Use Streamable HTTP via POST /mcp.",
            mcpEndpoint: `${url.origin}/mcp`,
          },
          404
        );
      }

      return jsonResponse(
        {
          error: "Not Found. Use POST /mcp for Streamable HTTP MCP endpoint.",
          mcpEndpoint: `${url.origin}/mcp`,
        },
        404
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logStructured("error", {
        event: "unhandled_exception",
        method: request.method,
        path: pathname,
        error: message,
        durationMs: Date.now() - startedAt,
      });
      if (pathname === "/mcp") {
        return jsonResponse(makeRpcErr(null, -32603, "Internal server error"), 500);
      }
      return jsonResponse({ ok: false, message: "Internal server error" }, 500);
    }
  },
};
