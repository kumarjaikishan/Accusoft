// const expense = require('../modals/exp_schema')
const user = require('../modals/login_schema')
const expense = require('../modals/exp_schema')
const ledger = require('../modals/ledger_schema')
const AccountLedger = require('../modals/account_ledger_schema')
const LedgerEntry = require('../modals/ledger_entry_schema')
const Todo = require('../modals/todo_schema')
const File = require('../modals/file_schema')
const Vault = require('../modals/vault_schema')
const VaultMeta = require('../modals/vault_meta_schema')
const asyncHandler = require('../utils/asyncHandler')
const { ApiError } = require('../utils/apierror')


// *--------------------------------------
// * Admin get all user expense data Logic
// *--------------------------------------
const allexpense = asyncHandler(async (req, res, next) => {
    // console.log(req.user);
    const query = await expense
        .find()
        .populate([{ path: 'userid', select: "name" }, { path: 'ledger', select: 'ledger' }])
        .sort({ date: -1, _id: -1 })
        .lean();
    return res.status(200).json({
        explist: query
    })
})

// *--------------------------------------
// * Admin get all user Logic
// *--------------------------------------
const alluser = asyncHandler(async (req, res, next) => {
    // Run user fetching and aggregation in parallel
    const [users, expenseCounts] = await Promise.all([
        user.find().select('-password -refreshTokens').sort({ createdAt: -1 }).lean(),
        expense.aggregate([
            {
                $group: {
                    _id: "$userid",
                    totalExpenses: { $sum: 1 }
                }
            }
        ])
    ]);

    // O(1) Map lookup with null safety
    const countMap = new Map(
        expenseCounts
            .filter(e => e && e._id)
            .map(e => [String(e._id), e.totalExpenses])
    );

    const usersWithExpenseCount = users.map(u => ({
        ...u,
        totalExpenses: countMap.get(String(u._id)) || 0
    }));

    return res.status(200).json({
        users: usersWithExpenseCount
    });
});


// *--------------------------------------
// * Admin user data update Logic
// *--------------------------------------
const userupdate = asyncHandler(async (req, res, next) => {
    const { id, name, phone, email, admin, verified, vaultEnabled } = req.body;
    if (id == null || name == null || phone == null || email == null || admin == null || verified == null) {
        throw new ApiError(422, "All Fields are Required");
    }

    const updateFields = { name, phone, email, isadmin: admin, isverified: verified };
    if (typeof vaultEnabled === 'boolean') {
        updateFields.vaultEnabled = admin ? true : vaultEnabled;
    } else if (admin === true) {
        updateFields.vaultEnabled = true;
    }

    const query = await user.findByIdAndUpdate(
        { _id: id },
        updateFields,
        { returnDocument: 'after' }
    );
    if (!query) {
        throw new ApiError(422, "Id Incorrect");
    }
    return res.status(200).json({
        message: "User Updated"
    });
});

// *--------------------------------------
// * Admin toggle per-user Vault feature flag
// *--------------------------------------
const toggleVaultAccess = asyncHandler(async (req, res) => {
    const { id, vaultEnabled } = req.body;
    if (!id || typeof vaultEnabled !== 'boolean') {
        throw new ApiError(400, "User id and vaultEnabled (boolean) are required");
    }

    const target = await user.findById(id).select('isadmin userType vaultEnabled').lean();
    if (!target) {
        throw new ApiError(404, "User not found");
    }

    // Keep Vault enabled by default for admins so admin data stays accessible
    if ((target.isadmin === true || target.userType === 'admin') && vaultEnabled === false) {
        throw new ApiError(400, "Vault access is always enabled for Admin accounts");
    }

    const updated = await user.findByIdAndUpdate(
        id,
        { $set: { vaultEnabled } },
        { returnDocument: 'after' }
    ).select('vaultEnabled isadmin').lean();

    return res.status(200).json({
        message: vaultEnabled ? "Vault access enabled for user" : "Vault access disabled for user",
        vaultEnabled: Boolean(updated?.vaultEnabled)
    });
});

// *--------------------------------------
// * Admin user delete & user Expense Delete Logic
// *--------------------------------------
const removeuser = asyncHandler(async (req, res, next) => {
    const { id } = req.body;
    if (!id) {
        throw new ApiError(422, "Id is Required");
    }

    const query = await user.findByIdAndDelete(id);
    if (!query) {
        throw new ApiError(404, "User not found");
    }

    await Promise.all([
        expense.deleteMany({ userid: id }),
        ledger.deleteMany({ userid: id }),
        AccountLedger.deleteMany({ userid: id }),
        LedgerEntry.deleteMany({ userid: id }),
        Todo.deleteMany({ userid: id }),
        File.deleteMany({ userid: id }),
        Vault.deleteMany({ userId: id }),
        VaultMeta.deleteMany({ userId: id })
    ]);

    return res.status(200).json({
        message: "User Removed"
    });
});

// *--------------------------------------
// * Admin user delete & user Expense Delete Logic
// *--------------------------------------
const admindash = asyncHandler(async (req, res, next) => {
    const [usersCount, expensesCount] = await Promise.all([
        user.estimatedDocumentCount(),
        expense.estimatedDocumentCount()
    ]);
    return res.status(200).json({
        userlen: usersCount,
        explen: expensesCount
    });
})



module.exports = { admindash, allexpense, alluser, userupdate, toggleVaultAccess, removeuser };

