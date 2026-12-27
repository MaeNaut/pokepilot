import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const publicRoot = new URL('../public/', import.meta.url);
for (const format of ['singles', 'doubles']) {
  for (const locale of ['ko', 'en']) syncArticle(format, locale);
}

function syncArticle(format, locale) {
  const ko = locale === 'ko';
  const path = new URL(`help/${format}-${locale}.html`, publicRoot);
  // HTML parsers move whitespace after </html> back into the body.
  const dom = new JSDOM(readFileSync(path, 'utf8').trimEnd());
  const d = dom.window.document;
  const readResult = id => JSON.parse(readFileSync(new URL(`help/analysis-examples/${id}.json`, publicRoot), 'utf8'));
  const add = (parent, tag, value) => {
    const node = d.createElement(tag); node.textContent = value; parent.append(node); return node;
  };
  d.querySelectorAll('.analysis-accessible-text').forEach(node => node.remove());
  function attachText(parent, result, id) {
    const text = d.createElement('div');
    text.className = 'analysis-accessible-text'; text.id = id;
    text.dataset.source = result.id;
    add(text, 'h4', result.response.title);
    result.response.paragraphs.forEach(p => add(text, 'p', p));
    for (const rec of result.response.recommendations) {
      add(text, 'h4', rec.title); add(text, 'p', rec.reason);
      const candidate = result.response.optimizationCandidates?.find(c => c.id === rec.id);
      if (candidate) {
        add(text, 'p', `${candidate.natureDisplayName} · ${candidate.itemDisplayName}`);
        const labels = ko ? ['HP', '공격', '방어', '특수공격', '특수방어', '스피드'] : ['HP', 'Attack', 'Defense', 'Special Attack', 'Special Defense', 'Speed'];
        const keys = ['hp', 'attack', 'defense', 'specialAttack', 'specialDefense', 'speed'];
        add(text, 'p', `${ko ? '노력치' : 'Stat Points'}: ` + keys.map((key, i) => `${labels[i]} ${candidate.evs[key]}`).join(', '));
      }
    }
    const execution = result.execution;
    add(text, 'p', `${ko ? '소요 시간' : 'Time'}: ${(execution.durationMs / 1000).toFixed(1)}s · ${ko ? '총 토큰' : 'Total tokens'}: ${execution.totalTokens.toLocaleString('en-US')}`);
    parent.append(text);
    return id;
  }
  for (const scope of ['pokemon', 'team', 'recommendation', 'optimization']) {
    const result = readResult(`${format}-${locale}-${scope}-low`);
    const container = d.querySelector(`#${scope} > .analysis-showcase`);
    if (result.locale !== locale || result.battleFormat !== format || result.response.scope !== scope ||
        container.querySelector('.analysis-showcase-copy').dataset.source !== result.id) {
      throw new Error(`Mismatched analysis: ${format}/${locale}/${scope}`);
    }
    const id = attachText(container, result, `${scope}-accessible-result`);
    container.querySelector('a[data-analysis-image]').setAttribute('aria-details', id);
  }
  for (const img of d.querySelectorAll('img[src$=".png"]')) {
    const png = readFileSync(new URL(img.getAttribute('src').slice(1), publicRoot));
    img.width = png.readUInt32BE(16); img.height = png.readUInt32BE(20);
  }
  writeFileSync(fileURLToPath(path), '<!doctype html>\n' + d.documentElement.outerHTML + '\n');
  dom.window.close();
}
