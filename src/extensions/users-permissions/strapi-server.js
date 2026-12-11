'use strict';

module.exports = (plugin) => {
  // Pause public account endpoints. Strapi admin has its own router.
  plugin.routes['content-api'] = { type: 'content-api', routes: [] };
  return plugin;
};
