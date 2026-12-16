import { createHash, randomBytes } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { InventorySession } from "../models/InventorySession";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const inventoryRoles = ["admin", "it", "hr", "office"] as const;
export type InventoryRole = (typeof inventoryRoles)[number];

export type InventoryAuthenticatedRequest = Request & {
  inventoryUsername?: string;
  inventoryRole?: InventoryRole;
  inventoryOnly?: boolean;
};

export const isOfficeRole = (req: Request) => (req as InventoryAuthenticatedRequest).inventoryRole === "office";

export const getInventorySessionToken = (req: Request) => {
  const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (bearer) return bearer;
  return req.headers.cookie?.split(";").map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith("inventory_session="))?.slice("inventory_session=".length);
};

export const requireInventorySession: RequestHandler = async (req, res, next) => {
  const token = getInventorySessionToken(req);
  if (!token) return res.status(401).json({ success: false, error: "Sign in to continue." });

  try {
    const session = await InventorySession.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    }).lean();
    if (!session) return res.status(401).json({ success: false, error: "Your session has expired. Sign in again." });
    const inventoryRequest = req as InventoryAuthenticatedRequest;
    inventoryRequest.inventoryUsername = session.username;
    inventoryRequest.inventoryRole = session.role;
    inventoryRequest.inventoryOnly = session.inventoryOnly;
    next();
  } catch {
    res.status(500).json({ success: false, error: "Could not verify your session." });
  }
};

export const requireInventoryAdmin: RequestHandler = (req, res, next) => {
  if ((req as InventoryAuthenticatedRequest).inventoryRole !== "admin") {
    return res.status(403).json({ success: false, error: "Only admins can manage users." });
  }
  next();
};

export const requireInventoryUserManager: RequestHandler = (req, res, next) => {
  if (!["admin", "it"].includes((req as InventoryAuthenticatedRequest).inventoryRole || "")) {
    return res.status(403).json({ success: false, error: "Only admins and IT can manage users." });
  }
  next();
};

export const createInventorySession = async (username: string, role: InventoryRole, inventoryOnly = false) => {
  const token = randomBytes(32).toString("hex");
  await InventorySession.create({
    tokenHash: hashToken(token),
    username,
    role,
    inventoryOnly,
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
  });
  return token;
};

export const revokeInventorySession = async (token: string) => {
  await InventorySession.deleteOne({ tokenHash: hashToken(token) });
};
