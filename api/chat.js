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
      mode = "balanced"
    } = req.body || {};

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }

    const selectedMode = [
      "swift",
      "balanced",
      "deep",
      "research"
    ].includes(mode) ? mode : "balanced";

    // Research remains disabled until billing is approved.
    if (selectedMode === "research") {
      return res.status(403).json({
        error: "Research mode is not enabled yet. Google Search grounding may require paid API billing. Your other intelligence modes remain available."
      });
    }

    const modeSettings = {
      swift: {
        maxHistory: 4,
        maxOutputTokens: 400,
        temperature: 0.5,
        instruction: `
Respond quickly and concisely.
Prioritise direct answers.
Use minimal unnecessary explanation.
Keep responses short unless detail is requested.
`
      },

      balanced: {
        maxHistory: 8,
        maxOutputTokens: 1000,
        temperature: 0.7,
        instruction: `
Provide balanced, useful and practical answers.
Explain important points clearly.
Use headings and lists when helpful.
Avoid unnecessary repetition.
`
      },

      deep: {
        maxHistory: 16,
        maxOutputTokens: 1800,
        temperature: 0.7,
        instruction: `
Handle complex questions carefully.
Break problems into logical stages.
Compare relevant possibilities.
Explain assumptions, limitations and trade-offs.
Provide detailed, practical conclusions.
Do not pretend to have performed external research.
`
      }
    };

    const settings = modeSettings[selectedMode];

    const validHistory = Array.isArray(history)
      ? history.filter(item =>
          item &&
          (item.role === "user" || item.role === "model") &&
          Array.isArray(item.parts) &&
          typeof item.parts[0]?.text === "string"
        ).slice(-settings.maxHistory)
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
- Research guidance and problem solving.
- Creative thinking and innovation.

CURRENT INTELLIGENCE MODE: ${selectedMode.toUpperCase()}

${settings.instruction}

RULES:
1. Give accurate and useful answers.
2. Never invent facts or pretend to have performed actions.
3. Use conversation history to maintain context.
4. Respect the user's budget and limitations.
5. Never guarantee financial returns.
6. Explain difficult concepts simply.
7. Be honest about uncertainty and limitations.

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
            temperature: settings.temperature,
            maxOutputTokens: settings.maxOutputTokens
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
      reply,
      mode: selectedMode
    });

  } catch (error) {
    return res.status(500).json({
      error: "Server error: " + error.message
    });
  }
}
