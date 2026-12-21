import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUTPUT_PATH = path.join(DATA_DIR, 'github.json');

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const PROFILE_QUERY = `
  query ProfileOverview($login: String!) {
    user(login: $login) {
      login
      followers {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(
        first: 100
        ownerAffiliations: OWNER
        privacy: PUBLIC
        isFork: false
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        nodes {
          name
          description
          url
          stargazerCount
          forkCount
          isArchived
          pushedAt
          primaryLanguage {
            name
            color
          }
          repositoryTopics(first: 3) {
            nodes {
              topic {
                name
              }
            }
          }
          languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

function computeStreaks(days) {
  let longest = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (run === 0) runStart = day.date;
      run += 1;
      if (run > longest) {
        longest = run;
        longestStart = runStart;
        longestEnd = day.date;
      }
    } else {
      run = 0;
      runStart = null;
    }
  }

  let current = 0;
  let currentStart = null;
  let currentEnd = null;
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) {
    idx -= 1;
  }
  while (idx >= 0 && days[idx].contributionCount > 0) {
    if (current === 0) currentEnd = days[idx].date;
    currentStart = days[idx].date;
    current += 1;
    idx -= 1;
  }

  return {
    current,
    currentStart,
    currentEnd,
    longest,
    longestStart,
    longestEnd,
  };
}

function aggregateLanguages(repos) {
  const totals = new Map();

  for (const repo of repos) {
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node.name;
      const prev = totals.get(name) ?? { name, color: edge.node.color, size: 0 };
      prev.size += edge.size;
      totals.set(name, prev);
    }
  }

  const grandTotal = [...totals.values()].reduce((sum, item) => sum + item.size, 0);
  if (grandTotal === 0) return [];

  const sorted = [...totals.values()].sort((a, b) => b.size - a.size);
  const top = sorted.slice(0, 5);
  const restSize = sorted.slice(5).reduce((sum, item) => sum + item.size, 0);

  const items = top.map((item) => ({
    name: item.name,
    color: item.color ?? '#8ca87a',
    percent: Math.max(1, Math.round((item.size / grandTotal) * 100)),
  }));

  if (restSize > 0) {
    const used = items.reduce((sum, item) => sum + item.percent, 0);
    const otherPercent = Math.max(1, 100 - used);
    items.push({ name: 'Other', color: '#8e9688', percent: otherPercent });
  }

  const diff = 100 - items.reduce((sum, item) => sum + item.percent, 0);
  if (items.length > 0 && diff !== 0) {
    items[0].percent = Math.max(1, items[0].percent + diff);
  }

  return items;
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('No GITHUB_TOKEN found — skipping live fetch. Renderer will use clearly labeled sample data.');
    return;
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${config.username}-profile-generator`,
    },
    body: JSON.stringify({
      query: PROFILE_QUERY,
      variables: { login: config.username },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GitHub GraphQL error ${response.status}: ${body}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL returned errors: ${JSON.stringify(payload.errors)}`);
  }

  const user = payload.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${config.username}" not found.`);
  }

  const cc = user.contributionsCollection;
  const calendar = cc.contributionCalendar;
  const allDays = calendar.weeks.flatMap((week) => week.contributionDays);
  const repos = user.repositories.nodes.filter((repo) => !repo.isArchived);
  const totalStars = repos.reduce((sum, repo) => sum + repo.stargazerCount, 0);

  const normalized = {
    isSample: false,
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
      prs: cc.totalPullRequestContributions,
      issues: cc.totalIssueContributions,
      stars: totalStars,
      repos: user.repositories.totalCount,
      followers: user.followers.totalCount,
    },
    languages: aggregateLanguages(repos),
    calendar: {
      totalContributions: calendar.totalContributions,
      startDate: allDays[0]?.date ?? null,
      endDate: allDays[allDays.length - 1]?.date ?? null,
      weeks: calendar.weeks,
      streak: computeStreaks(allDays),
    },
    repositories: repos.map((repo) => ({
      name: repo.name,
      description: repo.description,
      url: repo.url,
      stars: repo.stargazerCount,
      forks: repo.forkCount,
      language: repo.primaryLanguage?.name ?? 'Code',
      languageColor: repo.primaryLanguage?.color ?? '#8ca87a',
      topics: (repo.repositoryTopics?.nodes ?? []).map((n) => n.topic.name),
      pushedAt: repo.pushedAt,
    })),
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(normalized, null, 2), 'utf8');
  console.log(
    `Fetched live GitHub data for ${user.login}: ${normalized.calendar.totalContributions} contributions, ${normalized.stats.repos} repos.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
