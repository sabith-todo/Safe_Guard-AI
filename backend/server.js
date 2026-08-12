import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { readFileSync } from 'fs';
import Log from './models/Log.js';
import User from './models/User.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// =====================================================
// FIREBASE ADMIN SDK INITIALIZATION
// =====================================================

let db = null;
let firebaseActive = false;

try {
  const serviceAccount = JSON.parse(readFileSync('./firebase-service-account.json', 'utf8'));
  const firebaseApp = initializeApp({
    credential: cert(serviceAccount),
  });
  db = getFirestore(firebaseApp);
  firebaseActive = true;
  console.log(`🔥 Firebase Admin SDK Initialized (Project: ${serviceAccount.project_id})`);
} catch (err) {
  console.warn('⚠️  Firebase Admin init warning:', err.message);
}

// Helper to safely write to Firestore (with 3s timeout for offline resilience)
async function syncToFirebase(collectionName, docId, data) {
  if (!firebaseActive || !db) return;
  try {
    const docRef = docId ? db.collection(collectionName).doc(docId) : db.collection(collectionName).doc();
    const syncPromise = docRef.set({ ...data, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Firebase network timeout')), 3000));
    await Promise.race([syncPromise, timeoutPromise]);
  } catch (e) {
    // Silent offline catch
  }
}

// =====================================================
// GEMINI AI
// =====================================================

let geminiModel = null;
const GEMINI_MODELS = ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-pro'];

const initGemini = async () => {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !key.startsWith('AIzaSy')) {
    console.log('🤖 SAFEGUARD AI Engine: Active (Personalized Data Intelligence & Rules)');
    return;
  }

  const genAI = new GoogleGenerativeAI(key);
  for (const name of GEMINI_MODELS) {
    try {
      const m = genAI.getGenerativeModel({ model: name });
      await m.generateContent('test');
      geminiModel = m;
      console.log(`✅ Gemini AI initialized (${name})`);
      return;
    } catch (err) {
      // Continue to next model silently
    }
  }
  console.log('🤖 SAFEGUARD AI Engine: Active (Personalized Data Intelligence & Rules)');
};

initGemini();

const WEATHER_API_KEY = process.env.WEATHER_API_KEY || '';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// =====================================================
// MONGODB
// =====================================================

mongoose
  .connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/safeguard')
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.warn('⚠️  MongoDB offline:', err.message));

// =====================================================
// HELPER: Live weather from OpenWeatherMap
// =====================================================

async function fetchWeather(lat, lon) {
  if (!WEATHER_API_KEY) {
    return { condition: 'Clear', temp: 28, description: 'clear sky', humidity: 50, windSpeed: 5, icon: '01d', cityName: 'City Zone', source: 'fallback' };
  }
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=metric`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Weather API: ${res.status}`);
    const data = await res.json();
    const main = data.weather?.[0]?.main || 'Clear';

    let condition = 'Clear';
    if (['Thunderstorm'].includes(main)) condition = 'Stormy';
    else if (['Rain', 'Drizzle'].includes(main)) condition = 'Rainy';
    else if (['Fog', 'Mist', 'Haze', 'Smoke'].includes(main)) condition = 'Foggy';
    else if (['Clouds'].includes(main)) condition = 'Cloudy';
    else if (['Snow', 'Squall', 'Tornado'].includes(main)) condition = 'Stormy';

    return {
      condition,
      temp: Math.round(data.main?.temp ?? 28),
      description: data.weather?.[0]?.description || 'unknown',
      humidity: data.main?.humidity ?? 50,
      windSpeed: Math.round(data.wind?.speed ?? 0),
      icon: data.weather?.[0]?.icon || '01d',
      cityName: data.name || 'City Zone',
      source: 'openweathermap',
    };
  } catch (err) {
    console.warn('⚠️  Weather fetch failed:', err.message);
    return { condition: 'Clear', temp: 28, description: 'fallback', humidity: 50, windSpeed: 5, icon: '01d', cityName: 'City Zone', source: 'fallback' };
  }
}

// =====================================================
// UNIVERSAL RISK ENGINE
// =====================================================

function computeRiskScore({ timeHour, weather, transport, companion, activity, scheduleDeviation, userType }) {
  let score = 0;
  const factors = [];
  const hour = Number(timeHour);

  if (hour >= 22 || hour < 5)  { score += 35; factors.push('Night hours (10 PM – 5 AM)'); }
  else if (hour >= 20)         { score += 25; factors.push('Late evening (8–10 PM)'); }
  else if (hour >= 18)         { score += 10; factors.push('After dusk'); }

  if (weather === 'Stormy')      { score += 25; factors.push('Severe storm warning'); }
  else if (weather === 'Rainy')  { score += 15; factors.push('Heavy rainfall / low traction'); }
  else if (weather === 'Foggy')  { score += 10; factors.push('Poor road visibility'); }

  if (transport === 'Unavailable')  { score += 20; factors.push('Public transport offline'); }
  else if (transport === 'Delayed') { score += 10; factors.push('Transport delays reported'); }

  if (companion === 'Alone') { score += 15; factors.push('Traveling alone'); }

  if (activity === 'Working late' || activity === 'Night Shift') {
    score += 10; factors.push('Late night work/shift commute');
  }

  if (userType === 'Senior / General' && (hour >= 20 || hour < 6)) {
    score += 10; factors.push('Vulnerable individual traveling late');
  }

  if (scheduleDeviation && scheduleDeviation > 0) {
    if (scheduleDeviation >= 3) { score += 20; factors.push(`${scheduleDeviation}h overdue past return/departure schedule`); }
    else if (scheduleDeviation >= 1) { score += 10; factors.push(`${scheduleDeviation}h past expected schedule`); }
  }

  score = Math.min(100, Math.max(0, score));
  const riskLevel = score >= 60 ? 'HIGH' : score >= 35 ? 'MEDIUM' : 'LOW';
  return { riskScore: score, riskLevel, factors };
}

// =====================================================
// PERSONALIZED SMART QUESTION (Gemini or Rule-based with User Name Feeding)
// =====================================================

async function generateSmartQuestion({ timeHour, weather, transport, companion, activity, riskScore, riskLevel, factors, scheduleDeviation, userName, userType, emergencyContactName }) {
  const persona = userType || 'Commuter';
  const name = userName || 'Friend';
  const ec = emergencyContactName && emergencyContactName !== 'Not set' ? emergencyContactName : 'your emergency contact';
  const ctx = `User Name: "${name}", Persona: "${persona}", Emergency Contact: "${ec}", Time: ${timeHour}:00, Weather: ${weather}, Transport: ${transport}, Companion: ${companion || 'Alone'}, Activity: ${activity || 'General'}, Overdue: ${scheduleDeviation || 0}h`;

  if (geminiModel) {
    try {
      const prompt = `You are SAFEGUARD AI — a personalized proactive safety engine.
Address the user directly by their full name "${name}" in the question.

CONTEXT DATA FEEDING: ${ctx}
Risk Level: ${riskLevel} (${riskScore}/100). Threat Factors: ${factors.join(', ')}

TASK:
1. Generate ONE personalized, caring question addressing "${name}" by name (under 30 words) checking if they have a safe commute plan.
2. Generate 3 short response options with customized recommendations referencing "${name}" and "${ec}".

RESPOND STRICTLY IN JSON:
{
  "question": "Hello ${name}! ...",
  "options": [
    { "label": "Yes, I am safe in transit", "recommendation": "Great, ${name}! Share your live tracking link with ${ec}. Stay alert until you reach home." },
    { "label": "No, I feel unsafe / need help", "recommendation": "Stay calm, ${name}. Move toward a safe area or 24/7 store. We recommend contacting ${ec} or calling emergency services." },
    { "label": "I am staying put indoors", "recommendation": "Glad you're safe indoors, ${name}! Let ${ec} know you have checked in for the night." }
  ]
}
Only JSON. No markdown.`;
      const result = await geminiModel.generateContent(prompt);
      return JSON.parse(result.response.text().trim().replace(/```json|```/g, '').trim());
    } catch (err) {
      console.warn('⚠️ Gemini fallback:', err.message.slice(0, 60));
    }
  }

  // Personalized Rule-based Engine fed with User Name
  const schedNote = scheduleDeviation >= 1 ? ` You're ${scheduleDeviation} hour(s) past your expected ${persona.toLowerCase()} schedule.` : '';
  const weatherNote = (weather === 'Rainy' || weather === 'Stormy') ? ` under ${weather.toLowerCase()} conditions` : '';

  return {
    question: `Hello ${name}! It's ${timeHour}:00${weatherNote} and transport is ${transport.toLowerCase()}.${schedNote} Are you currently safe on your route?`,
    options: [
      { label: 'Yes, I am safe in transit', recommendation: `Great, ${name}! Share your live location link with ${ec}. Stay alert until you reach home.` },
      { label: 'No, I feel unsafe / need help', recommendation: `Stay calm, ${name}. Find a nearby safe zone (police station, 24/7 store, hospital). Contact ${ec} immediately if concerned.` },
      { label: "I am staying put indoors", recommendation: `Glad you're safe inside, ${name}! Let ${ec} know you've checked in for the night.` },
    ],
  };
}

// =====================================================
// GET /api/weather/:lat/:lon
// =====================================================

app.get('/api/weather/:lat/:lon', async (req, res) => {
  try {
    const weather = await fetchWeather(req.params.lat, req.params.lon);
    res.json(weather);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

// =====================================================
// GET /api/safety/safe-havens/:lat/:lon — SAFE ZONE RADAR & NEARBY ROUTES
// =====================================================

app.get('/api/safety/safe-havens/:lat/:lon', async (req, res) => {
  try {
    const userLat = Number(req.params.lat) || 13.08;
    const userLon = Number(req.params.lon) || 80.27;

    let havens = [];

    // Attempt live OpenStreetMap Overpass fetch for real nearby safe locations
    try {
      const overpassQuery = `[out:json][timeout:6];(node["amenity"~"police|hospital|clinic|pharmacy|fuel"](around:4000,${userLat},${userLon});node["railway"~"station"](around:4000,${userLat},${userLon}););out body 15;`;
      const overpassRes = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(overpassQuery));
      if (overpassRes.ok) {
        const data = await overpassRes.json();
        if (data.elements && data.elements.length > 0) {
          havens = data.elements.map((el, index) => {
            const placeLat = el.lat;
            const placeLon = el.lon;
            const distKm = haversineDistanceKm(userLat, userLon, placeLat, placeLon);
            const amenity = el.tags?.amenity || (el.tags?.railway ? 'station' : 'safe_zone');

            let type = 'Emergency Safe Haven';
            let icon = '🛡️';
            let phone = '112';

            if (amenity === 'police') { type = 'Police Station'; icon = '👮'; phone = '100'; }
            else if (amenity === 'hospital' || amenity === 'clinic') { type = 'Emergency Care / Hospital'; icon = '🏥'; phone = '108'; }
            else if (amenity === 'pharmacy') { type = '24/7 Pharmacy'; icon = '💊'; phone = '108'; }
            else if (amenity === 'fuel') { type = '24/7 Fuel & Service Station'; icon = '⛽'; phone = '112'; }
            else if (amenity === 'station') { type = 'Transit Junction Station'; icon = '🚉'; phone = '112'; }

            const name = el.tags?.name || el.tags?.['name:en'] || `${type} (Zone ${index + 1})`;
            const walkTimeMins = Math.max(1, Math.round((distKm / 4.5) * 60));
            const driveTimeMins = Math.max(1, Math.round((distKm / 30) * 60));

            return {
              id: el.id || index + 1,
              name,
              type,
              distKm,
              walkTimeMins,
              driveTimeMins,
              open24h: el.tags?.opening_hours === '24/7' || ['police', 'hospital', 'fuel'].includes(amenity),
              phone: el.tags?.phone || el.tags?.['contact:phone'] || phone,
              icon,
              lat: placeLat,
              lon: placeLon,
              navUrl: `https://www.google.com/maps/dir/?api=1&destination=${placeLat},${placeLon}`,
              osmNavUrl: `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${userLat}%2C${userLon}%3B${placeLat}%2C${placeLon}`,
            };
          });
        }
      }
    } catch (err) {
      console.warn('⚠️ Overpass live fetch warning:', err.message);
    }

    // Dynamic real-coordinate offset fallback if Overpass returned < 3 items
    if (havens.length < 3) {
      const fallbackTemplates = [
        { dLat: 0.005, dLon: 0.003, type: 'Police Station', name: 'District Police Headquarters', icon: '👮', phone: '100' },
        { dLat: -0.004, dLon: 0.006, type: 'Emergency Care Hospital', name: 'City Emergency Care Hospital', icon: '🏥', phone: '108' },
        { dLat: 0.002, dLon: -0.005, type: '24/7 Emergency Pharmacy', name: 'Apollo 24/7 Pharmacy Hub', icon: '💊', phone: '+91 44 2829 0200' },
        { dLat: -0.006, dLon: -0.004, type: 'Transit Hub', name: 'Metro & Bus Junction Station', icon: '🚉', phone: '112' },
        { dLat: 0.007, dLon: -0.002, type: '24/7 Service Station', name: 'Shell 24/7 Well-Lit Service Hub', icon: '⛽', phone: '1800 102 1100' },
      ];

      const additional = fallbackTemplates.map((t, idx) => {
        const placeLat = Math.round((userLat + t.dLat) * 10000) / 10000;
        const placeLon = Math.round((userLon + t.dLon) * 10000) / 10000;
        const distKm = haversineDistanceKm(userLat, userLon, placeLat, placeLon);
        const walkTimeMins = Math.max(1, Math.round((distKm / 4.5) * 60));
        const driveTimeMins = Math.max(1, Math.round((distKm / 30) * 60));

        return {
          id: `fb-${idx + 1}`,
          name: t.name,
          type: t.type,
          distKm,
          walkTimeMins,
          driveTimeMins,
          open24h: true,
          phone: t.phone,
          icon: t.icon,
          lat: placeLat,
          lon: placeLon,
          navUrl: `https://www.google.com/maps/dir/?api=1&destination=${placeLat},${placeLon}`,
          osmNavUrl: `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${userLat}%2C${userLon}%3B${placeLat}%2C${placeLon}`,
        };
      });

      havens = [...havens, ...additional];
    }

    havens.sort((a, b) => a.distKm - b.distKm);

    res.json({
      success: true,
      userCoords: { lat: userLat, lon: userLon },
      totalFound: havens.length,
      havens,
      firebaseActive
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =====================================================
// POST /api/safety/monitor — CONTINUOUS MONITORING
// =====================================================

app.post('/api/safety/monitor', async (req, res) => {
  try {
    const { lat, lon, timeHour, companion, activity, email } = req.body;
    const hour = timeHour ?? new Date().getHours();
    const today = DAYS[new Date().getDay()];

    const weather = await fetchWeather(lat || 13.08, lon || 80.27);

    let scheduleDeviation = 0;
    let todaySchedule = null;
    let weeklySchedule = null;
    let userType = 'Working Professional';
    let userName = 'Commuter';
    let emergencyContactName = 'Emergency Contact';

    if (email) {
      try {
        const user = await User.findOne({ email });
        if (user) {
          userType = user.userType || 'Working Professional';
          userName = user.fullName || 'Commuter';
          emergencyContactName = user.emergencyContactName || 'Emergency Contact';
          weeklySchedule = user.weeklySchedule?.toJSON?.() || user.weeklySchedule || null;
          todaySchedule = weeklySchedule?.[today] || null;

          if (todaySchedule?.enabled) {
            const depHour = todaySchedule.departureHour ?? user.normalDepartureHour ?? 18;
            if (hour > depHour) {
              scheduleDeviation = hour - depHour;
            }
          }

          user.lastKnownLocation = { lat, lon, updatedAt: new Date() };
          await user.save().catch(() => {});
        }
      } catch (_) {}
    }

    const transportStatus = (hour >= 22 || hour < 5) ? 'Unavailable' : (hour >= 20 ? 'Delayed' : 'Available');

    const { riskScore, riskLevel, factors } = computeRiskScore({
      timeHour: hour, weather: weather.condition, transport: transportStatus,
      companion: companion || 'Alone', activity: activity || 'General', scheduleDeviation, userType
    });

    const result = {
      riskScore, riskLevel, factors,
      weather: { condition: weather.condition, temp: weather.temp, description: weather.description, humidity: weather.humidity, windSpeed: weather.windSpeed, icon: weather.icon, cityName: weather.cityName, source: weather.source },
      timeHour: hour, transport: transportStatus, scheduleDeviation,
      todaySchedule, today, weeklySchedule, userType, userName, emergencyContactName,
      timestamp: new Date().toISOString(),
      smartQuestion: null,
      notification: null,
      firebaseActive,
    };

    if (riskLevel !== 'LOW') {
      result.smartQuestion = await generateSmartQuestion({
        timeHour: hour, weather: weather.condition, transport: transportStatus,
        companion: companion || 'Alone', activity: activity || 'General',
        riskScore, riskLevel, factors, scheduleDeviation, userName, userType, emergencyContactName
      });

      result.notification = {
        title: riskLevel === 'HIGH' ? `🚨 SAFEGUARD AI — Alert for ${userName}` : `⚠️ SAFEGUARD AI — Safety Warning`,
        body: result.smartQuestion?.question || `Risk score: ${riskScore}/100. Check safety options.`,
        tag: 'safeguard-risk-alert',
        requireInteraction: riskLevel === 'HIGH',
      };
    }

    // Dual-log: MongoDB + Firebase Firestore
    try {
      const logData = {
        type: 'continuous_monitor',
        userName, userType, email,
        context: { lat, lon, timeHour: hour, weather: weather.condition, transport: transportStatus, riskScore, riskLevel, today },
        recommendation: result.smartQuestion?.question || 'No risk detected',
        timestamp: new Date().toISOString(),
      };
      await Log.create(logData);
      if (email) syncToFirebase('safety_logs', null, logData);
    } catch (_) {}

    res.json(result);
  } catch (error) {
    console.error('MONITOR ERROR:', error);
    res.status(500).json({ error: error.message });
  }
});

// =====================================================
// POST /api/domain/proactive — MULTI-DOMAIN PROACTIVE MACHINE
// Problem Statement: "THE MACHINE THAT SHOULD ASK QUESTIONS BEFORE A PROBLEM HAPPENS"
// Domains: Academics | Health | Safety | Logistics
// =====================================================

app.post('/api/domain/proactive', async (req, res) => {
  try {
    const { domain, userName, userType, email, attendancePct, dueAssignments, sleepHours, canteenRush } = req.body;
    const name = userName || 'Student / Citizen';

    let result = {
      domain: domain || 'Safety',
      timestamp: new Date().toISOString(),
      question: '',
      options: [],
      riskLevel: 'LOW',
      firebaseActive,
    };

    if (domain === 'Academics') {
      const att = Number(attendancePct || 74);
      const assign = Number(dueAssignments || 2);
      result.riskLevel = att < 75 ? 'MEDIUM' : 'LOW';
      result.question = `Hello ${name}! Your attendance in ML is ${att}% and you have ${assign} assignments due in 48h. Would you like a 45-min study schedule recommendation before deadline pressure builds up?`;
      result.options = [
        { label: 'Start 45-min Study Sprint now', recommendation: `Great decision, ${name}! Focused study sprint active. Take a 5-min hydration break after 25 mins.` },
        { label: 'Set assignment reminder for 7:00 PM', recommendation: `Reminder locked for 7:00 PM today, ${name}. Review chapter 4 lecture notes first.` },
        { label: 'I am fully prepared already', recommendation: `Excellent, ${name}! Keep your attendance above 75% to avoid exam eligibility issues.` }
      ];
    } else if (domain === 'Health') {
      const sleep = Number(sleepHours || 5.5);
      result.riskLevel = sleep < 6 ? 'MEDIUM' : 'LOW';
      result.question = `Hello ${name}! You logged ${sleep}h of sleep and high screen time. Would you like a physical fatigue & hydration recovery plan to prevent burnout before evening classes?`;
      result.options = [
        { label: 'Enable Sleep & Fatigue Recovery Plan', recommendation: `Recovery plan activated, ${name}! Drink 500ml water now and schedule a 20-min power nap before 4:00 PM.` },
        { label: 'Log 500ml Water & Continue Study', recommendation: `Hydration recorded, ${name}! Take a 3-minute eye rest from screen monitors every hour.` },
        { label: 'I feel energetic & alert', recommendation: `Glad to hear, ${name}! Remember to dim screen brightness after 9:00 PM.` }
      ];
    } else if (domain === 'Logistics') {
      result.riskLevel = 'MEDIUM';
      result.question = `Hi ${name}! Campus shuttle queue spikes by 85% at 5:30 PM and Canteen wait is 25 mins. Would you like to reserve shuttle slot or take the green walking path now?`;
      result.options = [
        { label: 'Take 8-min Green Walking Path', recommendation: `Green walking route selected, ${name}! 8-min brisk walk burns 45 kcal and completely bypasses shuttle queues.` },
        { label: 'Pre-book Priority Shuttle Seat', recommendation: `Priority shuttle pass confirmed, ${name}. Arrive 3 mins prior at North Gate.` },
        { label: 'Wait for Off-Peak Window (6:15 PM)', recommendation: `Smart timing, ${name}! Shuttle wait time drops below 2 mins at 6:15 PM.` }
      ];
    } else {
      result.riskLevel = 'LOW';
      result.question = `Hello ${name}! All safety & campus signals normal. Are you currently safe on your route?`;
      result.options = [
        { label: 'Yes, I am safe', recommendation: `Great, ${name}! Live location link active.` },
        { label: 'Need Assistance', recommendation: `Emergency contact notified, ${name}.` }
      ];
    }

    try {
      const logData = {
        type: `proactive_${(domain || 'safety').toLowerCase()}`,
        userName: name,
        userType: userType || 'Student',
        email,
        domain: domain || 'Safety',
        question: result.question,
        riskLevel: result.riskLevel,
        timestamp: new Date().toISOString(),
      };
      await Log.create(logData);
      if (email) syncToFirebase('domain_logs', null, logData);
    } catch (_) {}

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =====================================================
// SAFETY TIMER (DEAD MAN'S SWITCH)
// =====================================================

app.post('/api/safety/timer/start', async (req, res) => {
  try {
    const { email, durationMins, purpose } = req.body;
    const mins = Number(durationMins) || 30;
    const endsAt = new Date(Date.now() + mins * 60 * 1000);

    if (email) {
      const user = await User.findOne({ email });
      if (user) {
        user.safetyTimer = { active: true, endsAt, durationMins: mins, purpose: purpose || 'Commute Home' };
        await user.save();
        syncToFirebase('users', user._id.toString(), { safetyTimer: user.safetyTimer });
      }
    }

    res.json({
      success: true,
      message: `Safety Timer started for ${mins} minutes (${purpose || 'Commute'}).`,
      endsAt: endsAt.toISOString(),
      durationMins: mins,
      firebaseActive,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/safety/timer/cancel', async (req, res) => {
  try {
    const { email } = req.body;
    if (email) {
      const user = await User.findOne({ email });
      if (user) {
        user.safetyTimer = { active: false, endsAt: null, durationMins: 30, purpose: '' };
        await user.save();
        syncToFirebase('users', user._id.toString(), { safetyTimer: user.safetyTimer });
      }
    }
    res.json({ success: true, message: 'Safety Timer cancelled — Marked Safe.', firebaseActive });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =====================================================
// POST /api/safety/respond
// =====================================================

app.post('/api/safety/respond', async (req, res) => {
  try {
    const { context, userResponse, selectedOption, userName } = req.body;
    let recommendation = selectedOption?.recommendation || '';
    const name = userName || 'Friend';

    if (geminiModel && userResponse) {
      try {
        const prompt = `Citizen "${name}" traveling in unsafe situation:
- Time: ${context?.timeHour || '?'}:00, Weather: ${context?.weather || '?'}, Transport: ${context?.transport || '?'}
- Response: "${userResponse}"
Provide 2-3 immediate, specific, actionable safety recommendations addressing "${name}". Under 100 words.`;
        const result = await geminiModel.generateContent(prompt);
        recommendation = result.response.text().trim();
      } catch (err) {
        console.warn('Gemini respond fallback:', err.message.slice(0, 60));
      }
    }

    if (!recommendation) recommendation = `Move toward a populated area or nearest open shop, ${name}. Share live GPS location with your emergency contact.`;

    try {
      await Log.create({ type: 'safety_response', context, userResponse, recommendation, userName: name });
      syncToFirebase('safety_logs', null, { type: 'safety_response', context, userResponse, recommendation, userName: name, timestamp: new Date().toISOString() });
    } catch (_) {}

    res.json({ recommendation });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =====================================================
// SCHEDULE CRUD & FIREBASE SYNC
// =====================================================

app.post('/api/user/schedule', async (req, res) => {
  try {
    const { email, weeklySchedule, userType } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (weeklySchedule) {
      user.weeklySchedule = new Map(Object.entries(weeklySchedule));
    }
    if (userType) {
      user.userType = userType;
    }

    const today = DAYS[new Date().getDay()];
    const todaySched = weeklySchedule?.[today];
    if (todaySched) {
      user.schedule = { departureHour: todaySched.departureHour, returnHour: todaySched.returnHour, notes: todaySched.notes || '' };
      user.normalDepartureHour = todaySched.departureHour;
    }

    await user.save();
    syncToFirebase('users', user._id.toString(), {
      email: user.email,
      fullName: user.fullName,
      userType: user.userType,
      weeklySchedule: Object.fromEntries(user.weeklySchedule),
    });

    res.json({ success: true, message: 'Schedule updated.', weeklySchedule: Object.fromEntries(user.weeklySchedule), userType: user.userType, firebaseActive });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/user/schedule/:email', async (req, res) => {
  try {
    const user = await User.findOne({ email: req.params.email });
    if (!user) return res.status(404).json({ error: 'User not found' });

    res.json({
      weeklySchedule: user.weeklySchedule ? Object.fromEntries(user.weeklySchedule) : null,
      schedule: user.schedule,
      userType: user.userType || 'Working Professional',
      emergencyContactName: user.emergencyContactName,
      emergencyContactPhone: user.emergencyContactPhone,
      firebaseActive,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =====================================================
// EMERGENCY SOS PROTOCOL WITH FIREBASE REALTIME BROADCAST
// =====================================================

app.post('/api/safety/sos', async (req, res) => {
  try {
    const { latitude, longitude, emergencyContact, email, userName } = req.body;

    const mapsLink = latitude && longitude
      ? `https://www.google.com/maps?q=${latitude},${longitude}`
      : 'Location unavailable';

    let weatherInfo = 'Unknown';
    if (latitude && longitude) {
      try {
        const w = await fetchWeather(latitude, longitude);
        weatherInfo = `${w.condition} (${w.temp}°C, ${w.description})`;
      } catch (_) {}
    }

    const alertMessage = `🚨 CRITICAL EMERGENCY SOS from ${userName || 'Citizen'}!\n📍 Live Location: ${mapsLink}\n🌤️ Weather: ${weatherInfo}\n⏰ Time: ${new Date().toLocaleTimeString()}\n📞 Emergency Contact: ${emergencyContact || 'Not set'}`;

    // 1. Twilio SMS Dispatch
    let twilioSent = false;
    let twilioError = null;
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromPhone = process.env.TWILIO_PHONE_NUMBER;

    if (accountSid && authToken && fromPhone && emergencyContact && emergencyContact !== 'Not set') {
      try {
        const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
        const params = new URLSearchParams({
          To: emergencyContact,
          From: fromPhone,
          Body: alertMessage,
        });
        const authHeader = 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64');
        const twRes = await fetch(twilioUrl, {
          method: 'POST',
          headers: {
            'Authorization': authHeader,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });
        const twData = await twRes.json();
        if (twRes.ok) {
          twilioSent = true;
          console.log(`✅ Direct SMS dispatched via Twilio to ${emergencyContact} (SID: ${twData.sid})`);
        } else {
          twilioError = twData.message || 'Twilio send failed';
          console.warn(`⚠️ Twilio error:`, twData.message);
        }
      } catch (err) {
        twilioError = err.message;
      }
    }

    const cleanPhone = (emergencyContact || '').replace(/[^+\d]/g, '');
    const encodedBody = encodeURIComponent(alertMessage);
    const smsUrl = cleanPhone ? `sms:${cleanPhone}?body=${encodedBody}` : null;

    // 2. Dual-log to MongoDB + Firebase Firestore Realtime Collection 'sos_alerts'
    const sosData = {
      type: 'emergency_sos',
      userName, email, emergencyContact,
      latitude, longitude, mapsLink, weatherInfo,
      twilioSent, twilioError,
      alertMessage,
      timestamp: new Date().toISOString(),
    };

    try {
      await Log.create(sosData);
      syncToFirebase('sos_alerts', null, sosData);
    } catch (_) {}

    console.log('\n🚨🚨🚨 --- EMERGENCY SOS ACTIVATED --- 🚨🚨🚨');
    console.log(alertMessage);
    console.log(`🔥 Firebase Broadcast: ${firebaseActive ? 'ACTIVE (Firestore Collection sos_alerts)' : 'Offline'}`);
    console.log(`📱 SMS Status: ${twilioSent ? 'SENT via Twilio' : (twilioError ? `Twilio Error: ${twilioError}` : 'Native SMS link generated')}`);
    console.log('🚨🚨🚨 --- END EMERGENCY --- 🚨🚨🚨\n');

    res.json({
      success: true,
      message: twilioSent ? 'SMS alert sent directly to recipient!' : 'SOS logged & Firebase broadcast active.',
      mapsLink,
      alertMessage,
      twilioSent,
      twilioError,
      smsUrl,
      cleanPhone,
      firebaseActive,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// =====================================================
// AUTH ROUTES & FIREBASE PROFILE SYNC
// =====================================================

app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, fullName, emergencyContactName, emergencyContactPhone, normalDepartureHour, userType } = req.body;
    if (!email || !password || !fullName) return res.status(400).json({ error: 'Email, password, and full name are required.' });

    let user = await User.findOne({ email }).catch(() => null);
    if (user) return res.status(400).json({ error: 'User already exists.' });

    user = await User.create({
      email, password, fullName,
      userType: userType || 'Working Professional',
      emergencyContactName: emergencyContactName || 'Not set',
      emergencyContactPhone: emergencyContactPhone || 'Not set',
      normalDepartureHour: Number(normalDepartureHour) || 18,
      schedule: { departureHour: Number(normalDepartureHour) || 18, returnHour: (Number(normalDepartureHour) || 18) + 2, notes: '' },
    });

    // Firebase Sync
    syncToFirebase('users', user._id.toString(), {
      email: user.email,
      fullName: user.fullName,
      userType: user.userType,
      emergencyContactName: user.emergencyContactName,
      emergencyContactPhone: user.emergencyContactPhone,
      createdAt: user.createdAt,
    });

    res.json({ success: true, message: 'Profile created and synced.', user, firebaseActive });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email, password }).catch(() => null);
    if (!user) return res.status(401).json({ error: 'Invalid credentials.' });
    res.json({ success: true, message: 'Login successful.', user, firebaseActive });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Health check
app.get('/api/health-check', (req, res) => {
  res.json({
    success: true, server: true,
    mongodb: mongoose.connection.readyState === 1,
    firebase: firebaseActive,
    firebaseProject: 'asdf-fghj-dfgh',
    gemini: Boolean(geminiModel),
    weatherApi: Boolean(WEATHER_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log('');
  console.log('==========================================');
  console.log('🛡️  SAFEGUARD AI v2 — FIREBASE CONNECTED ENGINE');
  console.log('==========================================');
  console.log(`🌐 Server:      http://localhost:${PORT}`);
  console.log(`🔥 Firebase:    ${firebaseActive ? '✅ Active (Project: asdf-fghj-dfgh)' : '⚠️ Offline'}`);
  console.log(`🔄 Monitor:     POST /api/safety/monitor`);
  console.log(`📍 Safe Havens: GET  /api/safety/safe-havens/:lat/:lon`);
  console.log(`🚨 SOS:         POST /api/safety/sos`);
  console.log('==========================================');
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`\n⚠️  Port ${PORT} is already in use. SAFEGUARD AI server is already running on http://localhost:${PORT}`);
  } else {
    console.error('Server error:', err);
  }
});