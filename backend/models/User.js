import mongoose from 'mongoose';

const dayScheduleSchema = new mongoose.Schema({
  enabled:       { type: Boolean, default: true },
  label:         { type: String, default: 'Work / Routine' },
  departureHour: { type: Number, default: 18 },
  departureMin:  { type: Number, default: 0 },
  returnHour:    { type: Number, default: 20 },
  returnMin:     { type: Number, default: 0 },
  notes:         { type: String, default: '' },
}, { _id: false });

const defaultWeek = () => ({
  Monday:    { enabled: true, label: 'Work / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Tuesday:   { enabled: true, label: 'Work / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Wednesday: { enabled: true, label: 'Work / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Thursday:  { enabled: true, label: 'Work / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Friday:    { enabled: true, label: 'Work / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Saturday:  { enabled: false, label: 'Weekend Outing', departureHour: 10, departureMin: 0, returnHour: 14, returnMin: 0, notes: 'Weekend' },
  Sunday:    { enabled: false, label: 'Weekend Rest', departureHour: 10, departureMin: 0, returnHour: 14, returnMin: 0, notes: 'Weekend' },
});

const userSchema = new mongoose.Schema({
  email:    { type: String, required: true, unique: true },
  password: { type: String, required: true },
  fullName: { type: String, required: true },

  // User Persona — General / Working Professional / Student / Commuter / Senior
  userType: {
    type: String,
    enum: ['Working Professional', 'Student', 'Solo Commuter', 'Senior / General'],
    default: 'Working Professional',
  },

  emergencyContactName:  { type: String, default: 'Not set' },
  emergencyContactPhone: { type: String, default: 'Not set' },

  normalDepartureHour: { type: Number, default: 18 },

  // Weekly Schedule Engine
  weeklySchedule: {
    type: Map,
    of: dayScheduleSchema,
    default: defaultWeek,
  },

  // Active Safety Timer (Dead-Man's Switch)
  safetyTimer: {
    active: { type: Boolean, default: false },
    endsAt: { type: Date, default: null },
    durationMins: { type: Number, default: 30 },
    purpose: { type: String, default: 'Walking Home' },
  },

  // Last known GPS location
  lastKnownLocation: {
    lat:       { type: Number, default: null },
    lon:       { type: Number, default: null },
    updatedAt: { type: Date, default: null },
  },

  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('User', userSchema);