const serverless = require("serverless-http");
const app = require("../../server");

const expressHandler = serverless(app);

exports.handler = async (event, context) => {
  // Netlify rewrites /api/* to this function. Restore the Express route path.
  const nextEvent = { ...event };
  const prefix = "/.netlify/functions/api";
  if (nextEvent.path && nextEvent.path.startsWith(prefix)) {
    nextEvent.path = nextEvent.path.slice(prefix.length) || "/";
  }
  return expressHandler(nextEvent, context);
};
