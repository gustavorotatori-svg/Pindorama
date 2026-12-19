import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./pipeline.mjs', import.meta.url), 'utf8');
const templates = source.slice(source.indexOf('const TEMPLATES'), source.indexOf('Object.keys(TEMPLATES)'));

test('prospecting copy has no sample/bonus + CTA reunião/visita in every template', () => {
  assert.equal((templates.match(/amostra/gi) || []).length, 0);
  assert.equal((templates.match(/bonific/gi) || []).length, 0);
  assert.equal((templates.match(/condi[çc][õo]es/gi) || []).length, 0);
  for (const key of ['email1_consultivo','email1_prova_social','email1_pergunta','email1_revenda','email2','email3']) {
    assert.ok(templates.includes(key + ':'), key);
  }
  assert.ok(templates.includes('15 min'));
  assert.ok(templates.includes('visita') || templates.includes('reunião') || templates.includes('reuniao'));
});

test('render removes remote GIF + escapes inserted content + aligns email2 subject', () => {
  assert.ok(source.includes("const GIF_TAG = '';"));
  assert.ok(!source.includes('iili.io/CkQ8gFR.gif'));
  assert.ok(source.includes('const escapeHtml = value => String(value)'));
  assert.ok(source.includes(".replace(/&/g, '&amp;')"));
  assert.ok(source.includes(".replace(/</g, '&lt;')"));
  assert.ok(source.includes(".replace(/>/g, '&gt;')"));
  assert.ok(source.includes(".replace(/\"/g, '&quot;')"));
  assert.ok(source.includes(".replace(/'/g, '&#39;')"));
  assert.ok(source.includes("${escapeHtml(p).replace(/\\n/g, '<br>')}"));
  assert.ok(!source.includes("${p.replace(/\\n/g, '<br>')}"));
  assert.ok(source.includes("if (step === 'email2') return `Posso agendar 15 min para apresentação para a ${first}?`;"));
});

test('copy alinhada à apresentação 2026 (linha real, sem produto inventado)', () => {
  assert.equal((templates.match(/jabuticaba/gi) || []).length, 0);
  assert.equal((templates.match(/Cl\u00e1ssica/gi) || []).length, 0);
  assert.ok(templates.includes('Prata'));
  assert.ok(templates.includes('Amburana'));
  assert.ok(templates.includes('Cobra Coral'));
  assert.ok(templates.includes('apresentação completa'));
});

test('assinatura alinhada ao material oficial (site + instagram)', () => {
  assert.ok(source.includes('drinkpindorama.com'));
  assert.ok(source.includes('@drinkpindorama'));
});
