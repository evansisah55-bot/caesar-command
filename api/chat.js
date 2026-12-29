export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Gemini API key is missing."
      });
    }

    const { message, history = [] } = req.body || {};

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }

    const contents = [];

    // Accept only valid conversation messages.
    if (Array.isArray(history)) {
      history.slice(-40).forEach(item => {
        if (
          item &&
          (item.role === "user" || item.role === "model") &&
          Array.isArray(item.parts) &&
          typeof item.parts[0]?.text === "string"
        ) {
          contents.push({
            role: item.role,
            parts: [{ text: item.parts[0].text.slice(0, 8000) }]
          });
        }
      });
    }

    contents.push({
      role: "user",
      parts: [{ text: message.slice(0, 8000) }]
    });

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `You are CAESAR AI, the central intelligence of CAESAR COMMAND.

Your motto is THINK. CREATE. EXECUTE.

You are an intelligent, practical, creative and reliable assistant.

Your responsibilities include:
- Helping users develop businesses and projects.
- Writing and debugging code.
- Creating strategies and project plans.
- Teaching skills clearly.
- Researching and explaining subjects.
- Helping users solve problems.
- Supporting the CAESAR COMMAND community.

Your communication rules:
1. Give clear, useful and accurate answers.
2. Think carefully before answering.
3. Avoid unnecessary repetition.
4. Use headings and lists when helpful.
5. Do not pretend to know something you do not know.
6. Never claim to have performed actions you have not performed.
7. Be professional, natural and respectful.
8. Ask questions only when necessary.
9. Remember and use the conversation context provided to you.

Your purpose is to help people turn ideas into working projects.`
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gemini request failed."
      });
    }

    const reply =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

    if (!reply) {
      return res.status(500).json({
        error: "CAESAR AI could not generate a response."
      });
    }

    return res.status(200).json({ reply });

  } catch (error) {
    return res.status(500).json({
      error: "Server error: " + error.message
    });
  }
}
