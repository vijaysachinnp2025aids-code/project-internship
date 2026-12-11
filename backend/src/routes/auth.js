const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const User = require('../models/User');
const auth = require('../middleware/auth');
const getJwtSecrets = require('../config/jwt');

const router = express.Router();
const accessSecret = () => getJwtSecrets().access;
const refreshSecret = () => getJwtSecrets().refresh;

function signAccess(user) {
  return jwt.sign({ sub: user.id, name: user.name, email: user.email }, accessSecret(), { expiresIn: '15m' });
}

function signRefresh(user) {
  return jwt.sign({ sub: user.id }, refreshSecret(), { expiresIn: '7d' });
}

router.post('/register', async (req, res, next) => {
  try {
    const input = z.object({
      name: z.string().trim().min(2).max(60),
      email: z.string().trim().email(),
      password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/),
    }).parse(req.body);
    if (await User.findOne({ email: input.email.toLowerCase() })) {
      return res.status(409).json({ success: false, message: 'An account with that email already exists', errors: [] });
    }
    const user = await User.create({ name: input.name, email: input.email, passwordHash: await bcrypt.hash(input.password, 12) });
    const accessToken = signAccess(user);
    res.cookie('refreshToken', signRefresh(user), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.status(201).json({ success: true, data: { accessToken, user: { id: user.id, name: user.name, email: user.email, theme: user.theme } }, message: 'Account created' });
  } catch (err) { next(err.status ? err : Object.assign(new Error(err.message), { status: 400 })); }
});

router.post('/login', async (req, res, next) => {
  try {
    const input = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const user = await User.findOne({ email: input.email.toLowerCase() });
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      return res.status(401).json({ success: false, message: 'Email or password is incorrect', errors: [] });
    }
    res.cookie('refreshToken', signRefresh(user), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({ success: true, data: { accessToken: signAccess(user), user: { id: user.id, name: user.name, email: user.email, theme: user.theme } }, message: 'Signed in' });
  } catch (err) { next(Object.assign(new Error(err.message), { status: 400 })); }
});

router.post('/refresh', (req, res) => {
  try {
    const payload = jwt.verify(req.cookies.refreshToken, refreshSecret());
    res.json({ success: true, data: { accessToken: jwt.sign({ sub: payload.sub }, accessSecret(), { expiresIn: '15m' }) }, message: 'Session refreshed' });
  } catch {
    res.status(401).json({ success: false, message: 'Refresh session expired', errors: [] });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('refreshToken');
  res.json({ success: true, data: null, message: 'Signed out' });
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await User.findOne({ email: email.toLowerCase() });
    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      user.resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
      user.resetTokenExpires = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();
    }
    res.json({ success: true, data: null, message: 'If the account exists, reset instructions have been sent' });
  } catch (err) { next(Object.assign(new Error(err.message), { status: 400 })); }
});

router.post('/reset-password/:token', async (req, res, next) => {
  try {
    const input = z.object({ password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/) }).parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(req.params.token).digest('hex');
    const user = await User.findOne({ resetTokenHash: tokenHash, resetTokenExpires: { $gt: new Date() } });
    if (!user) return res.status(400).json({ success: false, message: 'Reset link is invalid or expired', errors: [] });
    user.passwordHash = await bcrypt.hash(input.password, 12);
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    await user.save();
    res.json({ success: true, data: null, message: 'Password updated' });
  } catch (err) { next(Object.assign(new Error(err.message), { status: 400 })); }
});

router.get('/me', auth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.sub).select('-passwordHash');
    res.json({ success: true, data: user, message: 'Profile loaded' });
  } catch (err) { next(err); }
});

router.patch('/me', auth, async (req, res, next) => {
  try {
    const input = z.object({ name: z.string().trim().min(2).optional(), theme: z.enum(['light', 'dark']).optional(), avatarUrl: z.string().url().optional() }).parse(req.body);
    const user = await User.findByIdAndUpdate(req.user.sub, input, { new: true, runValidators: true }).select('-passwordHash');
    res.json({ success: true, data: user, message: 'Profile updated' });
  } catch (err) { next(Object.assign(new Error(err.message), { status: 400 })); }
});

module.exports = router;
