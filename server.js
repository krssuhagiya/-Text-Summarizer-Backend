const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");
const OpenAI = require("openai");
require("dotenv").config();

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

// 🗝️ Initialize AI Client (OpenAI-compatible)
const openai = new OpenAI({ 
  apiKey: process.env.AI_API_KEY || process.env.OPENAI_API_KEY,
  baseURL: process.env.AI_BASE_URL || "https://api.openai.com/v1"
});

app.use(cors());
app.use(express.json());

app.post("/summarize", upload.single("file"), async (req, res) => {
  try {
    let text = req.body.text || "";
    const length = req.body.length || "medium"; // short, medium, long

    //  Handle File Upload (PDF or DOCX)
    if (req.file) {
      const fileName = req.file.originalname.toLowerCase();
      
      if (fileName.endsWith(".pdf")) {
        const parser = new PDFParse({ data: req.file.buffer });
        const pdfData = await parser.getText();
        await parser.destroy();
        text = pdfData.text;
      } else if (fileName.endsWith(".docx")) {
        const docxData = await mammoth.extractRawText({ buffer: req.file.buffer });
        text = docxData.value;
      } else {
        return res.status(400).json({ error: "Unsupported file format. Please upload PDF or DOCX." });
      }
    }

    if (!text || !text.trim()) {
      return res.status(400).json({ error: "No text found in the provided input or file." });
    }

    //  AI Summarization Logic
    const prompt = `Please summarize the following text in a ${length} length. 
    Ensure the summary is clear and captures the key points.
    
    Text to summarize:
    ${text}`;

    const response = await openai.chat.completions.create({
      model: process.env.AI_MODEL || "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are a professional assistant that summarizes documents concisely and accurately." },
        { role: "user", content: prompt }
      ],
      max_tokens: length === "short" ? 250 : length === "long" ? 1000 : 500,
    });

    res.json({ 
      summary: response.choices[0].message.content,
      extractedTextLength: text.length
    });

  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ error: "Summarization failed. " + error.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
