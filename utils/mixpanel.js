import Mixpanel from "mixpanel";

let _client = null;
function getClient() {
  if (!process.env.MIXPANEL_TOKEN) return null;
  // host: this Mixpanel project is on EU data residency (eu.mixpanel.com) —
  // the default US endpoint silently drops events sent with an EU project's token.
  if (!_client) _client = Mixpanel.init(process.env.MIXPANEL_TOKEN, { host: "api-eu.mixpanel.com" });
  return _client;
}

// Fire-and-forget — a Mixpanel hiccup should never break signup or payment flows.
export function trackEvent(eventName, distinctId, properties = {}) {
  try {
    const client = getClient();
    if (!client) return;
    client.track(eventName, { distinct_id: distinctId, ...properties });
  } catch (err) {
    console.error("[MIXPANEL] track failed:", err.message);
  }
}

export function identifyUser(distinctId, traits = {}) {
  try {
    const client = getClient();
    if (!client) return;
    client.people.set(distinctId, traits);
  } catch (err) {
    console.error("[MIXPANEL] identify failed:", err.message);
  }
}
