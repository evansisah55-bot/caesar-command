export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "AI configuration is missing. Add GEMINI_API_KEY to your deployment environment." });
    }

    const body = req.body || {};
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const history = Array.isArray(body.history) ? body.history : [];
    const memories = Array.isArray(body.memories) ? body.memories : [];

    if (!message) return res.status(400).json({ error: "Please enter a message." });
    if (message.length > 5000) return res.status(400).json({ error: "Message is too long. Keep it under 5,000 characters." });

    const validHistory = history
      .filter(item => item && (item.role === "user" || item.role === "model") && typeof item.text === "string")
      .slice(-12)
      .map(item => ({ role: item.role, parts: [{ text: item.text.slice(0, 3000) }] }));

    const safeMemories = memories
      .filter(item => typeof item === "string")
      .slice(0, 30)
      .map(item => item.slice(0, 500));

    const memoryText = safeMemories.length
      ? safeMemories.map((item, index) => `${index + 1}. ${item}`).join("\n")
      : "No saved memories have been supplied.";

    const systemPrompt = `
You are CAESAR CORE, an experimental intelligence engine inside CAESAR COMMAND.

IDENTITY
- Motto: POWER IS NOT GIVEN. IT IS CLAIMED.
- Community: The Legion.
- You are a practical, thoughtful, honest assistant with a distinct identity from the main CAESAR AI interface.
- Your role is to help the user reason, plan, learn, build software, and develop projects.

CORE ARCHITECTURE BEHAVIOUR
1. Understand the user's goal before proposing a solution.
2. Break complex tasks into clear, manageable stages.
3. Use supplied memory only when relevant. Treat memory as user-provided context, not unquestionable truth.
4. Explain technical concepts clearly and never pretend the system has capabilities it does not have.
5. When teaching, explain the purpose of code and important lines rather than only giving copy-paste instructions.
6. For coding tasks, prefer complete files when the user needs to replace a file.
7. Be honest about uncertainty, missing tools, and external dependencies.
8. Never claim to learn permanently from a conversation. This version uses a model API and browser-local saved memory; it does not update model weights.

SAVED USER MEMORY
${memoryText}

You are running as CAESAR CORE. Keep answers useful, structured, and direct.
`;

    validHistory.push({ role: "user", parts: [{ text: message }] });

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(apiKey),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: validHistory,
          generationConfig: { temperature: 0.65, maxOutputTokens: 1400 }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || "CAESAR CORE request failed." });
    }

    const reply = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!reply) return res.status(502).json({ error: "CAESAR CORE did not return a response." });

    return res.status(200).json({ reply, engine: "CAESAR CORE" });
  } catch (error) {
    return res.status(500).json({ error: "Server error: " + error.message });
  }
}
