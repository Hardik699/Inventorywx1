import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { PCMonitor } from "../models/PCMonitor";
import { PCMonitorAgentKey } from "../models/PCMonitorAgentKey";
import { PCMonitorHistory } from "../models/PCMonitorHistory";
import { requireInventorySession, type InventoryAuthenticatedRequest } from "../middleware/inventoryAuth";

const router = Router();
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const heartbeatSchema = z.object({
  pcId: z.string().regex(/^PC-\d{1,3}$/).transform((value) => value.toUpperCase()),
  hostname: z.string().max(255).default(""),
  ip: z.string().max(64).default(""),
  user: z.string().max(255).default(""),
  os: z.string().max(255).default(""),
  cpu: z.number().min(0).max(100).default(0),
  ramUsed: z.number().min(0).default(0),
  ramTotal: z.number().min(0).default(0),
  diskFree: z.number().min(0).default(0),
  diskTotal: z.number().min(0).default(0),
  uptimeH: z.number().min(0).default(0),
  appsToday: z.record(z.number().min(0)).default({}),
  netSentMB: z.number().min(0).default(0),
  netRecvMB: z.number().min(0).default(0),
  activeSec: z.number().int().min(0).default(0),
  idleSec: z.number().int().min(0).default(0),
  date: z.string().regex(datePattern).optional(),
});

const requireMonitorViewer: RequestHandler = (req, res, next) => {
  const role = (req as InventoryAuthenticatedRequest).inventoryRole;
  if (role !== "admin" && role !== "it") return res.status(403).json({ success: false, error: "Only Admin and IT can view PC monitoring." });
  next();
};

const heartbeat: RequestHandler = async (req, res) => {
  const parsed = heartbeatSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid PC heartbeat data." });

  const body = parsed.data;
  const supplied = req.get("x-token") || "";
  const key = await PCMonitorAgentKey.findOne({ pcId: body.pcId }).lean();
  const expected = key?.tokenHash || process.env.PC_MONITOR_AGENT_TOKEN;
  if (!expected) return res.status(401).json({ success: false, error: "No agent is enrolled for this PC." });
  const expectedBuffer = Buffer.from(key ? expected : createHash("sha256").update(expected).digest("hex"));
  const suppliedBuffer = Buffer.from(key ? createHash("sha256").update(supplied).digest("hex") : supplied);
  if (expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    return res.status(401).json({ success: false, error: "Invalid agent token." });
  }
  const now = new Date();
  const date = body.date || now.toISOString().slice(0, 10);
  try {
    await Promise.all([
      PCMonitor.findOneAndUpdate(
        { pcId: body.pcId },
        {
          $set: {
            pcId: body.pcId,
            hostname: body.hostname,
            ip: body.ip,
            user: body.user,
            os: body.os,
            cpu: body.cpu,
            ramUsed: body.ramUsed,
            ramTotal: body.ramTotal,
            diskFree: body.diskFree,
            diskTotal: body.diskTotal,
            uptimeHours: body.uptimeH,
            appsToday: body.appsToday,
            netSentMB: body.netSentMB,
            netRecvMB: body.netRecvMB,
            activeSec: body.activeSec,
            idleSec: body.idleSec,
            lastSeen: now,
          },
        },
        { upsert: true, new: true, runValidators: true },
      ),
      PCMonitorHistory.findOneAndUpdate(
        { pcId: body.pcId, date },
        {
          $set: {
            pcId: body.pcId,
            date,
            hostname: body.hostname,
            user: body.user,
            activeSec: body.activeSec,
            idleSec: body.idleSec,
            apps: body.appsToday,
            netSentMB: body.netSentMB,
            netRecvMB: body.netRecvMB,
          },
        },
        { upsert: true, new: true, runValidators: true },
      ),
    ]);
    res.json({ success: true, receivedAt: now.toISOString() });
  } catch {
    res.status(500).json({ success: false, error: "Could not save PC heartbeat." });
  }
};

const generateSetupCommand: RequestHandler = async (req, res) => {
  const parsed = z.object({
    pcId: z.string().regex(/^PC-(0[1-9]|1[0-9]|2[0-4])$/),
    baseUrl: z.string().url(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Choose a valid PC and server address." });

  let baseUrl: URL;
  try {
    baseUrl = new URL(parsed.data.baseUrl);
  } catch {
    return res.status(400).json({ success: false, error: "Invalid server address." });
  }
  const requestOrigin = req.get("origin");
  if (baseUrl.origin !== requestOrigin || baseUrl.username || baseUrl.password || baseUrl.pathname !== "/" || baseUrl.search || baseUrl.hash) {
    return res.status(400).json({ success: false, error: "Server address must match this app." });
  }
  if (baseUrl.protocol !== "https:" && !["localhost", "127.0.0.1", "::1"].includes(baseUrl.hostname)) {
    return res.status(400).json({ success: false, error: "PC Monitor setup requires HTTPS." });
  }

  const token = randomBytes(32).toString("hex");
  try {
    await PCMonitorAgentKey.findOneAndUpdate(
      { pcId: parsed.data.pcId },
      { $set: { pcId: parsed.data.pcId, tokenHash: createHash("sha256").update(token).digest("hex") } },
      { upsert: true, new: true, runValidators: true },
    );
    const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
    const scriptUrl = new URL("/pc-monitor-agent.ps1", baseUrl).toString();
    const bootstrap = `$ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $script=Join-Path $env:TEMP 'pc-monitor-agent.ps1'; Invoke-WebRequest -UseBasicParsing -Uri ${quote(scriptUrl)} -OutFile $script; & $script -Install -ApiBase ${quote(baseUrl.origin)} -PcId ${quote(parsed.data.pcId)} -Token ${quote(token)}`;
    const encodedBootstrap = Buffer.from(bootstrap, "utf16le").toString("base64");
    const command = `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodedBootstrap}`;
    res.json({ success: true, data: { pcId: parsed.data.pcId, command } });
  } catch {
    res.status(500).json({ success: false, error: "Could not create the PC setup command." });
  }
};

const listPcs: RequestHandler = async (_req, res) => {
  try {
    const records = await PCMonitor.find().lean();
    const byId = new Map(records.map((record) => [record.pcId, record]));
    const offlineAfterMs = Number(process.env.PC_MONITOR_OFFLINE_AFTER_MIN || 11) * 60_000;
    const pcs = Array.from({ length: 24 }, (_, index) => {
      const pcId = `PC-${String(index + 1).padStart(2, "0")}`;
      const record = byId.get(pcId);
      return record
        ? { ...record, online: Date.now() - new Date(record.lastSeen).getTime() < offlineAfterMs, never: false }
        : { pcId, online: false, never: true };
    });
    res.json({
      success: true,
      data: {
        pcs,
        offlineAfterMinutes: offlineAfterMs / 60_000,
        officeStart: process.env.PC_MONITOR_OFFICE_START || "09:30",
        officeEnd: process.env.PC_MONITOR_OFFICE_END || "18:30",
        agentConfigured: Boolean(process.env.PC_MONITOR_AGENT_TOKEN) || Boolean(await PCMonitorAgentKey.exists()),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: "Could not load PC status." });
  }
};

const report: RequestHandler = async (req, res) => {
  const from = typeof req.query.from === "string" ? req.query.from : "";
  const to = typeof req.query.to === "string" ? req.query.to : "";
  const pcId = typeof req.query.pcId === "string" ? req.query.pcId.toUpperCase() : "";
  if ((from && !datePattern.test(from)) || (to && !datePattern.test(to)) || (pcId && !/^PC-\d{1,3}$/.test(pcId))) {
    return res.status(400).json({ success: false, error: "Invalid report filters." });
  }
  const today = new Date().toISOString().slice(0, 10);
  const fromDate = from || new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
  const toDate = to || today;
  if (fromDate > toDate) return res.status(400).json({ success: false, error: "Start date must not be after end date." });

  try {
    const filter: Record<string, unknown> = { date: { $gte: fromDate, $lte: toDate } };
    if (pcId) filter.pcId = pcId;
    const rows = await PCMonitorHistory.find(filter).sort({ date: -1, pcId: 1 }).lean();
    const pcList = await PCMonitor.distinct("pcId");
    res.json({ success: true, data: { from: fromDate, to: toDate, pcList, rows } });
  } catch {
    res.status(500).json({ success: false, error: "Could not load PC activity report." });
  }
};

const history: RequestHandler = async (req, res) => {
  const pcId = req.params.pcId.toUpperCase();
  if (!/^PC-\d{1,3}$/.test(pcId)) return res.status(400).json({ success: false, error: "Invalid PC ID." });
  try {
    const rows = await PCMonitorHistory.find({ pcId }).sort({ date: -1 }).limit(60).lean();
    res.json({ success: true, data: rows });
  } catch {
    res.status(500).json({ success: false, error: "Could not load PC history." });
  }
};

router.post("/heartbeat", heartbeat);
router.use(requireInventorySession, requireMonitorViewer);
router.get("/pcs", listPcs);
router.get("/report", report);
router.get("/history/:pcId", history);
router.post("/setup-command", generateSetupCommand);

export { router as pcMonitorRouter };
