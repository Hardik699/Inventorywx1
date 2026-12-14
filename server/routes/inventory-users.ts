import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { InventoryUser } from "../models/InventoryUser";
import { User } from "../models/User";
import { InventoryCounter } from "../models/InventoryCounter";
import { requireInventoryUserManager, requireInventorySession } from "../middleware/inventoryAuth";

const scrypt = promisify(scryptCallback);
const router = Router();
const createSchema = z.object({
  userId: z.string().regex(/^INV-\d{4,}$/),
  name: z.string().trim().min(1).max(100),
  username: z.string().trim().min(1).max(50),
  password: z.string().min(8).max(128),
  description: z.string().trim().max(500).default(""),
  role: z.enum(["admin", "office"]),
});

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${hash.toString("hex")}`;
}

export async function verifyInventoryPassword(password: string, stored: string) {
  const [salt, hashHex] = stored.split(":");
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function nextInventoryUserId() {
  const counter = await InventoryCounter.findOneAndUpdate(
    { key: "inventory-user" },
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `INV-${String(counter.sequence).padStart(4, "0")}`;
}

const list: RequestHandler = async (_req, res) => {
  try {
    const users = await InventoryUser.find({}, { passwordHash: 0 }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: users });
  } catch {
    res.status(500).json({ success: false, error: "Could not load inventory users." });
  }
};

const create: RequestHandler = async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: "Enter a name, username, password (at least 8 characters), and role." });
  try {
    const username = parsed.data.username.toLowerCase();
    if (await InventoryUser.exists({ username }) || await User.exists({ username })) {
      return res.status(409).json({ success: false, error: "That inventory username is already in use." });
    }
    const user = await InventoryUser.create({
      ...parsed.data,
      username,
      passwordHash: await hashPassword(parsed.data.password),
    });
    res.status(201).json({
      success: true,
      data: {
        userId: user.userId,
        name: user.name,
        username: user.username,
        description: user.description,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return res.status(409).json({ success: false, error: "That inventory username is already in use." });
    }
    res.status(500).json({ success: false, error: "Could not create inventory user." });
  }
};

router.use(requireInventorySession, requireInventoryUserManager);
router.get("/next-id", async (_req, res) => {
  try {
    res.json({ success: true, data: { userId: await nextInventoryUserId() } });
  } catch {
    res.status(500).json({ success: false, error: "Could not reserve a user ID." });
  }
});
router.get("/", list);
router.post("/", create);

export { router as inventoryUsersRouter };
