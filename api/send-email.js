// =============================================================================
// ShareWise Automated Serverless Email Dispatch Gateway (Vercel + Local Node.js)
// Dedicated Engine: Gmail SMTP Relay (via nodemailer + Google App Password)
// Zero domain limits • Direct delivery to all recipient mailboxes
// =============================================================================

let nodemailer = null;
try {
  nodemailer = require('nodemailer');
} catch (_) {
  // Graceful fallback if nodemailer is loading
}

async function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch (_) { return {}; }
  }
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try {
        resolve(JSON.parse(data || '{}'));
      } catch (e) {
        resolve({});
      }
    });
  });
}

function ensureResponseHelpers(res) {
  if (!res.setHeader) {
    res.setHeader = function() {};
  }
  if (!res.status) {
    res.status = function(code) {
      this.statusCode = code;
      return this;
    };
  }
  if (!res.json) {
    res.json = function(data) {
      this.writeHead(this.statusCode || 200, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With'
      });
      this.end(JSON.stringify(data));
    };
  }
}

module.exports = async (req, res) => {
  ensureResponseHelpers(res);

  // Set CORS headers for browser requests
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return res.status(200).json({ status: 'ok' });
  }

  // Gateway status check (GET)
  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'online',
      service: 'ShareWise Automated Gmail SMTP Gateway',
      environment: process.env.VERCEL ? 'vercel-serverless' : 'local-node',
      provider: 'gmail-smtp',
      configured: true,
      hasNodemailer: !!nodemailer
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed. Use POST.' });
  }

  try {
    const body = await parseBody(req);
    const {
      to,
      subject,
      html,
      text,
      senderName = 'Mayank Jindal (ShareWise)'
    } = body;

    if (!to || !subject) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: "to" and "subject" are required.'
      });
    }

    // Determine target recipient array
    let recipients = [];
    if (Array.isArray(to)) {
      recipients = to.map(e => String(e).trim()).filter(Boolean);
    } else if (typeof to === 'string') {
      recipients = to.split(',').map(e => e.trim()).filter(Boolean);
    }

    if (recipients.length === 0) {
      return res.status(400).json({ success: false, error: 'No valid recipient email address found.' });
    }

    if (!nodemailer) {
      return res.status(500).json({
        success: false,
        error: 'Nodemailer is not available on this server.'
      });
    }

    const effectiveGmailUser = process.env.GMAIL_USER || 'jindalmayank019@gmail.com';
    const rawPass = process.env.GMAIL_APP_PASSWORD || 'kmffcjgdxtmymlxw';
    const cleanPass = rawPass.replace(/\s+/g, '');

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: effectiveGmailUser,
        pass: cleanPass
      }
    });

    // Sanitized Sender Name (uses current senderName or ShareWise fallback)
    const rawSender = String(senderName || 'ShareWise').replace(/["\r\n<>]/g, '').trim() || 'ShareWise';
    const effectiveSenderName = rawSender.includes('ShareWise') ? rawSender : `${rawSender} via ShareWise`;

    // Clean subject line: strip spam-triggering tags and raw currency symbols
    const cleanSubject = String(subject || '')
      .replace(/\[ShareWise\]\s*/gi, '')
      .replace(/[₹$€£]/g, 'Rs ')
      .trim();

    const mailOptions = {
      from: `"${effectiveSenderName}" <${effectiveGmailUser}>`,
      to: recipients,
      replyTo: effectiveGmailUser,
      subject: cleanSubject,
      text: text || cleanSubject,
      html: html || `<p>${(text || cleanSubject).replace(/\n/g, '<br>')}</p>`,
      headers: {
        'X-Mailer': 'ShareWise App',
        'X-Priority': '3',
        'X-Auto-Response-Suppress': 'OOF, AutoReply',
        'List-Unsubscribe': `<mailto:${effectiveGmailUser}?subject=unsubscribe>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        'Feedback-ID': 'sharewise:notifications:transactional'
      }
    };

    const info = await transporter.sendMail(mailOptions);
    return res.status(200).json({
      success: true,
      provider: 'gmail-smtp',
      id: info.messageId,
      recipients: recipients,
      message: `Dispatched directly from ${effectiveGmailUser} to ${recipients.join(', ')} via Gmail SMTP`
    });

  } catch (err) {
    console.error('Email Gateway Error:', err);
    return res.status(500).json({
      success: false,
      provider: 'gmail-smtp',
      error: err.message || 'Gmail dispatch failed.'
    });
  }
};
