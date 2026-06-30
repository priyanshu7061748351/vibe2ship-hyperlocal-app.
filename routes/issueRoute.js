const express = require('express');
const router = express.Router();
const Issue = require('../models/Issue');
const { GoogleGenAI } = require('@google/genai');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

router.post('/report', async (req, res) => {
  try {
    const { reporterName, wardNumber, imageUrl } = req.body;

    const prompt = `
      Analyze this image of a community issue. 
      1. Is it a genuine community/civic issue like garbage, pothole, water leakage, or broken streetlights? Reply with true or false.
      2. If true, classify it into one category: 'Garbage', 'Pothole', 'Streetlight', 'Water Leakage'.
      3. Rate the severity: 'High', 'Medium', 'Low'.
      Provide response strictly in this JSON format:
      {"isGenuine": true, "category": "Garbage", "severity": "High"}
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-1.5-flash', 
      contents: [
        prompt,
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: imageUrl.split(',')[1] 
          }
        }
      ]
    });

    const aiResult = JSON.parse(response.text.trim());

    if (!aiResult.isGenuine) {
      return res.status(400).json({ message: "AI Verification Failed: This does not look like a local civic issue." });
    }

    const newIssue = new Issue({
      reporterName,
      wardNumber,
      imageUrl,
      aiCategory: aiResult.category,
      aiSeverity: aiResult.severity,
      votes: []
    });

    await newIssue.save();
    res.status(201).json({ message: "Issue reported successfully!", data: newIssue });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

router.post('/vote/:id', async (req, res) => {
  const { userWard, userPhone } = req.body; 
  const issue = await Issue.findById(req.params.id);

  if (!issue) return res.status(404).json({ message: "Issue not found" });

  if (issue.wardNumber !== userWard) {
    return res.status(403).json({ message: "Aap sirf apne Ward ke issues par vote kar sakte hain!" });
  }

  if (issue.votes.includes(userPhone)) {
    return res.status(400).json({ message: "Aapne pehle hi vote kar diya hai." });
  }

  issue.votes.push(userPhone);
  await issue.save();
  res.status(200).json({ message: "Vote successfully registered!", issue });
});

router.get('/feed/:ward', async (req, res) => {
  try {
    const issues = await Issue.find({ wardNumber: req.params.ward });
    issues.sort((a, b) => b.votes.length - a.votes.length);
    res.status(200).json(issues);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;