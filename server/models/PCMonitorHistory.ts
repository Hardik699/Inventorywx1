import mongoose, { Schema, type Document } from "mongoose";

export interface IPCMonitorHistory extends Document {
  pcId: string;
  date: string;
  hostname: string;
  user: string;
  activeSec: number;
  idleSec: number;
  apps: Record<string, number>;
  netSentMB: number;
  netRecvMB: number;
}

const pcMonitorHistorySchema = new Schema<IPCMonitorHistory>(
  {
    pcId: { type: String, required: true, index: true },
    date: { type: String, required: true, index: true },
    hostname: { type: String, default: "" },
    user: { type: String, default: "" },
    activeSec: { type: Number, default: 0 },
    idleSec: { type: Number, default: 0 },
    apps: { type: Schema.Types.Mixed, default: {} },
    netSentMB: { type: Number, default: 0 },
    netRecvMB: { type: Number, default: 0 },
  },
  { timestamps: true },
);

pcMonitorHistorySchema.index({ pcId: 1, date: 1 }, { unique: true });

export const PCMonitorHistory = mongoose.models.PCMonitorHistory || mongoose.model<IPCMonitorHistory>("PCMonitorHistory", pcMonitorHistorySchema);
