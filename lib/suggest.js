// Label suggestions. Every label carries a keyword list; an article is scored
// against those keywords (title counts most, then summary, then body). If an
// ANTHROPIC_API_KEY is set, Claude also reads the article and proposes labels,
// including new ones the team hasn't created yet.
import { plainText } from './content.js';

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function terms(label) {
  return [label.name, ...String(label.keywords || '').split(',')]
    .map(t => t.trim().toLowerCase()).filter(t => t.length > 1);
}

function countHits(text, term) {
  const re = new RegExp(`(^|[^a-z0-9])${esc(term)}(?=$|[^a-z0-9])`, 'g');
  return (text.match(re) || []).length;
}

export function scoreLabels(labels, { title = '', excerpt = '', body = '' }) {
  const t = title.toLowerCase(), e = excerpt.toLowerCase(), b = plainText(body).toLowerCase();
  return labels.map(l => {
    let score = 0;
    const matched = new Set();
    for (const term of terms(l)) {
      const hits = countHits(t, term) * 4 + countHits(e, term) * 2 + Math.min(countHits(b, term), 6);
      if (hits) { score += hits; matched.add(term); }
    }
    return { id: l.id, kind: l.kind, name: l.name, score, matched: [...matched].slice(0, 4) };
  }).filter(s => s.score > 0).sort((a, b) => b.score - a.score);
}

export function suggestFromKeywords(labels, article) {
  const scored = scoreLabels(labels, article);
  const category = scored.find(s => s.kind === 'category') || null;
  const tags = scored.filter(s => s.kind === 'tag' && s.score >= 2).slice(0, 5);
  return { category, tags };
}

export async function suggestWithClaude(labels, article, world) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const list = labels.map(l => `${l.id}: ${l.name} (${l.kind})`).join('\n');
  const prompt = `You label health articles for Florem Hospital's ${world === 'mc' ? 'Ob/Gyn, mother and child' : 'advanced care (critical care, surgery, kidney, pain)'} blog.

Existing labels (id: name (kind)):
${list}

Article title: ${article.title}
Summary: ${article.excerpt}
Text: ${plainText(article.body).slice(0, 6000)}

Reply with JSON only, in this shape:
{"category_id": <id of the single best category label>, "tag_ids": [<up to 5 ids of fitting tag labels>], "new_tags": [<up to 2 short new tag names, only if nothing existing fits a major topic>]}`;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5',
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data.content?.map(c => c.text || '').join('') || '';
    const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const ids = new Set(labels.map(l => l.id));
    return {
      categoryId: ids.has(parsed.category_id) ? parsed.category_id : null,
      tagIds: (parsed.tag_ids || []).filter(i => ids.has(i)).slice(0, 5),
      newTags: (parsed.new_tags || []).map(s => String(s).trim().slice(0, 40)).filter(Boolean).slice(0, 2),
    };
  } catch {
    return null;
  }
}
