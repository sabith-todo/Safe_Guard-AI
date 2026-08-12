import React, { useState, useEffect, useCallback, useRef } from 'react';
import './index.css';

const API = 'http://localhost:5000';
const LOG_KEY = 'safeguard_checkins';
const MONITOR_MS = 2 * 60 * 1000;
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const WEEKDAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const PERSONAS = ['Working Professional', 'Solo Commuter', 'Student', 'Senior / General'];

// =====================================================
// Helpers
// =====================================================

const timeLabel = h => { h = Number(h); if (h >= 5 && h < 12) return '🌅 Morning'; if (h >= 12 && h < 17) return '☀️ Afternoon'; if (h >= 17 && h < 20) return '🌆 Evening'; return '🌙 Night'; };
const ago = iso => { const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000); if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`; const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`; return `${Math.floor(h / 24)}d ago`; };
const now24 = () => new Date().getHours();
const nowTime = () => new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
const todayName = () => DAYS[new Date().getDay()];
const pad = n => String(n).padStart(2, '0');

const defaultWeek = () => ({
  Monday:    { enabled: true, label: 'Office / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Tuesday:   { enabled: true, label: 'Office / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Wednesday: { enabled: true, label: 'Office / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Thursday:  { enabled: true, label: 'Office / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Friday:    { enabled: true, label: 'Office / Shift', departureHour: 18, departureMin: 0, returnHour: 20, returnMin: 0, notes: '' },
  Saturday:  { enabled: false, label: 'Outing / Rest', departureHour: 10, departureMin: 0, returnHour: 14, returnMin: 0, notes: 'Weekend' },
  Sunday:    { enabled: false, label: 'Outing / Rest', departureHour: 10, departureMin: 0, returnHour: 14, returnMin: 0, notes: 'Weekend' },
});

// =====================================================
// Browser Notification Helper
// =====================================================

let notifPermission = 'default';

async function requestNotifPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') { notifPermission = 'granted'; return; }
  if (Notification.permission !== 'denied') {
    const perm = await Notification.requestPermission();
    notifPermission = perm;
  }
}

function showNotification(title, body, tag = 'safeguard') {
  if (notifPermission !== 'granted' || !('Notification' in window)) return;
  try {
    const n = new Notification(title, { body, icon: '🛡️', badge: '🛡️', tag, requireInteraction: true, silent: false });
    n.onclick = () => { window.focus(); n.close(); };
  } catch {}
}

// =====================================================
// Pills
// =====================================================

function Pills({ options, value, onChange }) {
  return (
    <div className="pill-row">
      {options.map(o => (
        <button key={o} type="button" className={`pill${value === o ? ' selected' : ''}`} onClick={() => onChange(o)}>{o}</button>
      ))}
    </div>
  );
}

// =====================================================
// AUTH VIEW
// =====================================================

function AuthView({ onSuccess }) {
  const [mode, setMode] = useState('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [userType, setUserType] = useState('Working Professional');
  const [ecName, setEcName] = useState('');
  const [ecPhone, setEcPhone] = useState('');
  const [depHour, setDepHour] = useState(18);

  const login = async e => {
    e.preventDefault(); setLoading(true); setError('');
    try {
      const r = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const d = await r.json();
      if (d.success) { localStorage.setItem('safeguard_user', JSON.stringify(d.user)); onSuccess(d.user); }
      else setError(d.error || 'Login failed');
    } catch {
      const demo = { fullName: 'Demo Citizen', email, userType: 'Working Professional', emergencyContactName: 'Family (Demo)', emergencyContactPhone: '+91 98765 43210', normalDepartureHour: 18 };
      localStorage.setItem('safeguard_user', JSON.stringify(demo)); onSuccess(demo);
    }
    setLoading(false);
  };

  const register = async e => {
    e.preventDefault(); setLoading(true); setError('');
    try {
      const r = await fetch(`${API}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, fullName, userType, emergencyContactName: ecName, emergencyContactPhone: ecPhone, normalDepartureHour: Number(depHour) }) });
      const d = await r.json();
      if (d.success) { localStorage.setItem('safeguard_user', JSON.stringify(d.user)); onSuccess(d.user); }
      else setError(d.error || 'Registration failed');
    } catch {
      const u = { fullName, email, userType, emergencyContactName: ecName || 'Not set', emergencyContactPhone: ecPhone || 'Not set', normalDepartureHour: Number(depHour) };
      localStorage.setItem('safeguard_user', JSON.stringify(u)); onSuccess(u);
    }
    setLoading(false);
  };

  return (
    <div className="auth-container">
      <div className="auth-card" style={{ animation: 'slideUp 0.5s ease' }}>
        <div className="auth-header">
          <div className="auth-logo">🛡️</div>
          <div className="auth-title">SAFEGUARD<span>.AI</span></div>
          <div className="auth-subtitle">Autonomous Safety Engine for Citizens</div>
        </div>
        <div className="auth-toggle">
          <button className={`auth-toggle-btn${mode === 'login' ? ' active' : ''}`} onClick={() => { setMode('login'); setError(''); }}>Sign In</button>
          <button className={`auth-toggle-btn${mode === 'register' ? ' active' : ''}`} onClick={() => { setMode('register'); setError(''); }}>New Account</button>
        </div>
        {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}
        {mode === 'login' ? (
          <form className="auth-form" onSubmit={login}>
            <div><label className="form-label">Email Address</label><input className="form-input" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@domain.com" /></div>
            <div><label className="form-label">Password</label><input className="form-input" type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••" /></div>
            <button className="auth-submit-btn login" type="submit" disabled={loading}>{loading ? 'Authenticating...' : 'Access Dashboard'}</button>
            <p className="auth-note">Backend offline? Credentials activate local demo mode.</p>
          </form>
        ) : (
          <form className="auth-form" onSubmit={register}>
            <div><label className="form-label">Full Name</label><input className="form-input" type="text" required value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your Name" /></div>
            <div><label className="form-label">Email Address</label><input className="form-input" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@domain.com" /></div>
            <div><label className="form-label">Password</label><input className="form-input" type="password" required value={password} onChange={e => setPassword(e.target.value)} /></div>
            <div>
              <label className="form-label">Profile Category</label>
              <select className="form-select" value={userType} onChange={e => setUserType(e.target.value)}>
                {PERSONAS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="auth-section-divider">Emergency Contact</div>
            <div><label className="form-label">Contact Name</label><input className="form-input" type="text" value={ecName} onChange={e => setEcName(e.target.value)} placeholder="Spouse, Parent, Friend" /></div>
            <div><label className="form-label">Contact Mobile Phone</label><input className="form-input" type="tel" value={ecPhone} onChange={e => setEcPhone(e.target.value)} placeholder="+91 98765 43210" /></div>
            <div><label className="form-label">Usual Return / Departure Hour (24h)</label><input className="form-input" type="number" min="0" max="23" value={depHour} onChange={e => setDepHour(e.target.value)} /></div>
            <button className="auth-submit-btn register" type="submit" disabled={loading}>{loading ? 'Creating...' : 'Create Account & Start Protection'}</button>
          </form>
        )}
      </div>
    </div>
  );
}

// =====================================================
// MAIN APP
// =====================================================

export default function App() {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('safeguard_user') || 'null'); } catch { return null; } });
  const [tab, setTab] = useState('monitor');

  // Live state
  const [clock, setClock] = useState(nowTime());
  const [gps, setGps] = useState({ lat: null, lon: null, status: 'requesting' });
  const [weather, setWeather] = useState(null);

  // Monitor
  const [monitorData, setMonitorData] = useState(null);
  const [monitorLoading, setMonitorLoading] = useState(false);
  const [lastMonitorTime, setLastMonitorTime] = useState(null);
  const monitorRef = useRef(null);
  const prevRiskRef = useRef('LOW');

  // Smart question flow
  const [smartQuestion, setSmartQuestion] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [respondingIdx, setRespondingIdx] = useState(null);

  // Manual overrides
  const [companion, setCompanion] = useState('Alone');
  const [activity, setActivity] = useState('General');
  const [userType, setUserType] = useState(() => user?.userType || 'Working Professional');

  // Weekly schedule
  const [weeklySchedule, setWeeklySchedule] = useState(defaultWeek);
  const [scheduleEditing, setScheduleEditing] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [editingDay, setEditingDay] = useState(null);

  // Safety Timer / Dead-Man's Switch
  const [timerActive, setTimerActive] = useState(false);
  const [timerMins, setTimerMins] = useState(30);
  const [timerRemainingSecs, setTimerRemainingSecs] = useState(0);
  const [timerPurpose, setTimerPurpose] = useState('Commute Home');
  const timerIntervalRef = useRef(null);

  // Safe Havens Radar
  const [havens, setHavens] = useState([]);
  const [havensLoading, setHavensLoading] = useState(false);
  const [havenFilter, setHavenFilter] = useState('ALL');
  const [selectedHavenRoute, setSelectedHavenRoute] = useState(null);

  // Deterrent Tools
  const [fakeCallActive, setFakeCallActive] = useState(false);
  const [sirenActive, setSirenActive] = useState(false);
  const sirenAudioRef = useRef(null);

  // Log
  const [log, setLog] = useState(() => { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch { return []; } });

  // SOS
  const [sosActive, setSosActive] = useState(false);

  // Wellness
  const [sleep, setSleep] = useState(7);
  const [water, setWater] = useState('adequate');
  const [exercise, setExercise] = useState(3);
  const [screen, setScreen] = useState(6);
  const [healthResult, setHealthResult] = useState(null);
  const [healthLoading, setHealthLoading] = useState(false);

  // AI Insights
  const [predictions, setPredictions] = useState(null);

  // Proactive Domain Machine (Problem Statement)
  const [proactiveDomain, setProactiveDomain] = useState('Safety');
  const [proactiveResult, setProactiveResult] = useState(null);
  const [proactiveLoading, setProactiveLoading] = useState(false);
  const [proactiveAnswer, setProactiveAnswer] = useState(null);
  const [attendancePct, setAttendancePct] = useState(72);
  const [dueAssignments, setDueAssignments] = useState(3);
  const [proactiveSleepHours, setProactiveSleepHours] = useState(5.5);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // Notification Permission
  useEffect(() => { requestNotifPermission(); }, []);

  // Online/offline detector
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, []);

  // Live Clock
  useEffect(() => { const id = setInterval(() => setClock(nowTime()), 10000); return () => clearInterval(id); }, []);

  // GPS Tracking
  useEffect(() => {
    if (!navigator.geolocation) { setGps({ lat: 13.08, lon: 80.27, status: 'unavailable' }); return; }
    const wid = navigator.geolocation.watchPosition(
      pos => setGps({ lat: pos.coords.latitude, lon: pos.coords.longitude, status: 'active' }),
      () => setGps(prev => ({ ...prev, status: 'denied', lat: prev.lat || 13.08, lon: prev.lon || 80.27 })),
      { enableHighAccuracy: true, maximumAge: 30000 }
    );
    return () => navigator.geolocation.clearWatch(wid);
  }, []);

  // Weather Auto-fetch
  useEffect(() => {
    if (!gps.lat || !gps.lon) return;
    const fetchW = async () => {
      try { const r = await fetch(`${API}/api/weather/${gps.lat}/${gps.lon}`); setWeather(await r.json()); }
      catch { setWeather({ condition: 'Clear', temp: 28, description: 'fallback', source: 'fallback' }); }
    };
    fetchW();
    const id = setInterval(fetchW, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [gps.lat, gps.lon]);

  // Load Schedule from Server
  useEffect(() => {
    if (!user?.email) return;
    fetch(`${API}/api/user/schedule/${encodeURIComponent(user.email)}`)
      .then(r => r.json())
      .then(d => {
        if (d.weeklySchedule) setWeeklySchedule(d.weeklySchedule);
        if (d.userType) setUserType(d.userType);
      })
      .catch(() => {});
  }, [user?.email]);

  // Load Safe Havens Radar
  const fetchSafeHavens = useCallback(async () => {
    if (!gps.lat || !gps.lon) return;
    setHavensLoading(true);
    try {
      const r = await fetch(`${API}/api/safety/safe-havens/${gps.lat}/${gps.lon}`);
      const d = await r.json();
      if (d.havens) setHavens(d.havens);
    } catch {}
    setHavensLoading(false);
  }, [gps.lat, gps.lon]);

  useEffect(() => { fetchSafeHavens(); }, [fetchSafeHavens]);

  // CONTINUOUS MONITOR
  const runMonitor = useCallback(async () => {
    if (monitorLoading) return;
    setMonitorLoading(true);

    try {
      const r = await fetch(`${API}/api/safety/monitor`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: gps.lat || 13.08, lon: gps.lon || 80.27, timeHour: now24(), companion, activity, email: user?.email }),
      });
      const d = await r.json();
      if (d.error) throw new Error(d.error);

      setMonitorData(d);
      setLastMonitorTime(new Date().toISOString());
      if (d.weather) setWeather(d.weather);

      if (d.riskLevel !== 'LOW' && d.smartQuestion) {
        setSmartQuestion(d.smartQuestion);
        setRecommendation(null);

        if (d.riskLevel !== prevRiskRef.current && (d.riskLevel === 'HIGH' || d.riskLevel === 'MEDIUM')) {
          showNotification(
            d.riskLevel === 'HIGH' ? '🚨 High Threat Level Detected' : '⚠️ Safety Warning',
            d.smartQuestion.question,
            'safeguard-risk'
          );
        }
      } else {
        setSmartQuestion(null);
        setRecommendation(null);
      }

      prevRiskRef.current = d.riskLevel;
      computePredictions(d);

      const entry = { riskLevel: d.riskLevel, riskScore: d.riskScore, headline: d.smartQuestion?.question || (d.riskLevel === 'LOW' ? 'All clear' : 'Risk detected'), weather: d.weather?.condition, timeHour: d.timeHour, timestamp: new Date().toISOString() };
      const updated = [entry, ...log].slice(0, 30);
      setLog(updated);
      localStorage.setItem(LOG_KEY, JSON.stringify(updated));
    } catch {
      const hour = now24();
      let score = 0;
      if (hour >= 22 || hour < 5) score += 35; else if (hour >= 20) score += 25;
      const wc = weather?.condition || 'Clear';
      if (wc === 'Stormy') score += 25; else if (wc === 'Rainy') score += 15;
      if (companion === 'Alone') score += 15;
      score = Math.min(100, score);
      const level = score >= 60 ? 'HIGH' : score >= 35 ? 'MEDIUM' : 'LOW';
      const fallback = { riskScore: score, riskLevel: level, factors: [], weather: weather || { condition: 'Clear', temp: 28 }, timeHour: hour, transport: 'Available', scheduleDeviation: 0, timestamp: new Date().toISOString() };

      if (level !== 'LOW') {
        const q = { question: `It's ${hour}:00 with ${wc.toLowerCase()} weather. Are you currently safe on your route?`, options: [
          { label: 'Yes, I am safe in transit', recommendation: 'Share your location with a trusted contact.' },
          { label: 'No, I feel unsafe / need help', recommendation: 'Move toward a well-lit area or nearest open store/station.' },
          { label: "I am staying put indoors", recommendation: 'Stay indoors until morning or transport arrives.' },
        ]};
        setSmartQuestion(q);
        if (level !== prevRiskRef.current) showNotification('⚠️ Safety Alert', q.question, 'safeguard-risk');
      }

      prevRiskRef.current = level;
      setMonitorData(fallback);
      setLastMonitorTime(new Date().toISOString());
    }
    setMonitorLoading(false);
  }, [gps, companion, activity, user, weather, log, monitorLoading]);

  // Auto-start Monitor
  useEffect(() => {
    if (!user) return;
    const t = setTimeout(runMonitor, 1500);
    monitorRef.current = setInterval(runMonitor, MONITOR_MS);
    return () => { clearTimeout(t); clearInterval(monitorRef.current); };
  }, [user]);

  useEffect(() => { if (user && monitorData) runMonitor(); }, [companion, activity, userType]);

  // AI PREDICTIONS ENGINE
  function computePredictions(data) {
    const insights = [];
    const hour = data.timeHour;
    const w = data.weather?.condition || 'Clear';
    const dev = data.scheduleDeviation || 0;
    const today = todayName();
    const todaySched = weeklySchedule[today];

    if (hour >= 18 && hour < 20) {
      insights.push({ icon: '🌆', type: 'warning', title: 'Dusk Commute Window', text: 'Daylight is fading. Plan your travel home before full darkness.' });
    } else if (hour >= 20 && hour < 22) {
      insights.push({ icon: '🌙', type: 'alert', title: 'Late Travel Window', text: 'Transit options reduce after 8 PM. Check schedule or rideshare availability.' });
    } else if (hour >= 22 || hour < 5) {
      insights.push({ icon: '🚨', type: 'danger', title: 'Night Hours (High Risk)', text: 'Elevated threat window for solo travelers. Use safety timer or request a escort.' });
    }

    if (w === 'Rainy' || w === 'Stormy') {
      insights.push({ icon: '⛈️', type: 'alert', title: 'Adverse Weather Active', text: `${w} weather detected. Poor road traction & reduced visibility.` });
    } else if (w === 'Foggy') {
      insights.push({ icon: '🌫️', type: 'warning', title: 'Low Visibility Fog', text: 'Foggy conditions. Stick to well-lit main thoroughfares.' });
    }

    if (dev >= 3) {
      insights.push({ icon: '⏰', type: 'danger', title: `${dev}h Past Expected Schedule`, text: `You were expected home/departed at ${todaySched?.departureHour || 18}:00. Emergency contacts may be notified.` });
    } else if (dev >= 1) {
      insights.push({ icon: '⏰', type: 'warning', title: `${dev}h Overdue Past Routine`, text: 'You are past your usual schedule return time.' });
    }

    if (companion === 'Alone' && hour >= 20) {
      insights.push({ icon: '👤', type: 'alert', title: 'Solo Late Commute', text: 'Solo travel after 8 PM increases vulnerability. Activate Safety Timer.' });
    }

    if (data.riskLevel === 'LOW' && insights.length === 0) {
      insights.push({ icon: '✅', type: 'safe', title: 'Route All Clear', text: 'No threat factors detected. Safe to travel.' });
    }

    setPredictions(insights);
  }

  // SAFETY TIMER (DEAD-MAN'S SWITCH)
  const startSafetyTimer = (mins) => {
    setTimerMins(mins);
    setTimerRemainingSecs(mins * 60);
    setTimerActive(true);

    fetch(`${API}/api/safety/timer/start`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user?.email, durationMins: mins, purpose: timerPurpose })
    }).catch(() => {});

    showNotification('⏱️ Safety Timer Started', `You set a ${mins}-minute safety timer for "${timerPurpose}". Tap "I'm Safe" when you arrive!`, 'timer');
  };

  const cancelSafetyTimer = () => {
    setTimerActive(false);
    setTimerRemainingSecs(0);

    fetch(`${API}/api/safety/timer/cancel`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user?.email })
    }).catch(() => {});

    showNotification('✅ Marked Safe', 'Safety timer disarmed. Stay safe!', 'timer');
  };

  // Timer countdown effect
  useEffect(() => {
    if (!timerActive) return;

    timerIntervalRef.current = setInterval(() => {
      setTimerRemainingSecs(prev => {
        if (prev <= 1) {
          clearInterval(timerIntervalRef.current);
          setTimerActive(false);
          // AUTO TRIGGER EMERGENCY SOS WHEN TIMER EXPIRES
          handleSOS();
          alert('🚨 SAFETY TIMER EXPIRED! Auto-triggering Emergency SOS broadcast to your contact.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerIntervalRef.current);
  }, [timerActive]);

  // DETERRENT TOOLS: Fake Call & Siren
  const toggleFakeCall = () => setFakeCallActive(!fakeCallActive);

  const toggleSiren = () => {
    if (sirenActive) {
      setSirenActive(false);
      if (sirenAudioRef.current) sirenAudioRef.current.pause();
    } else {
      setSirenActive(true);
      try {
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/995/995-preview.mp3');
        audio.loop = true;
        audio.play().catch(() => {});
        sirenAudioRef.current = audio;
      } catch {}
    }
  };

  // Smart question response
  const handleRespond = async (option, idx) => {
    setRespondingIdx(idx);
    try {
      const r = await fetch(`${API}/api/safety/respond`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ context: { timeHour: monitorData?.timeHour, weather: monitorData?.weather?.condition, transport: monitorData?.transport }, userResponse: option.label, selectedOption: option }) });
      const d = await r.json();
      setRecommendation(d.recommendation || option.recommendation);
    } catch {
      setRecommendation(option.recommendation);
    }
    setSmartQuestion(null);
    setRespondingIdx(null);
  };

  // Schedule Save
  const updateDay = (day, field, value) => {
    setWeeklySchedule(prev => ({ ...prev, [day]: { ...prev[day], [field]: field === 'enabled' ? value : (field === 'notes' || field === 'label' ? value : Number(value)) } }));
  };

  const saveSchedule = async () => {
    setScheduleSaving(true);
    try { await fetch(`${API}/api/user/schedule`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user?.email, weeklySchedule, userType }) }); } catch {}
    setScheduleEditing(false);
    setScheduleSaving(false);
  };

  // SOS
  const triggerNativeSms = (phone, lat, lon) => {
    if (!phone || phone === 'Not set') return;
    const clean = phone.replace(/[^+\d]/g, '');
    const mapsLink = (lat && lon) ? `https://www.google.com/maps?q=${lat},${lon}` : 'Location unavailable';
    const text = encodeURIComponent(`🚨 EMERGENCY SOS from ${user?.fullName || 'Citizen'}\n📍 Live GPS: ${mapsLink}\n⏰ Time: ${nowTime()}\nPlease help immediately!`);
    const uri = `sms:${clean}?body=${text}`;
    try { window.location.href = uri; } catch (_) {}
  };

  const handleSOS = () => {
    setSosActive(true);
    try { const a = new Audio('https://assets.mixkit.co/active_storage/sfx/995/995-preview.mp3'); a.loop = true; a.play().catch(() => {}); } catch {}
    showNotification('🚨 SOS ACTIVATED', `Alerting ${user?.emergencyContactName || 'Emergency Contact'}.`, 'sos');

    const dispatch = async (lat, lng) => {
      try {
        const r = await fetch(`${API}/api/safety/sos`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ latitude: lat, longitude: lng, emergencyContact: user?.emergencyContactPhone, email: user?.email, userName: user?.fullName }),
        });
        const d = await r.json();
        if (d.cleanPhone || user?.emergencyContactPhone) triggerNativeSms(user?.emergencyContactPhone, lat, lng);
      } catch {
        triggerNativeSms(user?.emergencyContactPhone, lat, lng);
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        p => dispatch(p.coords.latitude, p.coords.longitude),
        () => dispatch(gps.lat, gps.lon)
      );
    } else dispatch(gps.lat, gps.lon);
  };

  // Wellness
  const analyzeHealth = async () => {
    setHealthLoading(true);
    try { const r = await fetch(`${API}/api/health/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sleepHours: sleep, water, exerciseDays: exercise, screenHours: screen }) }); setHealthResult(await r.json()); }
    catch { setHealthResult({ question: 'Are you feeling fatigued today?', recommendation: 'Try a 10-min walk after dinner.' }); }
    setHealthLoading(false);
  };

  const clearLog = () => { setLog([]); localStorage.removeItem(LOG_KEY); };
  const handleLogout = () => { localStorage.removeItem('safeguard_user'); setUser(null); setSosActive(false); setMonitorData(null); clearInterval(monitorRef.current); };

  if (!user) return <AuthView onSuccess={setUser} />;

  const initials = user.fullName ? user.fullName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : '??';
  const riskLevel = monitorData?.riskLevel?.toLowerCase() || 'low';
  const isHighRisk = riskLevel === 'high' || sosActive || sirenActive;
  const today = todayName();
  const todaySched = weeklySchedule[today];

  const formatSecs = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;

  return (
    <div className={`app-shell${isHighRisk ? ' danger' : ''}${sirenActive ? ' strobe-active' : ''}`}>
      <div className="bg-orb bg-orb-1" />
      <div className="bg-orb bg-orb-2" />

      {/* FAKE CALL SIMULATOR OVERLAY */}
      {fakeCallActive && (
        <div className="fake-call-overlay">
          <div className="fake-call-avatar">👤</div>
          <div className="fake-call-name">Mom (Home)</div>
          <div className="fake-call-sub">Incoming Voice Call...</div>
          <div className="fake-call-actions">
            <button className="fake-call-btn decline" onClick={toggleFakeCall}>📵 Decline</button>
            <button className="fake-call-btn accept" onClick={() => alert('Call connected — pretend to talk to stay safe!')}>📞 Answer</button>
          </div>
        </div>
      )}

      <div className="page-wrapper">

        {/* HEADER */}
        <div className="app-header">
          <div className="brand-row">
            <div className="brand-icon">🛡️</div>
            <div className="brand-name">SAFEGUARD<span>.AI</span></div>
          </div>
          <div className="brand-tagline">AUTONOMOUS CITIZEN SAFETY ENGINE</div>
          <div className="user-bar">
            <div className="user-info">
              <div className="user-avatar">{initials}</div>
              <div>
                <div className="user-name">{user.fullName} <span className="persona-tag">{userType}</span></div>
                <div className="user-emergency">Contact: {user.emergencyContactName || 'Not set'} ({user.emergencyContactPhone || 'N/A'})</div>
              </div>
            </div>
            <button className="btn-ghost" onClick={handleLogout}>Logout</button>
          </div>
        </div>

        {/* LIVE STATUS BAR */}
        <div className="live-status-bar">
          <div className="status-cell">
            <div className="status-icon">⏰</div>
            <div className="status-value">{clock}</div>
            <div className="status-label">{timeLabel(now24())}</div>
          </div>
          <div className="status-cell">
            <div className="status-icon">{gps.status === 'active' ? '📍' : '⚠️'}</div>
            <div className="status-value">{gps.lat ? `${gps.lat.toFixed(2)},${gps.lon.toFixed(2)}` : 'N/A'}</div>
            <div className="status-label">GPS {gps.status}</div>
          </div>
          <div className="status-cell">
            <div className="status-icon">{weather?.condition === 'Rainy' ? '🌧️' : weather?.condition === 'Stormy' ? '⛈️' : weather?.condition === 'Foggy' ? '🌫️' : weather?.condition === 'Cloudy' ? '☁️' : '☀️'}</div>
            <div className="status-value">{weather?.temp ?? '--'}°C</div>
            <div className="status-label">{weather?.condition || 'Loading'}</div>
          </div>
          <div className={`status-cell risk-${riskLevel}`}>
            <div className="status-icon">{riskLevel === 'high' ? '🔴' : riskLevel === 'medium' ? '🟡' : '🟢'}</div>
            <div className="status-value">{monitorData?.riskScore ?? '--'}</div>
            <div className="status-label">{(monitorData?.riskLevel || 'SCAN').toUpperCase()}</div>
          </div>
        </div>

        {/* MONITOR INDICATOR */}
        <div className="monitor-indicator">
          <span className={`monitor-pulse ${riskLevel}`} />
          {monitorLoading ? 'Scanning environment...' : lastMonitorTime ? `Last scan: ${ago(lastMonitorTime)} · Auto-scan active` : 'Initializing...'}
        </div>

        {/* DEAD-MAN'S SWITCH / SAFETY TIMER WIDGET */}
        <div className="glass-card mb-4" style={{ padding: 16 }}>
          <div className="section-header" style={{ marginBottom: 10, paddingBottom: 8 }}>
            <div className="section-icon amber">⏱️</div>
            <div>
              <div className="section-title">Dead-Man's Safety Timer</div>
              <div className="section-subtitle">Auto-triggers SOS if you don't tap "I'm Safe" before timer expires</div>
            </div>
          </div>

          {timerActive ? (
            <div className="timer-active-box">
              <div className="timer-countdown">{formatSecs(timerRemainingSecs)}</div>
              <div className="timer-purpose">Active for: "{timerPurpose}"</div>
              <button className="btn-primary" style={{ background: 'linear-gradient(135deg, #059669, #10b981)', marginTop: 10 }} onClick={cancelSafetyTimer}>
                ✅ I AM SAFE — DISARM TIMER
              </button>
            </div>
          ) : (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 10 }}>
                <button className="btn-ghost" onClick={() => startSafetyTimer(15)}>15 min</button>
                <button className="btn-ghost" onClick={() => startSafetyTimer(30)}>30 min</button>
                <button className="btn-ghost" onClick={() => startSafetyTimer(45)}>45 min</button>
                <button className="btn-ghost" onClick={() => startSafetyTimer(60)}>60 min</button>
              </div>
              <input className="form-input" value={timerPurpose} onChange={e => setTimerPurpose(e.target.value)} placeholder="Trip purpose (e.g. Walking home from metro)" />
            </div>
          )}
        </div>

        {/* SOS & DETERRENT TOOLS */}
        <div className="sos-section">
          <button className={`sos-button${sosActive ? ' active' : ' idle'}`} onClick={sosActive ? undefined : handleSOS}>
            {sosActive ? '🚨 SOS TRANSMITTING...' : `⚠️ EMERGENCY SOS — NOTIFY ${(user.emergencyContactName || 'CONTACT').toUpperCase()}`}
          </button>

          {/* Quick Deterrents */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
            <button className="btn-ghost" style={{ background: 'rgba(59,130,246,0.1)', borderColor: 'rgba(59,130,246,0.3)', color: '#93c5fd' }} onClick={toggleFakeCall}>
              📞 Simulate Fake Incoming Call
            </button>
            <button className="btn-ghost" style={{ background: sirenActive ? 'rgba(239,68,68,0.2)' : 'rgba(245,158,11,0.1)', borderColor: sirenActive ? '#ef4444' : 'rgba(245,158,11,0.3)', color: sirenActive ? '#fca5a5' : '#fcd34d' }} onClick={toggleSiren}>
              {sirenActive ? '🔊 STOP Deterrent Siren' : '🚨 Loud Siren & Strobe'}
            </button>
          </div>

          {sosActive && (
            <div className="smart-alert" style={{ marginTop: 12, borderColor: '#ef4444', background: 'rgba(239,68,68,0.12)' }}>
              <div className="smart-alert-header" style={{ color: '#ef4444' }}>🚨 EMERGENCY SOS PROTOCOL ENGAGED</div>
              <div style={{ fontSize: 13, color: 'var(--text-primary)', marginBottom: 12 }}>
                Live GPS location & emergency message ready. Contacting <strong>{user.emergencyContactName} ({user.emergencyContactPhone})</strong>.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <a href={`sms:${(user.emergencyContactPhone || '').replace(/[^+\d]/g, '')}?body=${encodeURIComponent(`🚨 EMERGENCY SOS from ${user.fullName}!\nLocation: https://maps.google.com/?q=${gps.lat || 13.08},${gps.lon || 80.27}\nPlease help!`)}`} className="btn-primary" style={{ background: 'linear-gradient(135deg,#059669,#10b981)', textDecoration: 'none', textAlign: 'center', fontSize: 12, padding: '10px 8px' }}>
                  📱 Send SMS Now
                </a>
                <a href={`tel:${user.emergencyContactPhone}`} className="btn-primary" style={{ background: 'linear-gradient(135deg,#2563eb,#3b82f6)', textDecoration: 'none', textAlign: 'center', fontSize: 12, padding: '10px 8px' }}>
                  📞 Call {user.emergencyContactName || 'Contact'}
                </a>
              </div>
            </div>
          )}
        </div>

        {/* SMART QUESTION ALERT */}
        {smartQuestion && !recommendation && (
          <div className={`smart-alert${riskLevel === 'medium' ? ' medium-alert' : ''}`} style={{ marginBottom: 16 }}>
            <div className={`smart-alert-header${riskLevel === 'medium' ? ' medium' : ''}`}>
              <span>{riskLevel === 'high' ? '🚨' : '⚠️'}</span> PROACTIVE AI SAFETY ALERT
            </div>
            <div className="smart-question-text">"{smartQuestion.question}"</div>
            <div className="smart-options">
              {smartQuestion.options.map((opt, i) => (
                <button key={i} className={`smart-option-btn${opt.label.toLowerCase().includes('no') ? ' danger' : ''}`} onClick={() => handleRespond(opt, i)} disabled={respondingIdx !== null}>
                  {respondingIdx === i ? '⏳ Processing...' : opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* RECOMMENDATION */}
        {recommendation && (
          <div className="recommendation-card" style={{ marginBottom: 16 }}>
            <div className="recommendation-label">✅ AI Safety Recommendation</div>
            <div className="recommendation-text">{recommendation}</div>
            <button className="btn-ghost" style={{ marginTop: 12 }} onClick={() => setRecommendation(null)}>Dismiss</button>
          </div>
        )}

        {/* NAV TABS */}
        <div className="nav-tabs" style={{ flexWrap: 'wrap' }}>
          <button className={`nav-tab${tab === 'monitor' ? ' active-blue' : ''}`} onClick={() => setTab('monitor')}>🔄 Monitor</button>
          <button className={`nav-tab${tab === 'havens' ? ' active-green' : ''}`} onClick={() => setTab('havens')}>🗺️ Safe Zones</button>
          <button className={`nav-tab${tab === 'proactive' ? ' active-amber' : ''}`} onClick={() => setTab('proactive')}>🤖 Ask Machine</button>
          <button className={`nav-tab${tab === 'predictions' ? ' active-amber' : ''}`} onClick={() => setTab('predictions')}>🧠 AI Radar</button>
          <button className={`nav-tab${tab === 'schedule' ? ' active-amber' : ''}`} onClick={() => setTab('schedule')}>📅 Routine</button>
          <button className={`nav-tab${tab === 'history' ? ' active-blue' : ''}`} onClick={() => setTab('history')}>📋 Log</button>
        </div>

        {/* ═══ TAB: MONITOR ═══ */}
        {tab === 'monitor' && (
          <div>
            <div className="glass-card">
              <div className="section-header">
                <div className="section-icon blue">🔍</div>
                <div><div className="section-title">Live Risk Assessment</div><div className="section-subtitle">Real-time signal engine tailored for {userType}s</div></div>
              </div>

              <div className="risk-gauge-container">
                <div className={`risk-gauge-number ${riskLevel}`}>{monitorData?.riskScore ?? '--'}</div>
                <div className="risk-gauge-label">Threat Index / 100</div>
                <div className={`risk-badge-pill ${riskLevel}`}><span className="risk-badge-dot" />{(monitorData?.riskLevel || 'SCANNING').toUpperCase()}</div>
              </div>

              <div className="risk-bar-track"><div className={`risk-bar-fill ${riskLevel}`} style={{ width: `${monitorData?.riskScore || 0}%` }} /></div>

              {monitorData?.factors?.length > 0 && (
                <div className="factors-list">{monitorData.factors.map((f, i) => <span className="factor-tag" key={i}>{f}</span>)}</div>
              )}

              {monitorData?.scheduleDeviation >= 1 && (
                <div className="schedule-anomaly"><span>⏰</span>Overdue: {monitorData.scheduleDeviation}h past expected departure schedule ({todaySched?.departureHour || 18}:00)</div>
              )}

              <div style={{ marginTop: 16 }}>
                <div style={{ marginBottom: 10 }}>
                  <div className="form-label" style={{ marginBottom: 6 }}>👤 Profile Persona</div>
                  <Pills options={PERSONAS} value={userType} onChange={setUserType} />
                </div>
                <div style={{ marginBottom: 10 }}>
                  <div className="form-label" style={{ marginBottom: 6 }}>👥 Travel Companion</div>
                  <Pills options={['Alone', 'With colleague', 'With group']} value={companion} onChange={setCompanion} />
                </div>
                <div>
                  <div className="form-label" style={{ marginBottom: 6 }}>📚 Current Activity</div>
                  <Pills options={['Working late', 'Night Shift', 'Commute Home', 'Outing']} value={activity} onChange={setActivity} />
                </div>
              </div>

              <button className="btn-primary" style={{ marginTop: 16 }} onClick={runMonitor} disabled={monitorLoading}>
                {monitorLoading ? <><div className="spinner" /> Scanning...</> : '🔄 Run Manual Scan'}
              </button>
            </div>
          </div>
        )}

        {/* ═══ TAB: SAFE ZONES / HAVENS RADAR ═══ */}
        {tab === 'havens' && (
          <div className="glass-card">
            <div className="section-header" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="section-icon green">🗺️</div>
                <div>
                  <div className="section-title">Emergency Safe Havens Radar & Near Place Routes</div>
                  <div className="section-subtitle">GPS-verified police stations, 24/7 emergency hospitals, transit & fuel hubs near you</div>
                </div>
              </div>
              <button className="haven-btn map" onClick={fetchSafeHavens} disabled={havensLoading} style={{ width: 'auto', padding: '6px 14px' }}>
                🔄 Refresh Radar
              </button>
            </div>

            {/* Filter Pills */}
            <div className="pill-row" style={{ marginTop: 16, marginBottom: 18 }}>
              {['ALL', 'Police', 'Hospital', 'Pharmacy', 'Fuel', 'Transit'].map(f => (
                <button
                  key={f}
                  type="button"
                  className={`pill${havenFilter === f ? ' selected' : ''}`}
                  onClick={() => setHavenFilter(f)}
                >
                  {f === 'ALL' ? '🌐 All Havens' : f === 'Police' ? '👮 Police' : f === 'Hospital' ? '🏥 Hospitals' : f === 'Pharmacy' ? '💊 Pharmacies' : f === 'Fuel' ? '⛽ Fuel Hubs' : '🚉 Transit'}
                </button>
              ))}
            </div>

            {selectedHavenRoute && (
              <div className="risk-banner high" style={{ marginBottom: 16, borderLeft: '4px solid #22c55e', background: 'rgba(34,197,94,0.12)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <div style={{ fontWeight: 700, color: '#4ade80', fontSize: '1rem' }}>📍 Active Route Target: {selectedHavenRoute.name}</div>
                    <div style={{ fontSize: '0.85rem', color: '#cbd5e1', marginTop: 2 }}>
                      {selectedHavenRoute.distKm} km away • 🚶 {selectedHavenRoute.walkTimeMins || Math.round((selectedHavenRoute.distKm / 4.5) * 60)} min walk • 🚗 {selectedHavenRoute.driveTimeMins || Math.max(1, Math.round((selectedHavenRoute.distKm / 30) * 60))} min drive
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="haven-btn map" style={{ width: 'auto', padding: '6px 14px' }} onClick={() => window.open(selectedHavenRoute.navUrl || `https://www.google.com/maps/dir/?api=1&destination=${selectedHavenRoute.lat},${selectedHavenRoute.lon}`)}>
                      🗺️ Open Google Maps Route
                    </button>
                    <button className="haven-btn map" style={{ width: 'auto', padding: '6px 14px', background: 'rgba(255,255,255,0.1)' }} onClick={() => setSelectedHavenRoute(null)}>
                      ✖️ Clear Target
                    </button>
                  </div>
                </div>
              </div>
            )}

            {havensLoading ? (
              <div className="log-empty"><div className="spinner" /> Scanning nearby emergency zones & calculating route ETAs...</div>
            ) : havens.length === 0 ? (
              <div className="log-empty">No safe zones fetched. GPS active: {gps.lat ? 'Yes' : 'No'}</div>
            ) : (
              <div className="havens-list">
                {havens
                  .filter(h => havenFilter === 'ALL' || (h.type && h.type.toLowerCase().includes(havenFilter.toLowerCase())) || (h.name && h.name.toLowerCase().includes(havenFilter.toLowerCase())))
                  .map(h => (
                    <div className="haven-card" key={h.id} style={{ flexWrap: 'wrap', padding: '16px 18px', gap: 12 }}>
                      <div className="haven-icon" style={{ fontSize: '1.8rem', background: 'rgba(34,197,94,0.15)', padding: 12, borderRadius: 12 }}>{h.icon || '🛡️'}</div>
                      <div className="haven-info" style={{ flex: 1, minWidth: 220 }}>
                        <div className="haven-title" style={{ fontSize: '1.05rem', fontWeight: 700 }}>{h.name}</div>
                        <div className="haven-type" style={{ marginTop: 2, fontSize: '0.85rem', color: '#94a3b8' }}>
                          <span style={{ color: '#60a5fa', fontWeight: 600 }}>{h.type}</span> · {h.distKm} km away {h.open24h ? '· 🟢 24/7 Open' : ''}
                        </div>
                        <div style={{ display: 'flex', gap: 14, marginTop: 6, fontSize: '0.82rem', color: '#cbd5e1' }}>
                          <span>🚶 {h.walkTimeMins || Math.round((h.distKm / 4.5) * 60)} min walk</span>
                          <span>🚗 {h.driveTimeMins || Math.max(1, Math.round((h.distKm / 30) * 60))} min drive</span>
                        </div>
                      </div>
                      <div className="haven-actions" style={{ gap: 8 }}>
                        <button className="haven-btn map" title="Navigate Turn-by-Turn Route" onClick={() => { setSelectedHavenRoute(h); window.open(h.navUrl || `https://www.google.com/maps/dir/?api=1&destination=${h.lat || 13.08},${h.lon || 80.27}`); }}>
                          📍 Navigate Route
                        </button>
                        <button className="haven-btn call" onClick={() => window.open(`tel:${h.phone}`)}>
                          📞 Call {h.phone}
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* ═══ TAB: PROACTIVE DOMAIN MACHINE ═══ */}
        {tab === 'proactive' && (() => {
          // Offline-first proactive engine — runs entirely in-browser, no network needed
          const offlineProactive = (domain) => {
            const name = (user?.fullName || 'Friend').split(' ')[0];
            const hour = now24();
            if (domain === 'Academics') {
              const att = Number(attendancePct);
              const assign = Number(dueAssignments);
              return {
                domain, riskLevel: att < 75 ? 'MEDIUM' : 'LOW',
                question: `Hello ${name}! Your attendance is at ${att}% and you have ${assign} assignment(s) due within 48 hours. Would you like a focused study schedule before deadline pressure builds up?`,
                options: [
                  { label: '📖 Start 45-min Study Sprint now', recommendation: `Sprint started, ${name}! Work on your top-priority assignment first. Use Pomodoro: 25 min focus → 5 min break.` },
                  { label: '⏰ Set reminder for 7:00 PM tonight', recommendation: `Reminder locked at 7:00 PM, ${name}. Review lecture notes before the session.` },
                  { label: '✅ I am fully prepared already', recommendation: `Great, ${name}! Keep attendance above 75% — you need ${Math.max(0, Math.ceil(0.75 * 80 - (att / 100) * 80))} more classes to maintain eligibility.` },
                ]
              };
            }
            if (domain === 'Health') {
              const slp = Number(proactiveSleepHours);
              return {
                domain, riskLevel: slp < 6 ? 'MEDIUM' : 'LOW',
                question: `Hello ${name}! You logged only ${slp}h of sleep last night${hour > 18 ? ' and you have had a long screen day' : ''}. Would you like a recovery plan to prevent burnout before it happens?`,
                options: [
                  { label: '💧 Enable Hydration & Recovery Plan', recommendation: `Recovery active, ${name}! Drink 500ml water now. Schedule a 20-min power nap before 4 PM. Dim your screen after 9 PM.` },
                  { label: '🏃 Log a 10-min Walk & Stretch', recommendation: `Excellent, ${name}! A 10-min walk boosts alertness by 25% and reduces eye strain significantly.` },
                  { label: '😊 I feel energetic and alert', recommendation: `Noted, ${name}! Stay hydrated. Aim for 7+ hours tonight to maintain peak performance.` },
                ]
              };
            }
            if (domain === 'Logistics') {
              const peak = hour >= 17 && hour <= 19;
              return {
                domain, riskLevel: 'MEDIUM',
                question: `Hi ${name}! ${peak ? 'Campus shuttle queue peaks at 5:30 PM (85% capacity). Canteen wait is ~25 mins.' : 'Moderate queue levels on campus routes detected.'} What is your plan?`,
                options: [
                  { label: '🚶 Take 8-min Green Walking Path', recommendation: `Smart choice, ${name}! Green path (8 min) bypasses all queues and burns ~45 kcal. Use the East Gate exit.` },
                  { label: '🚌 Pre-book Priority Shuttle Seat', recommendation: `Shuttle noted, ${name}. Arrive 3 minutes early at North Gate stop.` },
                  { label: `⏳ Wait for off-peak (${hour >= 18 ? '7:00' : '6:15'} PM)`, recommendation: `Smart timing, ${name}. Shuttle wait drops below 2 min at ${hour >= 18 ? '7:00' : '6:15'} PM.` },
                ]
              };
            }
            // Safety (default)
            const riskScore = (hour >= 22 || hour < 5) ? 70 : hour >= 20 ? 45 : 10;
            const riskLvl = riskScore >= 60 ? 'HIGH' : riskScore >= 35 ? 'MEDIUM' : 'LOW';
            return {
              domain: 'Safety', riskLevel: riskLvl,
              question: `Hello ${name}! It is ${hour}:00${weather?.condition && weather.condition !== 'Clear' ? ` with ${weather.condition.toLowerCase()} conditions` : ''}. ${riskLvl !== 'LOW' ? 'Your safety signals need attention.' : 'All safety signals are clear.'} Are you currently safe on your route?`,
              options: [
                { label: '✅ Yes, I am safe in transit', recommendation: `Great, ${name}! Share your live location with ${user?.emergencyContactName || 'a trusted contact'} and stay alert until you arrive home.` },
                { label: '⚠️ No, I feel unsafe or need help', recommendation: `Stay calm, ${name}. Move to the nearest police station, 24/7 store, or well-lit area. Check the Safe Zones tab for the nearest emergency haven.` },
                { label: '🏠 I am staying put indoors', recommendation: `Glad you are safe indoors, ${name}! Let ${user?.emergencyContactName || 'your emergency contact'} know you have checked in safely.` },
              ]
            };
          };

          const runProactive = async () => {
            setProactiveLoading(true);
            setProactiveAnswer(null);
            setProactiveResult(null);
            try {
              const controller = new AbortController();
              const tid = setTimeout(() => controller.abort(), 4000);
              const r = await fetch(`${API}/api/domain/proactive`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ domain: proactiveDomain, userName: user?.fullName, userType: user?.userType, email: user?.email, attendancePct, dueAssignments, sleepHours: proactiveSleepHours }),
                signal: controller.signal,
              });
              clearTimeout(tid);
              const d = await r.json();
              setProactiveResult(d);
            } catch {
              setProactiveResult(offlineProactive(proactiveDomain));
            }
            setProactiveLoading(false);
          };

          const domainMeta = {
            Academics: { icon: '🎓', color: '#818cf8', bg: 'rgba(129,140,248,0.12)', border: 'rgba(129,140,248,0.3)', desc: 'Ask before attendance drops, deadlines hit, or exam pressure builds' },
            Health:    { icon: '💊', color: '#34d399', bg: 'rgba(52,211,153,0.12)', border: 'rgba(52,211,153,0.3)', desc: 'Detect fatigue, hydration gaps and burnout signals before they occur' },
            Safety:    { icon: '🛡️', color: '#60a5fa', bg: 'rgba(96,165,250,0.12)', border: 'rgba(96,165,250,0.3)', desc: 'Proactive safety check-ins for late travel, adverse weather and lone commutes' },
            Logistics: { icon: '🚌', color: '#fbbf24', bg: 'rgba(251,191,36,0.12)', border: 'rgba(251,191,36,0.3)', desc: 'Predict shuttle queues, canteen rush and route congestion before you leave' },
          };
          const meta = domainMeta[proactiveDomain];
          const risk = (proactiveResult?.riskLevel || '').toLowerCase();
          const riskColor = risk === 'high' ? '#f87171' : risk === 'medium' ? '#fbbf24' : '#4ade80';
          const riskBorder = risk === 'high' ? 'rgba(239,68,68,0.4)' : risk === 'medium' ? 'rgba(245,158,11,0.4)' : 'rgba(34,197,94,0.3)';
          const riskBg = risk === 'high' ? 'rgba(239,68,68,0.08)' : risk === 'medium' ? 'rgba(245,158,11,0.08)' : 'rgba(34,197,94,0.06)';

          return (
            <div className="glass-card">
              {/* Header */}
              <div className="section-header">
                <div className="section-icon amber">🤖</div>
                <div>
                  <div className="section-title">Proactive Intelligence Machine</div>
                  <div className="section-subtitle">Asks smart questions BEFORE a problem happens · {isOnline ? '🟢 Online + Offline ready' : '🔴 Offline Mode (local engine active)'}</div>
                </div>
              </div>

              {/* Hackathon badge */}
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '14px 0 18px', padding: '12px 14px', borderRadius: 12, background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.25)' }}>
                <span style={{ fontSize: '1.2rem', flexShrink: 0 }}>🏆</span>
                <div>
                  <div style={{ fontWeight: 700, color: '#c7d2fe', fontSize: '0.85rem', marginBottom: 3 }}>OBLIVION '26 · Problem Statement — Team 3</div>
                  <div style={{ color: '#a5b4fc', fontSize: '0.79rem', lineHeight: 1.5 }}>"Most campus systems only record what already happened (attendance, marks, complaints). This machine asks a smart question or makes a small recommendation <em>before</em> a problem happens — in any domain."</div>
                </div>
              </div>

              {/* Domain selector */}
              <div className="form-label" style={{ marginBottom: 10 }}>Select Domain</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 18 }}>
                {Object.entries(domainMeta).map(([d, m]) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => { setProactiveDomain(d); setProactiveResult(null); setProactiveAnswer(null); }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4, padding: '14px 14px', borderRadius: 12, border: `1.5px solid ${proactiveDomain === d ? m.border : 'rgba(255,255,255,0.08)'}`, background: proactiveDomain === d ? m.bg : 'rgba(255,255,255,0.03)', cursor: 'pointer', transition: 'all 0.2s ease', color: 'var(--text-primary)', textAlign: 'left' }}
                  >
                    <span style={{ fontSize: '1.5rem' }}>{m.icon}</span>
                    <span style={{ fontWeight: 700, color: proactiveDomain === d ? m.color : 'var(--text-secondary)', fontSize: '0.93rem' }}>{d}</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>{m.desc}</span>
                  </button>
                ))}
              </div>

              {/* Domain-specific context inputs */}
              {proactiveDomain === 'Academics' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16, padding: '14px', borderRadius: 12, background: 'rgba(129,140,248,0.06)', border: '1px solid rgba(129,140,248,0.2)' }}>
                  <div>
                    <label className="form-label">📊 Current Attendance %</label>
                    <input className="form-input" type="number" min="0" max="100" value={attendancePct} onChange={e => setAttendancePct(e.target.value)} />
                    {attendancePct < 75 && <div style={{ color: '#f87171', fontSize: '0.78rem', marginTop: 4 }}>⚠️ Below 75% — eligibility at risk</div>}
                  </div>
                  <div>
                    <label className="form-label">📝 Assignments Due (48h)</label>
                    <input className="form-input" type="number" min="0" max="20" value={dueAssignments} onChange={e => setDueAssignments(e.target.value)} />
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: 4 }}>pending submissions</div>
                  </div>
                </div>
              )}
              {proactiveDomain === 'Health' && (
                <div style={{ marginBottom: 16, padding: '14px', borderRadius: 12, background: 'rgba(52,211,153,0.06)', border: '1px solid rgba(52,211,153,0.2)' }}>
                  <label className="form-label">😴 Last Night Sleep Duration (hours)</label>
                  <input className="form-input" type="number" min="0" max="12" step="0.5" value={proactiveSleepHours} onChange={e => setProactiveSleepHours(e.target.value)} style={{ marginBottom: 6 }} />
                  {proactiveSleepHours < 6 && <div style={{ color: '#f87171', fontSize: '0.78rem' }}>⚠️ Sleep deficit — fatigue & burnout risk elevated</div>}
                  {proactiveSleepHours >= 7 && <div style={{ color: '#4ade80', fontSize: '0.78rem' }}>✅ Healthy sleep logged</div>}
                </div>
              )}
              {proactiveDomain === 'Logistics' && (
                <div style={{ marginBottom: 16, padding: '12px 14px', borderRadius: 12, background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)', fontSize: '0.82rem', color: '#fbbf24' }}>
                  <span style={{ fontWeight: 600 }}>📡 Live campus signals:</span>
                  <span style={{ color: 'var(--text-secondary)', marginLeft: 8 }}>Shuttle queue · Canteen rush · Route congestion — evaluated from your current time ({now24()}:00)</span>
                </div>
              )}
              {proactiveDomain === 'Safety' && (
                <div style={{ marginBottom: 16, padding: '12px 14px', borderRadius: 12, background: 'rgba(96,165,250,0.06)', border: '1px solid rgba(96,165,250,0.2)', fontSize: '0.82rem', color: '#93c5fd' }}>
                  <span style={{ fontWeight: 600 }}>📡 Live signals evaluated:</span>
                  <span style={{ color: 'var(--text-secondary)', marginLeft: 8 }}>Time ({now24()}:00) · Weather ({weather?.condition || 'Clear'}) · Companion ({companion}) · Activity ({activity})</span>
                </div>
              )}

              {/* Run button */}
              <button
                className="btn-primary"
                style={{ width: '100%', marginBottom: 18, background: `linear-gradient(135deg, ${meta.color}cc, ${meta.color}66)`, border: `1px solid ${meta.border}` }}
                onClick={runProactive}
                disabled={proactiveLoading}
              >
                {proactiveLoading
                  ? <><div className="spinner" /> Generating proactive question...</>
                  : `${meta.icon} Generate Smart ${proactiveDomain} Question`}
              </button>

              {/* Result — Smart Question Card */}
              {proactiveResult && !proactiveAnswer && (
                <div style={{ border: `1.5px solid ${riskBorder}`, borderRadius: 14, padding: '18px 16px', background: riskBg }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '1.2rem' }}>{risk === 'high' ? '🚨' : risk === 'medium' ? '⚠️' : '✅'}</span>
                    <span style={{ fontWeight: 700, color: riskColor, fontSize: '0.83rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                      {proactiveResult.domain} Proactive Alert · {proactiveResult.riskLevel}
                    </span>
                    {!isOnline && <span style={{ fontSize: '0.72rem', color: '#94a3b8', marginLeft: 'auto', background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: 6 }}>🔴 Offline Engine</span>}
                  </div>
                  <div style={{ fontStyle: 'italic', color: 'var(--text-primary)', lineHeight: 1.65, fontSize: '0.98rem', marginBottom: 16, padding: '10px 12px', borderRadius: 10, background: 'rgba(0,0,0,0.25)' }}>
                    "{proactiveResult.question}"
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {proactiveResult.options.map((opt, i) => (
                      <button
                        key={i}
                        className="smart-option-btn"
                        style={{ textAlign: 'left', padding: '12px 16px' }}
                        onClick={() => setProactiveAnswer(opt)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommendation after answering */}
              {proactiveAnswer && (
                <div className="recommendation-card" style={{ borderLeft: `4px solid ${meta.color}` }}>
                  <div className="recommendation-label">✅ {proactiveDomain} Recommendation</div>
                  <div className="recommendation-text">{proactiveAnswer.recommendation}</div>
                  <button className="btn-ghost" style={{ marginTop: 12 }} onClick={() => { setProactiveAnswer(null); setProactiveResult(null); }}>
                    🔄 Ask Another Question
                  </button>
                </div>
              )}

              {/* How it works — empty state */}
              {!proactiveResult && !proactiveLoading && !proactiveAnswer && (
                <div style={{ marginTop: 4, padding: '16px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 10, fontSize: '0.85rem' }}>⚙️ How This Machine Works</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {[
                      { icon: '📊', text: 'Reads your live context — time, GPS, weather, sleep, attendance & campus data' },
                      { icon: '🧠', text: 'Generates a personalized smart question BEFORE a problem occurs in your chosen domain' },
                      { icon: '⚡', text: 'You respond → system provides a targeted micro-recommendation instantly' },
                      { icon: '🔴', text: 'Fully offline-capable — every domain works with zero internet connectivity' },
                    ].map((item, i) => (
                      <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                        <span style={{ fontSize: '1rem', flexShrink: 0 }}>{item.icon}</span>
                        <span style={{ lineHeight: 1.5 }}>{item.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* ═══ TAB: AI PREDICTIONS ═══ */}
        {tab === 'predictions' && (
          <div className="glass-card">
            <div className="section-header">
              <div className="section-icon amber">🧠</div>
              <div><div className="section-title">AI Predictive Threat Engine</div><div className="section-subtitle">Multi-variable anomaly predictions for {userType}s</div></div>
            </div>

            {!predictions || predictions.length === 0 ? (
              <div className="log-empty"><span className="log-empty-icon">🧠</span>Scanning live signals...</div>
            ) : (
              <div className="predictions-list">
                {predictions.map((p, i) => (
                  <div className={`prediction-card ${p.type}`} key={i}>
                    <div className="prediction-icon">{p.icon}</div>
                    <div className="prediction-content">
                      <div className="prediction-title">{p.title}</div>
                      <div className="prediction-text">{p.text}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {monitorData && (
              <div className="signal-summary">
                <div className="signal-summary-title">📡 Live Contextual Signal Feed</div>
                <div className="signal-grid">
                  <div className="signal-item"><span className="signal-key">Persona</span><span className="signal-val">{userType}</span></div>
                  <div className="signal-item"><span className="signal-key">Time</span><span className="signal-val">{monitorData.timeHour}:00 ({timeLabel(monitorData.timeHour)})</span></div>
                  <div className="signal-item"><span className="signal-key">Weather</span><span className="signal-val">{weather?.condition} · {weather?.temp}°C</span></div>
                  <div className="signal-item"><span className="signal-key">Transit</span><span className="signal-val">{monitorData.transport}</span></div>
                  <div className="signal-item"><span className="signal-key">Companion</span><span className="signal-val">{companion}</span></div>
                  <div className="signal-item"><span className="signal-key">Activity</span><span className="signal-val">{activity}</span></div>
                  <div className="signal-item"><span className="signal-key">Location</span><span className="signal-val">{weather?.cityName || 'City Zone'}</span></div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══ TAB: SCHEDULE (Routine Editor) ═══ */}
        {tab === 'schedule' && (
          <div className="glass-card">
            <div className="section-header">
              <div className="section-icon amber">📅</div>
              <div><div className="section-title">Weekly Routine & Shift Schedule</div><div className="section-subtitle">Set departure/return routine for each day of the week</div></div>
            </div>

            <div className="schedule-today">
              <div className="schedule-today-label">Today ({today}): {userType} Routine</div>
              {todaySched?.enabled ? (
                <div className="schedule-today-times">
                  Departure: <strong>{pad(todaySched.departureHour)}:{pad(todaySched.departureMin)}</strong> · Expected Return: <strong>{pad(todaySched.returnHour)}:{pad(todaySched.returnMin)}</strong>
                  {todaySched.notes && <span className="schedule-note"> · {todaySched.notes}</span>}
                </div>
              ) : (
                <div className="schedule-today-times">Routine disabled for today (Day Off)</div>
              )}
            </div>

            {monitorData?.scheduleDeviation >= 1 && (
              <div className="schedule-anomaly" style={{ marginBottom: 14 }}><span>⚠️</span>Schedule Anomaly: {monitorData.scheduleDeviation}h past departure time!</div>
            )}

            <div className="weekly-schedule">
              {WEEKDAYS.map(day => {
                const s = weeklySchedule[day] || {};
                const isToday = day === today;
                const isOpen = editingDay === day;
                return (
                  <div className={`day-row${isToday ? ' today' : ''}${!s.enabled ? ' disabled' : ''}`} key={day}>
                    <div className="day-row-header" onClick={() => scheduleEditing && setEditingDay(isOpen ? null : day)}>
                      <div className="day-row-left">
                        {scheduleEditing && (
                          <label className="day-toggle">
                            <input type="checkbox" checked={s.enabled !== false} onChange={e => updateDay(day, 'enabled', e.target.checked)} />
                            <span className="toggle-slider" />
                          </label>
                        )}
                        <span className={`day-name${isToday ? ' is-today' : ''}`}>{day}{isToday ? ' (Today)' : ''}</span>
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{s.label || ''}</span>
                      </div>
                      <div className="day-row-right">
                        {s.enabled !== false ? (
                          <span className="day-times">{pad(s.departureHour || 18)}:{pad(s.departureMin || 0)} → {pad(s.returnHour || 20)}:{pad(s.returnMin || 0)}</span>
                        ) : (
                          <span className="day-off">OFF</span>
                        )}
                        {scheduleEditing && <span className="day-chevron">{isOpen ? '▲' : '▼'}</span>}
                      </div>
                    </div>

                    {scheduleEditing && isOpen && s.enabled !== false && (
                      <div className="day-detail">
                        <div style={{ marginTop: 8, marginBottom: 8 }}>
                          <label className="form-label">Shift / Routine Label</label>
                          <input className="form-input" value={s.label || ''} onChange={e => updateDay(day, 'label', e.target.value)} placeholder="e.g. Office Shift, Late Class, Gym" />
                        </div>
                        <div className="day-detail-grid">
                          <div><label className="form-label">Departure Hour</label><input className="form-input" type="number" min="0" max="23" value={s.departureHour ?? 18} onChange={e => updateDay(day, 'departureHour', e.target.value)} /></div>
                          <div><label className="form-label">Departure Min</label><input className="form-input" type="number" min="0" max="59" step="5" value={s.departureMin ?? 0} onChange={e => updateDay(day, 'departureMin', e.target.value)} /></div>
                          <div><label className="form-label">Return Hour</label><input className="form-input" type="number" min="0" max="23" value={s.returnHour ?? 20} onChange={e => updateDay(day, 'returnHour', e.target.value)} /></div>
                          <div><label className="form-label">Return Min</label><input className="form-input" type="number" min="0" max="59" step="5" value={s.returnMin ?? 0} onChange={e => updateDay(day, 'returnMin', e.target.value)} /></div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {scheduleEditing ? (
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <button className="btn-primary" style={{ flex: 1 }} onClick={saveSchedule} disabled={scheduleSaving}>{scheduleSaving ? 'Saving...' : '💾 Save Routine'}</button>
                <button className="btn-ghost" onClick={() => { setScheduleEditing(false); setEditingDay(null); }}>Cancel</button>
              </div>
            ) : (
              <button className="btn-ghost" onClick={() => setScheduleEditing(true)} style={{ width: '100%', marginTop: 16 }}>✏️ Edit Routine</button>
            )}
          </div>
        )}

        {/* ═══ TAB: LOG ═══ */}
        {tab === 'history' && (
          <div className="glass-card">
            <div className="log-header">
              <div className="log-title">📋 Safety Monitoring Log <span className="log-count">{log.length}</span></div>
              {log.length > 0 && <button className="clear-log-btn" onClick={clearLog}>Clear</button>}
            </div>
            {log.length === 0 ? (
              <div className="log-empty"><span className="log-empty-icon">🛡️</span>No safety logs yet. Continuous monitor running...</div>
            ) : (
              <div className="log-list">
                {log.map((e, i) => (
                  <div className="log-item" key={i}>
                    <div className={`log-risk-dot ${e.riskLevel.toLowerCase()}`} />
                    <div className="log-content"><div className="log-headline">{e.headline}</div><div className="log-meta">{e.weather || ''} · {timeLabel(e.timeHour)} · {ago(e.timestamp)}</div></div>
                    <div className={`log-risk-label ${e.riskLevel.toLowerCase()}`}>{e.riskLevel}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}