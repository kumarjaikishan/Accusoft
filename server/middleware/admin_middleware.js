const user = require('../modals/login_schema');

const authorizationMiddleware = (accept = []) => {
  return async (req, res, next) => {
    if (!req.user || !req.user.userType) {
      return res.status(401).json({
        message: "Unauthorized"
      });
    }

    if (accept.includes(req.user.userType)) {
      return next();
    }

    return res.status(403).json({
      message: "Access Denied!"
    });
  };
};

// Live feature-flag check for Zero-Knowledge Vault:
// - Admins always have access by default (preserves existing admin vault data)
// - Non-admin users only have access when vaultEnabled === true
const vaultAccessMiddleware = async (req, res, next) => {
  try {
    const userId = req.userid || req.user?._id || req.user?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const dbUser = await user.findById(userId).select('isadmin userType vaultEnabled').lean();
    if (!dbUser) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (dbUser.isadmin === true || dbUser.userType === 'admin' || dbUser.vaultEnabled === true) {
      return next();
    }

    return res.status(403).json({
      message: "Vault access is not enabled for your account."
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to verify vault access." });
  }
};

module.exports = { authorizationMiddleware, vaultAccessMiddleware };