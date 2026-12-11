const verifyAccessToken = require('../utils/accessToken');

module.exports = function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) return res.status(401).json({ success: false, message: 'Authentication required', errors: [] });
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired access token', errors: [] });
  }
};
