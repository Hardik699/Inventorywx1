import mongoose, { Schema, type Document } from "mongoose";

export interface IPCMonitor extends Document {
  pcId: string;
  hostname: string;
  ip: string;
  user: string;
  os: string;
  cpu: number;
  ramUsed: number;
  ramTotal: number;
  diskFree: number;
  diskTotal: number;
  uptimeHours: number;
  appsToday: Record<string, number>;
  netSentMB: number;
  netRecvMB: number;
  activeSec: number;
  idleSec: number;
  lastSeen: Date;
}

const pcMonitorSchema = new Schema<IPCMonitor>(
  {
    pcId: { type: String, required: true, unique: true, index: true },
    hostname: { type: String, default: "" },
    ip: { type: String, default: "" },
    user: { type: String, default: "" },
    os: { type: String, default: "" },
    cpu: { type: Number, default: 0 },
    ramUsed: { type: Number, default: 0 },
    ramTotal: { type: Number, default: 0 },
    diskFree: { type: Number, default: 0 },
    diskTotal: { type: Number, default: 0 },
    uptimeHours: { type: Number, default: 0 },
    appsToday: { type: Schema.Types.Mixed, default: {} },
    netSentMB: { type: Number, default: 0 },
    netRecvMB: { type: Number, default: 0 },
    activeSec: { type: Number, default: 0 },
    idleSec: { type: Number, default: 0 },
    lastSeen: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

export const PCMonitor = mongoose.models.PCMonitor || mongoose.model<IPCMonitor>("PCMonitor", pcMonitorSchema);
