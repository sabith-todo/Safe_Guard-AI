import mongoose from 'mongoose';

const logSchema = new mongoose.Schema({
  type: { type: String, required: true }, // 'safety', 'health', or 'emergency_sos'
  context: { type: Object, required: true },
  userResponse: { type: String },
  recommendation: { type: String },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('Log', logSchema);