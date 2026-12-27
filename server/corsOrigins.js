// Additional native origin is opt-in. It never changes account authorization.
function allowedOrigins(clientUrl, allowIOS = process.env.PLANWISE_ALLOW_IOS) {
  return allowIOS === 'true' ? [clientUrl, 'capacitor://localhost'] : [clientUrl];
}
module.exports = { allowedOrigins };
