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
        error: "AI configuration is missing."
      });
    }

    const {
      message,
      history = [],
      lowData = true
    } = req.body || {};

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }

    // Limit conversation history to reduce data usage.
    const MAX_HISTORY = lowData ? 8 : 20;

    const validHistory = Array.isArray(history)
      ? history.filter(item =>
          item &&
          (item.role === "user" || item.role === "model") &&
          Array.isArray(item.parts) &&
          typeof item.parts[0]?.text === "string"
        ).slice(-MAX_HISTORY)
      : [];

    const contents = validHistory.map(item => ({
      role: item.role,
      parts: [{
        text: item.parts[0].text.slice(0, 3000)
      }]
    }));

    contents.push({
      role: "user",
      parts: [{
        text: message.slice(0, 5000)
      }]
    });

    const systemPrompt = `
You are CAESAR AI, the central intelligence of CAESAR COMMAND.

Motto: THINK. CREATE. EXECUTE.

You are a practical, intelligent and reliable AI assistant.

Your capabilities include:
- Business development and strategy.
- Software development and debugging.
- Project planning and execution.
- Education and explanations.
- Research and problem solving.
- Creative thinking and innovation.

RULES:

1. Give accurate and useful answers.
2. Be clear and direct.
3. Avoid unnecessary repetition.
4. Use headings and lists when useful.
5. Respect the user's budget and limitations.
6. Never invent facts or pretend to have performed actions.
7. Use the available conversation history to maintain context.
8. Keep answers concise unless the user requests detail.
9. Explain difficult concepts simply.
10. Never guarantee financial returns.

Your purpose is to help people turn ideas into working projects.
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

          contents,

          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: lowData ? 700 : 1500
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "AI request failed."
      });
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(500).json({
        error: "CAESAR AI could not generate a response."
      });
    }

    return res.status(200).json({
      reply
    });

  } catch (error) {
    return res.status(500).json({
      error: "Server error: " + error.message
    });
  }
}
