const express = require('express');
const router = express.Router();
const login = require("../controller/login_contoroller");
const expense = require("../controller/exp_controller");
const ledger = require("../controller/ledger_controller");
const admin = require("../controller/admin_controller");
const slow = require("../controller/slow_controller");
const contact = require("../controller/contact_controller");
const vault = require("../controller/vault_controller");
const deploy = require("../controller/deploy_controller");
const authmiddlewre = require('../middleware/auth_middleware');
const { authorizationMiddleware, vaultAccessMiddleware } = require('../middleware/admin_middleware');
const upload = require('../middleware/multer_middleware');
const emailauth = require('../middleware/email_auth');
const { authLimiter, otpLimiter, contactLimiter } = require('../middleware/rate_limit');
const { createCategory, getCategories, updateCategory, deleteCategory, createSection, getSectionsByCategory, getSectionsByUser, updateSection, deleteSection, createItem, getItemsBySection, getItemsByUser, updateItem, deleteItem } = require('../controller/notes_controller');


router.route('/jwtcheck').get(authmiddlewre, (req, res) => {
  res.status(201).json({
    message: "ok"
  });
});

router.route('/signup').post(authLimiter, login.signup);
router.route('/login').post(authLimiter, emailauth, login.login);
router.route('/auth/google').post(authLimiter, login.googleAuth);
router.route('/verify-otp').post(otpLimiter, login.verifyEmailOtp);
router.route('/reset-password-otp').post(otpLimiter, login.resetPasswordWithOtp);
router.route('/resend-otp').post(otpLimiter, login.resendOtp);
router.route('/verify').get(login.verify);
router.route('/refresh').post(login.refreshToken);
router.route('/logout').post(login.logout);
router.route('/passreset').get(authmiddlewre, authorizationMiddleware(['user', 'admin']), login.passreset);
router.route('/setpassword').post(authLimiter, login.setpassword);
router.route('/checkmail').post(login.checkmail);
router.route('/photo').post(authmiddlewre, upload.single('image'), login.photo);
router.route('/updateuserdetail').post(authmiddlewre, login.updateuserdetail);
router.route('/cookieconsent').post(authmiddlewre, login.updateCookieConsent);

// NOTE: /test route was a one-time data migration endpoint (string dates → Date objects).
// Migration is complete — this route has been removed to prevent unintended bulk DB writes.
// router.route('/test').get(expense.allexpe);
router.route('/expdetail').post(authmiddlewre, expense.expdetail);
router.route('/explist').get(authmiddlewre, expense.explist);
router.route('/ledgersummary').get(authmiddlewre, expense.ledgerSummary);
router.route('/homesummary').get(authmiddlewre, expense.homeSummary);
router.route('/explistrange').get(authmiddlewre, expense.explistRange);
router.route('/ledgerdetail').get(authmiddlewre, expense.ledgerDetailList);
router.route('/addexpense').post(authmiddlewre, expense.addexpense);
router.route('/updateexp').post(authmiddlewre, authorizationMiddleware(['user', 'admin']), expense.updateexp);
router.route('/deleteExpense').post(authmiddlewre, authorizationMiddleware(['user', 'admin']), expense.delmany);
router.route('/userdata').get(authmiddlewre, expense.userdata);
router.route('/userledger').post(authmiddlewre, expense.userledger);

router.route('/addledger').post(authmiddlewre, ledger.addledger);
router.route('/updateledger').post(authmiddlewre, authorizationMiddleware(['user', 'admin']), ledger.updateledger);
router.route('/mergeledger').post(authmiddlewre, authorizationMiddleware(['user', 'admin']), ledger.mergeledger);
router.route('/deleteledger').post(authmiddlewre, authorizationMiddleware(['user', 'admin']), ledger.deleteledger);

/* 📨 CONTACT INQUIRIES ROUTES */
router.route('/contact').post(contactLimiter, contact.submitContact); // Public submission
router.route('/admin/contacts').get(authmiddlewre, authorizationMiddleware(['admin']), contact.getAllContacts); // Admin view all
router.route('/admin/contacts/:id').put(authmiddlewre, authorizationMiddleware(['admin']), contact.updateContactStatus); // Admin update status
router.route('/admin/contacts/:id').delete(authmiddlewre, authorizationMiddleware(['admin']), contact.deleteContact); // Admin delete

/* 🛡️ ADMIN ROUTES */
router.route('/admindash').get(authmiddlewre, authorizationMiddleware(['admin']), admin.admindash);
router.route('/adminexp').get(authmiddlewre, authorizationMiddleware(['admin']), admin.allexpense);
router.route('/adminuser').get(authmiddlewre, authorizationMiddleware(['admin']), admin.alluser);
router.route('/adminuserupdate').post(authmiddlewre, authorizationMiddleware(['admin']), admin.userupdate);
router.route('/admin/vault-access').post(authmiddlewre, authorizationMiddleware(['admin']), admin.toggleVaultAccess);
router.route('/removeuser').post(authmiddlewre, authorizationMiddleware(['admin']), admin.removeuser);
router.route('/deletemanyexp').post(authmiddlewre, authorizationMiddleware(['admin']), expense.Admindelmany);
router.route('/adminupdateexp').post(authmiddlewre, authorizationMiddleware(['admin']), expense.Asminupdateexp);

router.route('/slow').post(authmiddlewre, authorizationMiddleware(['admin']), slow.slow);
router.route('/stillslow').post(authmiddlewre, authorizationMiddleware(['admin']), slow.stillslow);

/* 🚀 SERVER DEPLOYMENT (ORACLE VPS /home/ubuntu/scripts/<project>.sh) */
router.route('/admin/deploy').post(authmiddlewre, authorizationMiddleware(['admin']), deploy.triggerDeploy);
router.route('/admin/deploy/:project').all(authmiddlewre, authorizationMiddleware(['admin']), deploy.triggerDeploy);
router.route('/deploy/:project').all(authmiddlewre, authorizationMiddleware(['admin']), deploy.triggerDeploy);
/* CATEGORY ROUTES */
router.route("/category").post(authmiddlewre, authorizationMiddleware(["admin"]), createCategory);
router.route("/category").get(authmiddlewre, getCategories);
router.route("/category/:id").put(authmiddlewre, authorizationMiddleware(["admin"]), updateCategory).delete(authmiddlewre, authorizationMiddleware(["admin"]), deleteCategory);

/* SECTION ROUTES */
router.route("/section").post(authmiddlewre, authorizationMiddleware(["admin"]), createSection);
router.route("/section/:id").put(authmiddlewre, authorizationMiddleware(["admin"]), updateSection).delete(authmiddlewre, authorizationMiddleware(["admin"]), deleteSection);

/* 🔒 ZERO-KNOWLEDGE ENCRYPTED CREDENTIAL VAULT (FEATURE FLAG + ADMIN DEFAULT) */
router.route('/admin/vault/meta').get(authmiddlewre, vaultAccessMiddleware, vault.getVaultMeta);
router.route('/admin/vault/init').post(authmiddlewre, vaultAccessMiddleware, vault.initVault);
router.route('/admin/vault/items').get(authmiddlewre, vaultAccessMiddleware, vault.getVaultItems);
router.route('/admin/vault/item').post(authmiddlewre, vaultAccessMiddleware, vault.createVaultItem);
router.route('/admin/vault/item/:id')
    .put(authmiddlewre, vaultAccessMiddleware, vault.updateVaultItem)
    .delete(authmiddlewre, vaultAccessMiddleware, vault.deleteVaultItem);

/* 📖 UTILITY: FINANCIAL ACCOUNT LEDGERS & DEBIT/CREDIT STATEMENTS */
const accountLedger = require('../controller/account_ledger_controller');
router.route('/util/ledgers').get(authmiddlewre, accountLedger.getAllLedgers);
router.route('/util/ledgers').post(authmiddlewre, accountLedger.createAccountLedger);
router.route('/util/ledgers/:id')
    .put(authmiddlewre, accountLedger.updateAccountLedger)
    .delete(authmiddlewre, accountLedger.deleteAccountLedger);
router.route('/util/ledgers/:id/statement').get(authmiddlewre, accountLedger.getLedgerStatement);
router.route('/util/ledgers/entry').post(authmiddlewre, accountLedger.addLedgerEntry);
router.route('/util/ledgers/entry/:id')
    .put(authmiddlewre, accountLedger.updateLedgerEntry)
    .delete(authmiddlewre, accountLedger.deleteLedgerEntry);

/* ✅ UTILITY: TODO TASKS */
const todo = require('../controller/todo_controller');
router.route('/util/todos').get(authmiddlewre, todo.getTodos);
router.route('/util/todos').post(authmiddlewre, todo.createTodo);
router.route('/util/todos/clear-completed').post(authmiddlewre, todo.clearCompletedTodos);
router.route('/util/todos/:id')
    .put(authmiddlewre, todo.updateTodo)
    .delete(authmiddlewre, todo.deleteTodo);
router.route('/util/todos/:id/toggle').patch(authmiddlewre, todo.toggleTodo);

module.exports = router;