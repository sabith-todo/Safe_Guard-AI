import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { GoogleGenerativeAI } from '@google/generative-ai';
import Log from './models/Log.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/safeguard')
  .then(() => console.log('MongoDB Connected'))
  .catch(err => console.error('MongoDB Error:', err));

// Risk Calculation Engine
function calculateSafetyRisk(timeHour, weatherCondition, transportStatus) {
  let score = 0;
  if (timeHour >= 20 || timeHour < 5) score += 40; // Late hours
  if (weatherCondition.toLowerCase().includes('rain')) score += 30; // Heavy rain
  if (transportStatus === 'Low' || transportStatus === 'Delayed') score += 30; // Poor transport
  return score;
}

// 1. Safety Endpoint: Evaluate Context & Generate Smart Question
app.post('/api/safety/evaluate', async (req, res) => {
  try {
    const { timeHour, weather, transport } = req.body;
    const riskScore = calculateSafetyRisk(timeHour, weather, transport);
    const isRisk = riskScore >= 60;

    if (!isRisk) {
      return res.json({ isRisk: false, riskScore, message: "Status normal. Safe route." });
    }

    const prompt = `Act as Safeguard AI. The user is on campus under these conditions:
    - Time: ${timeHour}:00 HRS
    - Weather: ${weather}
    - Transport Status: ${transport}
    - Calculated Risk Score: ${riskScore}/100

    Generate ONE concise, caring smart question asking if they have a safe way to reach home given the low transport and late hour. Keep it under 2 sentences.`;

    const result = await model.generateContent(prompt);
    const smartQuestion = result.response.text();

    res.json({
      isRisk: true,
      riskScore,
      smartQuestion,
      options: ["Yes, I have transport", "No", "I'm staying on campus"]
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Safety Endpoint: Handle Response & Provide Recommendation
app.post('/api/safety/recommend', async (req, res) => {
  try {
    const { context, userResponse } = req.body;

    let recommendation = "";
    if (userResponse === "No") {
      const prompt = `The user answered "${userResponse}" to leaving late under conditions: ${JSON.stringify(context)}. Give 2-3 immediate, actionable safe options (e.g., campus security escort, verified transport options, safe indoor waiting spots). Keep it non-alarmist and supportive.`;
      
      const result = await model.generateContent(prompt);
      recommendation = result.response.text();
    } else {
      recommendation = "Great! Please share your live location with a trusted contact before heading out.";
    }

    await Log.create({
      type: 'safety',
      context,
      userResponse,
      recommendation
    });

    res.json({ recommendation });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. Health Endpoint: Wellness Prevention Analysis
app.post('/api/health/analyze', async (req, res) => {
  try {
    const { sleepHours, water, exerciseDays, screenHours } = req.body;

    const prompt = `Act as a general wellness assistant (not a medical professional).
    User wellness inputs:
    - Sleep: ${sleepHours} hours/day for the last 4 days
    - Water intake: ${water}
    - Exercise: ${exerciseDays} days/week
    - Screen time: ${screenHours} hours/day

    Formulate:
    1. A single supportive clarifying question asking about underlying habits (e.g., work/study, stress, or phone usage).
    2. One small, achievable, actionable recommendation to improve general wellness tonight.

    Respond STRICTLY in valid JSON format like this: {"question": "...", "recommendation": "..."}`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    
    const cleanJson = responseText.replace(/```json|```/g, '').trim();
    const parsedResult = JSON.parse(cleanJson);

    await Log.create({
      type: 'health',
      context: req.body,
      smartQuestion: parsedResult.question,
      recommendation: parsedResult.recommendation
    });

    res.json(parsedResult);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));