'use strict';
const { getKey } = require('./keys');
/**
 * Real phone calls (Twilio / Exotel). In this prototype the browser
 * "simulated call" is the demo; this module only reports whether telephony is
 * configured. Even when configured it answers 501 — placing real calls to
 * elderly people needs consent flows and number verification we haven't built.
 */

const VARS = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER'];

function mode() {
  return VARS.every((v) => !!getKey(v)) ? 'twilio' : 'not_set';
}

/** → { status, body } for POST /api/telephony/call */
function placeCall(parent) {
  if (mode() === 'not_set') {
    return {
      status: 501,
      body: {
        error: 'key_not_set',
        message: 'Telephony key not set (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER). Use the simulated call.',
      },
    };
  }
  return {
    status: 501,
    body: {
      error: 'not_enabled',
      message: `Twilio is configured, but real phone calls are not enabled in this prototype. Use the simulated call for ${parent ? parent.name : 'the parent'}.`,
    },
  };
}

module.exports = { mode, placeCall };
