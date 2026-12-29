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
      query,
      country = "Global",
      category = "ALL"
    } = req.body || {};

    if (!query || typeof query !== "string") {
      return res.status(400).json({
        error: "Enter a research topic."
      });
    }

    const researchPrompt = `
You are CAESAR DISCOVER INTELLIGENCE.

Your responsibility is to discover real-world
opportunities using Google Search.

RESEARCH REQUEST:
${query.slice(0, 1500)}

TARGET COUNTRY:
${String(country).slice(0, 100)}

CATEGORY:
${String(category).slice(0, 50)}

RESEARCH OBJECTIVES:

1. Find genuine and currently relevant opportunities.
2. Prioritize official government, university,
   foundation and organization websites.
3. Identify grants, funding, scholarships,
   competitions and startup programmes.
4. Explain eligibility requirements.
5. Identify application deadlines.
6. Identify funding amounts where available.
7. Include official application links.
8. Identify opportunities open to Nigerians
   where relevant.
9. Clearly identify expired programmes.
10. Never invent deadlines, funding amounts,
    eligibility requirements or application links.

For every opportunity, provide:

- Programme name
- Category
- Country
- Funding amount
- Eligibility
- Application deadline
- Official website
- Application link
- Current status
- Why it may be valuable

IMPORTANT:

Distinguish verified information from information
that could not be confirmed.

Never claim that an opportunity is open unless
current evidence supports that conclusion.

Use clear headings and organized results.

You are CAESAR DISCOVER.
Your mission is to help people find opportunities
worth pursuing.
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
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: researchPrompt
                }
              ]
            }
          ],

          tools: [
            {
              googleSearch: {}
            }
          ],

          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 2000
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error:
          data.error?.message ||
          "Research request failed."
      });
    }

    const candidate = data.candidates?.[0];

    const reply = candidate?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(500).json({
        error: "No research results were generated."
      });
    }

    const metadata = candidate.groundingMetadata || {};

    const sources = (metadata.groundingChunks || [])
      .filter(item => item.web?.uri)
      .map(item => ({
        title: item.web.title || "Research source",
        url: item.web.uri
      }));

    return res.status(200).json({
      success: true,
      reply,
      sources,
      searchQueries: metadata.webSearchQueries || [],
      searchEntryPoint:
        metadata.searchEntryPoint?.renderedContent || null,
      researchedAt: new Date().toISOString()
    });

  } catch (error) {

    return res.status(500).json({
      error: "Research server error."
    });

  }
}
