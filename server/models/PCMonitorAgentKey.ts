import mongoose, { Schema, type Document } from "mongoose";

export interface IPCMonitorAgentKey extends Document {
  pcId: string;
  tokenHash: string;
}

const pcMonitorAgentKeySchema = new Schema<IPCMonitorAgentKey>(
  {
    pcId: { type: String, required: true, unique: true, index: true },
    tokenHash: { type: String, required: true },
  },
  { timestamps: true },
);

export const PCMonitorAgentKey = mongoose.models.PCMonitorAgentKey || mongoose.model<IPCMonitorAgentKey>("PCMonitorAgentKey", pcMonitorAgentKeySchema);
