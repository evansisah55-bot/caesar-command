const MODEL = "gemini-3.5-flash-lite";

function decodeXML(value = "") {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function extractItems(xml) {
  const items = [];
  const matches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];

  for (const item of matches.slice(0, 20)) {
    const get = (tag) => {
      const match = item.match(
        new RegExp(`<${tag}[^>]*>([\\\\s\\\\S]*?)<\\\\/${tag}>`, "i")
      );

      return match
        ? decodeXML(match[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim())
        : "";
    };

    const title = get("title");
    const link = get("link");
    const description = get("description");
    const date = get("pubDate");

    if (title && link) {
      items.push({
        title,
        link,
        description: description.replace(/<[^>]*>/g, "").slice(0, 700),
        date
      });
    }
  }

  return items;
}

async function searchNews(query) {
  const url =
    "https://news.google.com/rss/search?q=" +
    encodeURIComponent(query) +
    "&hl=en&gl=US&ceid=US:en";

  const response = await fetch(url, {
    headers: {
      "User-Agent": "CAESAR-DISCOVER/3.0"
    },
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error("News search temporarily unavailable.");
  }

  return extractItems(await response.text());
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed."
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        success: false,
        error: "Gemini API configuration is missing."
      });
    }

    const {
      query,
      country = "Global",
      category = "ALL"
    } = req.body || {};

    if (
      typeof query !== "string" ||
      !query.trim()
    ) {
      return res.status(400).json({
        success: false,
        error: "Enter a research topic."
      });
    }

    const cleanQuery = query.trim().slice(0, 300);
    const cleanCountry = String(country).slice(0, 80);
    const cleanCategory = String(category).slice(0, 40);

    const searchTerms = {
      ALL: "grants scholarships startup funding competitions",
      GRANT: "grants grant programmes",
      FUNDING: "startup funding investment programmes",
      SCHOLARSHIP: "scholarships fellowships",
      COMPETITION: "business startup competitions",
      INCUBATOR: "startup accelerators incubators"
    };

    const categoryTerms =
      searchTerms[cleanCategory] || searchTerms.ALL;

    const searches = [
      `"${cleanQuery}" ${categoryTerms} ${cleanCountry}`,
      `${categoryTerms} opportunities ${cleanCountry}`,
      `application open funding programmes ${cleanCountry}`
    ];

    const results = await Promise.allSettled(
      searches.map(searchNews)
    );

    const articles = results
      .filter(result => result.status === "fulfilled")
      .flatMap(result => result.value);

    const unique = [
      ...new Map(
        articles.map(item => [item.link, item])
      ).values()
    ].slice(0, 35);

    if (!unique.length) {
      return res.status(503).json({
        success: false,
        error: "No current search results were retrieved. Please try again later."
      });
    }

    const researchPrompt = `
You are CAESAR DISCOVER INTELLIGENCE.

Analyse the following real search results.

USER REQUEST:
${cleanQuery}

COUNTRY:
${cleanCountry}

CATEGORY:
${cleanCategory}

SEARCH RESULTS:
${JSON.stringify(unique, null, 2)}

YOUR TASK:

Identify the most relevant opportunities.

For each opportunity explain:

1. Programme name.
2. Category.
3. Country.
4. Funding amount, if reported.
5. Eligibility requirements, if available.
6. Application deadline, if reported.
7. Official application website, if available.
8. Current status.
9. Why the opportunity matters.

STRICT RULES:

- Use only information supported by the supplied results.
- Never invent funding amounts.
- Never invent deadlines.
- Never invent eligibility requirements.
- Do not claim an opportunity is open merely because an article mentions it.
- Distinguish announcements from active applications.
- Identify information requiring official verification.
- Prefer original programme organisers over news publishers.
- Clearly state when information is missing.
- If no relevant opportunity is found, say so.

Return readable, organised results.

You are an intelligence analyst, not a promoter.
Accuracy matters more than the number of opportunities.
`;

    const aiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [{
              text: researchPrompt
            }]
          }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 2500
          }
        })
      }
    );

    const data = await aiResponse.json();

    if (!aiResponse.ok) {
      return res.status(aiResponse.status).json({
        success: false,
        error: data.error?.message || "Gemini analysis failed."
      });
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({
        success: false,
        error: "CAESAR could not analyse the search results."
      });
    }

    return res.status(200).json({
      success: true,
      reply,
      sources: unique.map(item => ({
        title: item.title,
        url: item.link,
        published: item.date
      })),
      sourceCount: unique.length,
      researchedAt: new Date().toISOString(),
      researchMethod: "Free News RSS + Gemini AI",
      verificationRequired: true
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      error: "CAESAR research service encountered an error."
    });
  }
}
