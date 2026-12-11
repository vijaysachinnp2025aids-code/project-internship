const jwt = require('jsonwebtoken');
const getJwtSecrets = require('../config/jwt');

module.exports = function verifyAccessToken(token, secret) {
  return jwt.verify(token, secret ?? getJwtSecrets().access);
};
