import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { User } from "../models/User";
import { InventoryCounter } from "../models/InventoryCounter";
import { requireInventoryAdmin, requireInventorySession } from "../middleware/inventoryAuth";

const router = Router();

const createUserSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(50),
  password: z.string().min(3, "Password must be at least 3 characters").max(100),
  role: z.enum(["admin", "office"], { errorMap: () => ({ message: "Choose a valid role" }) }),
  description: z.string().trim().max(200).default(""),
});

const roleLabels = { admin: "Admin", office: "Office Pantry" } as const;

const nextUserId = async () => {
  const counter = await InventoryCounter.findOneAndUpdate(
    { key: "user" },
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `USR-${String(counter.sequence).padStart(3, "0")}`;
};

const serializeUser = (user: {
  _id: unknown;
  userId?: string;
  username: string;
  role: string;
  description?: string;
  createdAt?: Date;
}) => ({
  id: String(user._id),
  userId: user.userId ?? "",
  username: user.username,
  role: user.role,
  roleLabel: roleLabels[user.role as keyof typeof roleLabels] ?? user.role,
  description: user.description ?? "",
  createdAt: user.createdAt,
});

const list: RequestHandler = async (_req, res) => {
  try {
    const users = await User.find({ role: { $in: Object.keys(roleLabels) } }, { password: 0 })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: users.map(serializeUser) });
  } catch {
    res.status(500).json({ success: false, error: "Could not load users." });
  }
};

const create: RequestHandler = async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid user details.",
    });
  }

  try {
    const existing = await User.findOne({ username: parsed.data.username });
    if (existing) {
      return res.status(409).json({ success: false, error: "A user with this username already exists." });
    }

    const user = await User.create({ ...parsed.data, userId: await nextUserId() });
    res.status(201).json({ success: true, data: serializeUser(user.toObject()) });
  } catch {
    res.status(500).json({ success: false, error: "Could not create user." });
  }
};

router.use(requireInventorySession, requireInventoryAdmin);
router.get("/", list);
router.post("/", create);

export { router as usersRouter };
