const express = require('express');
const auth = require('../middleware/auth');
const router = express.Router();

router.get('/me', auth, (req, res) => res.json({
  success: true,
  data: { id: req.user.sub, name: req.user.name, email: req.user.email },
  message: 'Profile loaded',
}));

router.patch('/me', auth, (req, res) => res.json({ success: true, data: req.body, message: 'Profile updated' }));

module.exports = router;
