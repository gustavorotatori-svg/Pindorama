// Resposta comercial para leads interessados: envia a apresentação Pindorama 2026 em anexo.
// Substitui a versão de 2026-10-23 (catálogo/condições/degustação), alinhado à política atual:
// sem amostra, sem bonificação, sem condições comerciais; CTA de reunião/visita de 15 min.
//
// Fila esperada: fila-interessados.json -> [{ "email": "...", "name": "..." }, ...]
// Execução: node scripts/resposta-quentes-2026-10-23.mjs [--dry-run]

import nodemailer from 'nodemailer';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { emailQuotaAvailable, recordEmailOutput } from '../email-quota.mjs';

const QUEUE_PATH = 'fila-interessados.json';
const LOG_PATH = 'apresentacao-sent-log.json';
const PDF_PATH = fileURLToPath(new URL('../apresentacao/Apresentacao-Pindorama-2026.pdf', import.meta.url));

const dryRun = process.argv.includes('--dry-run');
const MAIL_USER = process.env.GMAIL_USER;
const MAIL_PASS = process.env.GMAIL_APP_PASSWORD;
const hoje = new Date().toISOString().slice(0, 10);

const SIG = '\n\nAbraço,\nGustavo\nPindorama — Cachaça Artesanal\n(11) 91357-7900\nwww.drinkpindorama.com | @drinkpindorama';

if (!existsSync(QUEUE_PATH)) {
  console.log(`Nada a fazer: ${QUEUE_PATH} não existe. Crie a fila com [{ "email": "...", "name": "..." }].`);
  process.exit(0);
}
if (!existsSync(PDF_PATH)) throw new Error('Apresentação não encontrada em ' + PDF_PATH);

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
const fila = readJson(QUEUE_PATH);
const pdf = readFileSync(PDF_PATH);
const log = existsSync(LOG_PATH) ? readJson(LOG_PATH) : [];
const jaEnviados = new Set(log.map(x => String(x.email || '').toLowerCase()));
const leadsPath = 'leads-qualificados.json';
const leads = existsSync(leadsPath) ? readJson(leadsPath) : [];

let transporter = null;
function getTransporter() {
  if (!MAIL_USER || !MAIL_PASS) throw new Error('GMAIL_USER e GMAIL_APP_PASSWORD sao obrigatorios (exceto --dry-run)');
  if (!transporter) transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: MAIL_USER, pass: MAIL_PASS } });
  return transporter;
}

function primeiroNome(name, email) {
  const n = String(name || '').trim() || String(email || '').split('@')[0];
  return n.split(/\s+/)[0];
}

function texto(nome) {
  return `Olá ${nome},

Que bom seu retorno! Segue em anexo a apresentação completa da Pindorama.

Resumo: cachaça artesanal produzida na Fazenda das Palmas, no Vale do Café (RJ), com cana própria, sistema de agrofloresta e fermentação natural. Nossa linha:
- Prata (750ml, 40%): leve e frutada, ideal pura ou em drinks
- Ouro (700ml, 42%): envelhecida em Amburana, com notas de especiarias, baunilha e mel
- Cobra Coral (600ml, 39%): blend jovem com lotes escolhidos de outros alambiques

Podemos marcar 15 min ou uma visita para eu apresentar os produtos e a tabela? Qual o melhor dia e horário para você?` + SIG;
}

let sent = 0;
for (const item of fila) {
  const email = String(item.email || '').trim();
  if (!email) continue;
  const nome = primeiroNome(item.name, email);
  if (jaEnviados.has(email.toLowerCase())) {
    console.log('JÁ ENVIADO (skip): ' + email);
    continue;
  }
  if (dryRun) {
    console.log(`DRYRUN apresentacao: ${item.name || nome} <${email}> | anexo ${pdf.length} bytes`);
    continue;
  }
  if (!emailQuotaAvailable()) { console.log('QUOTA ESGOTADA — parando'); break; }
  await getTransporter().sendMail({
    from: `"Gustavo - Pindorama" <${MAIL_USER}>`,
    to: email,
    subject: `Pindorama — apresentação da linha (${nome})`,
    text: texto(nome),
    attachments: [{ filename: 'Apresentacao-Pindorama-2026.pdf', content: pdf, contentType: 'application/pdf' }]
  });
  recordEmailOutput();
  log.push({ email, name: item.name || '', kind: 'apresentacao', at: new Date().toISOString() });
  const lead = leads.find(l => String(l.email || '').toLowerCase() === email.toLowerCase());
  if (lead) {
    lead.apresentacaoEnviada = hoje;
    lead.context = ((lead.context || '') + ` | APRESENTAÇÃO ENVIADA ${hoje}`).trim();
  }
  jaEnviados.add(email.toLowerCase());
  console.log('APRESENTACAO OK: ' + (item.name || nome) + ' <' + email + '>');
  sent++;
}

if (!dryRun) {
  writeFileSync(LOG_PATH, JSON.stringify(log, null, 2));
  if (leads.length) writeFileSync(leadsPath, JSON.stringify(leads, null, 2) + '\n');
  console.log('Enviados: ' + sent);
}
