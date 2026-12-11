module.exports = function getJwtSecrets(env = process.env) {
  const access = env.JWT_ACCESS_SECRET?.trim();
  const refresh = env.JWT_REFRESH_SECRET?.trim();

  if (!access || !refresh) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set');
  }
  if (access.length < 32 || refresh.length < 32) {
    throw new Error('JWT secrets must be at least 32 characters');
  }
  if (access === refresh) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }

  return { access, refresh };
};
