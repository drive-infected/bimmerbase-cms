'use strict';

module.exports = {
  routes: [{
    method: 'GET', path: '/catalogue/v1/engines/:generation',
    handler: 'catalogue.engines',
    config: { auth: false },
  }],
};
