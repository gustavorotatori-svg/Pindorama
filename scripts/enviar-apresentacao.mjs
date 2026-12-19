// Envia a apresentação Pindorama 2026 (anexo) quando o cliente demonstra interesse,
// ou faz follow-up referenciando a apresentação. Sem amostra/bonificação; CTA reunião/visita.
//
// Uso:
//   node scripts/enviar-apresentacao.mjs --email contato@cliente.com.br --name "Cliente" --dry-run
//   node scripts/enviar-apresentacao.mjs --email contato@cliente.com.br --name "Cliente"
//   node scripts/enviar-apresentacao.mjs --email contato@cliente.com.br --name "Cliente" --followup
//   node scripts/enviar-apresentacao.mjs --file lote-interessados.json --dry-run
//
// Fatos e regras: apresentacao/APRESENTACAO-PINDORAMA-2026-FATOS.md

import nodemailer from 'nodemailer';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { emailQuotaAvailable, recordEmailOutput } from '../email-quota.mjs';

const PDF_PATH = fileURLToPath(new URL('../apresentacao/Apresentacao-Pindorama-2026.pdf', import.meta.url));
const LOG_PATH = 'apresentacao-sent-log.json';
const MAIL_USER = process.env.GMAIL_USER;
const MAIL_PASS = process.env.GMAIL_APP_PASSWORD;

const args = process.argv.slice(2);
function arg(name) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }
function hasFlag(name) { return args.includes(name); }

const dryRun = hasFlag('--dry-run');
const followup = hasFlag('--followup');
const fileArg = arg('--file');
const limit = Number.parseInt(arg('--limit') || '', 10);

let targets = [];
if (fileArg) {
  const raw = JSON.parse(readFileSync(fileArg, 'utf-8').replace(/^\uFEFF/, ''));
  const items = Array.isArray(raw) ? raw : (Array.isArray(raw.leads) ? raw.leads : []);
  targets = items
    .map(x => ({ email: String((x && x.email) || x || '').trim(), name: String((x && x.name) || '').trim() }))
    .filter(x => x.email);
} else {
  const email = String(arg('--email') || '').trim();
  if (email) targets = [{ email, name: String(arg('--name') || '').trim() }];
}
if (limit > 0) targets = targets.slice(0, limit);
if (!targets.length) {
  console.log('Uso: node scripts/enviar-apresentacao.mjs --email <email> [--name <nome>] [--followup] [--dry-run]');
  console.log('     node scripts/enviar-apresentacao.mjs --file <lote.json> [--limit N] [--followup] [--dry-run]');
  process.exit(1);
}

const SIG = '\n\nAbraço,\nGustavo\nPindorama — Cachaça Artesanal\n(11) 91357-7900\nwww.drinkpindorama.com | @drinkpindorama';

function primeiroNome(name, email) {
  const n = String(name || '').trim() || String(email || '').split('@')[0];
  return n.split(/\s+/)[0];
}

function textoInteresse(nome) {
  return `Olá ${nome},

Que bom seu retorno! Segue em anexo a apresentação completa da Pindorama.

Resumo: cachaça artesanal produzida na Fazenda das Palmas, no Vale do Café (RJ), com cana própria, sistema de agrofloresta e fermentação natural. Nossa linha:
- Prata (750ml, 40%): leve e frutada, ideal pura ou em drinks
- Ouro (700ml, 42%): envelhecida em Amburana, com notas de especiarias, baunilha e mel
- Cobra Coral (600ml, 39%): blend jovem com lotes escolhidos de outros alambiques

Podemos marcar 15 min ou uma visita para eu apresentar os produtos e a tabela? Qual o melhor dia e horário para você?` + SIG;
}

function textoFollowup(nome) {
  return `Olá ${nome},

Retomando: você chegou a ver a apresentação que enviei? Deixo ela anexa novamente, com a linha Pindorama (Prata, Ouro envelhecida em Amburana e Cobra Coral).

Se fizer sentido, agendo 15 min ou uma visita para apresentar os produtos e a tabela. Se não for o momento, é só responder "não" que encerro por aqui.` + SIG;
}

function assunto(nome, isFollowup) {
  return isFollowup
    ? `Pindorama — retomando a apresentação (${nome})`
    : `Pindorama — apresentação da linha (${nome})`;
}

let transporter = null;
function getTransporter() {
  if (!MAIL_USER || !MAIL_PASS) throw new Error('GMAIL_USER e GMAIL_APP_PASSWORD sao obrigatorios (exceto --dry-run)');
  if (!transporter) transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: MAIL_USER, pass: MAIL_PASS } });
  return transporter;
}

const pdf = existsSync(PDF_PATH) ? readFileSync(PDF_PATH) : null;
if (!pdf) throw new Error('Apresentação não encontrada em ' + PDF_PATH);

const log = existsSync(LOG_PATH) ? JSON.parse(readFileSync(LOG_PATH, 'utf-8')) : [];
let sent = 0;
for (const t of targets) {
  const nome = primeiroNome(t.name, t.email);
  const kind = followup ? 'followup' : 'apresentacao';
  if (dryRun) {
    console.log(`DRYRUN ${kind}: ${t.name || nome} <${t.email}> | assunto: ${assunto(nome, followup)} | anexo: Apresentacao-Pindorama-2026.pdf (${pdf.length} bytes)`);
    continue;
  }
  if (!emailQuotaAvailable()) { console.log('QUOTA ESGOTADA — parando'); break; }
  await getTransporter().sendMail({
    from: `"Gustavo - Pindorama" <${MAIL_USER}>`,
    to: t.email,
    subject: assunto(nome, followup),
    text: followup ? textoFollowup(nome) : textoInteresse(nome),
    attachments: [{ filename: 'Apresentacao-Pindorama-2026.pdf', content: pdf, contentType: 'application/pdf' }]
  });
  recordEmailOutput();
  log.push({ email: t.email, name: t.name || '', kind, at: new Date().toISOString() });
  sent++;
  console.log(`${kind.toUpperCase()} OK: ${t.name || nome} <${t.email}>`);
}
if (!dryRun) {
  writeFileSync(LOG_PATH, JSON.stringify(log, null, 2));
  console.log('Enviados: ' + sent);
}
