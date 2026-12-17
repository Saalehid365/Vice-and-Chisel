/* WhatsApp alerts for new form submissions (booking + enquiry), sent through CallMeBot.

   Netlify runs a function with this exact name automatically after every verified (non-spam)
   form submission. It does nothing until these environment variables are set in Netlify
   (Project configuration > Environment variables), then redeploy:

     CALLMEBOT_PHONE    the WhatsApp number that receives alerts, with country code: +447810726426
     CALLMEBOT_APIKEY   the key CallMeBot sent to that number

   For more than one recipient, separate both with commas, in the same order:
     CALLMEBOT_PHONE=+447700900001,+447700900002   CALLMEBOT_APIKEY=111111,222222

   Email alerts are set up separately in Netlify and keep working if this fails. */

const MAX = 1400; // keep the message well inside CallMeBot's URL limits

const clean = (v, n = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// "07700 900123" / "+44 7700 900123" -> "447700900123" for a wa.me link
export function waNumber(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (/^0\d{10}$/.test(d)) d = '44' + d.slice(1);
  return /^\d{10,15}$/.test(d) ? d : '';
}

export function buildMessage(form, data) {
  const name = clean(data.name, 80);
  const first = name.split(' ')[0] || 'there';
  const phone = clean(data.phone, 40);
  const lines = [];
  let reply = '';

  if (form === 'booking') {
    const when = clean(data.when, 80) || [clean(data.date, 20), clean(data.time, 10)].filter(Boolean).join(' ');
    lines.push('*New booking request*', when);
    reply = `Hi ${first}, it's Sinan from Vice & Chisel. Confirming your consultation on ${when}. Any questions before then, just message here.`;
  } else if (form === 'enquiry') {
    lines.push('*New enquiry*');
    reply = `Hi ${first}, it's Sinan from Vice & Chisel. Thanks for your enquiry, when's a good time to talk?`;
  } else {
    lines.push(`*New form submission: ${clean(form, 40)}*`);
  }

  lines.push('');
  if (name) lines.push(`Name: ${name}`);
  if (phone) lines.push(`Phone: ${phone}`);
  if (data.email) lines.push(`Email: ${clean(data.email, 120)}`);
  const what = [clean(data.type, 40), clean(data.timing, 40)].filter(Boolean).join(', ');
  if (what) lines.push(`Project: ${what}`);
  if (data.postcode) lines.push(`Postcode: ${clean(data.postcode, 12).toUpperCase()}`);
  // photo links stay in the email / Netlify dashboard, not in a third-party message
  const photos = ['photo1', 'photo2', 'photo3'].filter((k) => data[k] && (data[k].url || data[k].filename || typeof data[k] === 'string')).length;
  if (photos) lines.push(`Photos: ${photos} attached (see the email or Netlify)`);
  const note = clean(data.notes || data.message, 500);
  if (note) lines.push('', note);

  const wa = waNumber(phone);
  if (wa && reply) lines.push('', 'Reply on WhatsApp:', `https://wa.me/${wa}?text=${encodeURIComponent(reply)}`);

  return lines.join('\n').slice(0, MAX);
}

export const handler = async (event) => {
  const phones = String(process.env.CALLMEBOT_PHONE || '').split(',').map((s) => s.trim()).filter(Boolean);
  const keys = String(process.env.CALLMEBOT_APIKEY || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!phones.length || phones.length !== keys.length) {
    console.log('WhatsApp alert skipped: CALLMEBOT_PHONE / CALLMEBOT_APIKEY not set (or counts differ).');
    return { statusCode: 200, body: 'skipped' };
  }

  let payload;
  try { ({ payload } = JSON.parse(event.body || '{}')); } catch { payload = null; }
  if (!payload) return { statusCode: 200, body: 'no payload' };

  const text = buildMessage(payload.form_name, payload.data || {});
  const results = await Promise.allSettled(phones.map(async (phone, i) => {
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(keys[i])}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const body = (await res.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${body}`);
    return body;
  }));
  results.forEach((r, i) => console.log(`WhatsApp alert to recipient ${i + 1}: ${r.status === 'fulfilled' ? 'sent' : 'failed, ' + r.reason?.message}`));
  // Always 200: a failed alert must never affect the visitor's submission.
  return { statusCode: 200, body: 'ok' };
};
