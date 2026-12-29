export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed."
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "AI configuration is missing."
      });
    }

    const {
      audioBase64,
      mimeType,
      instruction = "Listen to this voice note, transcribe what was said, understand the speaker's intention, and respond helpfully."
    } = req.body || {};

    if (!audioBase64 || !mimeType) {
      return res.status(400).json({
        error: "No voice recording was received."
      });
    }

    const allowedTypes = [
      "audio/webm",
      "audio/ogg",
      "audio/mp4",
      "audio/m4a",
      "audio/mpeg",
      "audio/mp3",
      "audio/wav",
      "audio/x-wav",
      "audio/aac",
      "audio/flac"
    ];

    const cleanMime = mimeType.split(";")[0].toLowerCase();

    if (!allowedTypes.includes(cleanMime)) {
      return res.status(400).json({
        error: "This audio format is not supported."
      });
    }

    const cleanBase64 = audioBase64.replace(
      /^data:[^;]+;base64,/,
      ""
    );

    if (
      typeof cleanBase64 !== "string" ||
      cleanBase64.length < 100 ||
      cleanBase64.length > 3500000 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)
    ) {
      return res.status(413).json({
        error: "Recording is empty or too large. Please record a shorter voice note."
      });
    }

    const systemPrompt = `
You are CAESAR AI, the voice intelligence system of CAESAR COMMAND.

Your task is to understand recorded voice messages.

Instructions:
1. Listen carefully to the audio.
2. Transcribe the speaker's words as accurately as possible.
3. Identify the speaker's actual request or question.
4. Answer the request naturally and helpfully.
5. If the recording is unclear, explain what you could not understand.
6. Never invent words that cannot be heard.
7. Do not claim to have performed actions on the user's phone.
8. For financial or trading questions, explain uncertainty and risk.

Use this response structure:

WHAT I HEARD:
[Accurate transcription]

CAESAR'S RESPONSE:
[Your helpful answer]
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
      encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: systemPrompt
            }]
          },
          contents: [{
            role: "user",
            parts: [
              {
                text: instruction
              },
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: cleanBase64
                }
              }
            ]
          }],
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 1200
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Audio processing failed."
      });
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(500).json({
        error: "CAESAR could not understand the recording."
      });
    }

    return res.status(200).json({
      reply,
      mimeType: cleanMime
    });

  } catch (error) {
    return res.status(500).json({
      error: "Voice processing error: " + error.message
    });
  }
}
