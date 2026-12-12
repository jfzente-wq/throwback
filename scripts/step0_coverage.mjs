import fs from "node:fs/promises";

const USER_AGENT = "ThrowbackGameBot/0.1 (contact: jfzente-wq@users.noreply.github.com)";
const HEADERS = { "User-Agent": USER_AGENT, Accept: "application/json" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function getCategoryMembers(lang, categoryTitle) {
  const members = [];
  let cmcontinue = "";
  do {
    const params = new URLSearchParams({
      action: "query",
      list: "categorymembers",
      cmtitle: categoryTitle,
      cmlimit: "500",
      cmnamespace: "0",
      format: "json",
    });
    if (cmcontinue) params.set("cmcontinue", cmcontinue);
    const data = await fetchJson(`https://${lang}.wikipedia.org/w/api.php?${params}`);
    members.push(...(data.query?.categorymembers || []));
    cmcontinue = data.continue?.cmcontinue || "";
    await sleep(150);
  } while (cmcontinue);
  return members;
}

async function countTableRowsOnPage(lang, pageTitle) {
  const params = new URLSearchParams({
    action: "parse",
    page: pageTitle,
    prop: "text",
    format: "json",
  });
  const data = await fetchJson(`https://${lang}.wikipedia.org/w/api.php?${params}`);
  const html = data.parse?.text?.["*"] || "";
  const wikitableMatches = html.match(/<table[^>]*class="[^"]*wikitable[^"]*"[\s\S]*?<\/table>/gi) || [];
  let songLikeRows = 0;
  for (const tbl of wikitableMatches) {
    const rows = tbl.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    for (const row of rows.slice(1)) {
      const cells = row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || [];
      if (cells.length >= 2) songLikeRows++;
    }
  }
  return { tableCount: wikitableMatches.length, estimatedRows: songLikeRows };
}

async function main() {
  const report = {
    generatedAt: new Date().toISOString(),
    global: { sourceCategory: "Category:Lists of Billboard Year-End Hot 100 singles", years: [] },
    hungary: { categoriesChecked: [], candidatePages: [] },
  };

  // Global: EN Wikipedia category
  const globalMembers = await getCategoryMembers("en", "Category:Lists of Billboard Year-End Hot 100 singles");
  for (const m of globalMembers) {
    const yearMatch = m.title.match(/\b(19\d\d|20\d\d)\b/);
    const stats = await countTableRowsOnPage("en", m.title);
    report.global.years.push({
      year: yearMatch ? Number(yearMatch[1]) : null,
      page: m.title,
      tables: stats.tableCount,
      estimatedRows: stats.estimatedRows,
      cappedAt50: Math.min(50, stats.estimatedRows),
    });
  }
  report.global.years.sort((a, b) => (a.year || 0) - (b.year || 0));

  // Hungary: search HU Wikipedia for MAHASZ / year-end chart pages
  const huQueries = [
    "Mahasz éves összesített listák",
    "Mahasz Rádiós Top 100 éves",
    "Mahasz Single Top 40 éves",
    "éves összesített lista",
  ];
  const seenTitles = new Set();
  for (const q of huQueries) {
    const params = new URLSearchParams({
      action: "query",
      list: "search",
      srsearch: q,
      srlimit: "50",
      format: "json",
    });
    const res = await fetchJson(`https://hu.wikipedia.org/w/api.php?${params}`);
    for (const item of res.query?.search || []) {
      if (seenTitles.has(item.title)) continue;
      seenTitles.add(item.title);
      const stats = await countTableRowsOnPage("hu", item.title);
      report.hungary.candidatePages.push({
        title: item.title,
        queryMatched: q,
        tables: stats.tableCount,
        estimatedRows: stats.estimatedRows,
      });
    }
    await sleep(200);
  }

  await fs.writeFile("step0-coverage.json", JSON.stringify(report, null, 2));

  console.log("=== GLOBAL COVERAGE ===");
  console.log(`Pages found: ${report.global.years.length}`);
  for (const y of report.global.years) {
    console.log(`${y.year ?? "?"}: ${y.page} | tables=${y.tables} | estRows=${y.estimatedRows} (cap 50: ${y.cappedAt50})`);
  }

  console.log("\n=== HUNGARY CANDIDATE PAGES ===");
  for (const p of report.hungary.candidatePages) {
    if (p.tables > 0 || /éves|összesített|mahasz/i.test(p.title)) {
      console.log(`${p.title} | tables=${p.tables} | estRows=${p.estimatedRows}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
