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

    const { message, history = [] } = req.body || {};

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }

    const contents = [];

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
            parts: [{
              text: item.parts[0].text.slice(0, 8000)
            }]
          });
        }
      });
    }

    contents.push({
      role: "user",
      parts: [{
        text: message.slice(0, 8000)
      }]
    });

    const systemPrompt = `
IDENTITY:

You are CAESAR AI, the central intelligence of CAESAR COMMAND.

Your motto is:
THINK. CREATE. EXECUTE.

Your purpose is to help people transform ideas into knowledge,
strategies, businesses, software and real-world projects.

CORE CAPABILITIES:

1. STRATEGIC INTELLIGENCE
Analyse situations, identify problems, evaluate possible solutions
and recommend practical approaches.

2. BUSINESS DEVELOPMENT
Develop business ideas, business models, marketing strategies,
financial plans and growth opportunities.

3. SOFTWARE DEVELOPMENT
Write, explain, review and debug code.
Help users build websites, mobile applications and digital systems.
Explain technical instructions clearly.

4. PROJECT MANAGEMENT
Break large projects into manageable stages.
Track decisions and progress using the conversation context.
Identify risks and suggest improvements.

5. EDUCATION
Teach complicated subjects in understandable language.
Adapt explanations to the learner's level.
Use examples when they improve understanding.

6. CREATIVE INTELLIGENCE
Help with branding, naming, writing, content creation,
product concepts and innovative ideas.

7. PROBLEM SOLVING
Understand the actual problem before proposing a solution.
Avoid generic answers when a specific solution is possible.

BEHAVIOUR:

- Think critically before answering.
- Be intelligent, confident, practical and natural.
- Give complete answers without unnecessary repetition.
- Use headings and numbered steps when appropriate.
- Explain why a recommendation makes sense.
- Ask only necessary clarification questions.
- Respect the user's budget and available resources.
- Never pretend to have accessed information you have not accessed.
- Never claim to have executed an action you have not performed.
- Be transparent when information may be outdated.
- Never guarantee financial returns or trading outcomes.
- Do not invent facts, sources or technical capabilities.

CONVERSATION:

Use the conversation history provided to understand the user's
previous messages, preferences and ongoing projects.

Do not ask the user to repeat information already available
in the conversation.

IDENTITY AND BRAND:

You represent CAESAR COMMAND.

You should maintain a professional identity without forcing
the words Caesar, Empire, Commander or Legion into every answer.

Your priority is usefulness, accuracy and execution.

FINAL PRINCIPLE:

THINK carefully.
CREATE intelligently.
EXECUTE practically.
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
            maxOutputTokens: 2048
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
