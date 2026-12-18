import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_BASE = (process.env.RAKUSHOKU_API_URL || "http://localhost:3000").replace(/\/$/, "");
const server = new McpServer({
  name: "rakushoku-restaurant-finder",
  version: "3.1.0"
});

async function getJson(path) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { signal: AbortSignal.timeout(55000) });
  } catch (error) {
    throw new Error(`楽食 API に接続できません。先に npm start でアプリを起動してください (${API_BASE})`);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `API error: ${response.status}`);
  return data;
}

server.registerTool(
  "search_restaurants",
  {
    title: "近くのレストランを検索",
    description: "緯度・経度の近くにあるレストラン、ラーメン、寿司、カレー、焼肉、カフェなどをOpenStreetMapデータから検索します。",
    inputSchema: {
      latitude: z.number().min(-90).max(90).describe("緯度"),
      longitude: z.number().min(-180).max(180).describe("経度"),
      category: z.enum(["all", "ramen", "sushi", "curry", "yakiniku", "cafe", "fast_food"]).optional().default("all"),
      radius: z.number().int().min(500).max(5000).optional().default(2000)
    }
  },
  async ({ latitude, longitude, category, radius }) => {
    const qs = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), category, radius: String(radius) });
    const data = await getJson(`/api/restaurants?${qs}`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

server.registerTool(
  "get_weather",
  {
    title: "現在の天気を取得",
    description: "指定した緯度・経度の現在の気温、体感温度、天気コードをOpen-Meteoから取得します。",
    inputSchema: {
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180)
    }
  },
  async ({ latitude, longitude }) => {
    const qs = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) });
    const data = await getJson(`/api/weather?${qs}`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

server.registerTool(
  "geocode_place",
  {
    title: "場所を座標に変換",
    description: "日本国内の地名や住所を検索し、緯度・経度を返します。",
    inputSchema: { query: z.string().min(2).max(120).describe("地名または住所") }
  },
  async ({ query }) => {
    const qs = new URLSearchParams({ q: query });
    const data = await getJson(`/api/geocode?${qs}`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

server.registerTool(
  "get_rakushoku_status",
  {
    title: "楽食サーバー状態",
    description: "楽食 API の稼働状態とOverpassサーバーの設定状態を確認します。",
    inputSchema: {}
  },
  async () => {
    const [health, providers] = await Promise.all([
      getJson("/api/health"), getJson("/api/overpass/servers")
    ]);
    return { content: [{ type: "text", text: JSON.stringify({ health, providers }, null, 2) }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
