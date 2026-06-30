const express = require('express');
const cors = require('cors');
const { GoogleGenAI } = require('@google/genai'); // Google AI Studio Official Node SDK framework

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// 🛰️ API Key Setup from Google AI Studio Dashboard
const aiStudioClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// 📍 1. REAL HYPERLOCAL LOCATION VALIDATION ROUTE
app.post('/api/geo/validate-location', async (req, res) => {
  const { state, district, constituency, subArea } = req.body;
  
  try {
    const generativeModel = await aiStudioClient.models.get("gemini-1.5-flash");
    const structuralPrompt = `Verify if this geographical location exists in India: State: ${state}, District: ${district}, Block/Constituency: ${constituency}, Ward/Village: ${subArea}. Answer strictly in JSON format matching this exact blueprint schema structure: { "isValid": true/false, "reason": "Reason for decision string" }`;

    const modelResponse = await generativeModel.generateContent({ prompt: structuralPrompt });
    const cleanOutputText = modelResponse.text.replace(/```json|```/g, '').trim();
    const resultMatrix = JSON.parse(cleanOutputText);

    return res.json({ success: true, isValid: resultMatrix.isValid, reason: resultMatrix.reason });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, reason: "Location validation loop timeout or configuration error." });
  }
});

// 🛡️ 2. REAL AI IDENTITY & ADDRESS ALIGNMENT CHECK ROUTE
app.post('/api/geo/validate-residency', async (req, res) => {
  const { state, district, constituency, subArea, adharImage } = req.body;

  try {
    const generativeModel = await aiStudioClient.models.get("gemini-1.5-flash");
    const cleanBase64Data = adharImage.split(',')[1];

    const contextInstruction = `Analyze this document visual stream snippet. Cross-verify if the printed name matches the user and evaluate if the document details verify the resident location framework targets: State: ${state}, District: ${district}, Constituency: ${constituency}. Provide verification response matching this JSON system format: { "isResident": true/false, "reason": "Detailed decision match analysis" }`;

    const modelResponse = await generativeModel.generateContent([
      { inlineData: { data: cleanBase64Data, mimeType: "image/jpeg" } },
      contextInstruction
    ]);

    const parsedResult = JSON.parse(modelResponse.text.replace(/```json|```/g, '').trim());
    return res.json({ success: true, isResident: parsedResult.isResident, reason: parsedResult.reason });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, reason: "Identity alignment check fault." });
  }
});

app.listen(5000, () => console.log(`Hyperlocal Security Grid Server active on port 5000`));