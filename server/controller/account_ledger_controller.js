const AccountLedger = require('../modals/account_ledger_schema');
const LedgerEntry = require('../modals/ledger_entry_schema');
const expense = require('../modals/exp_schema');
const ledmodel = require('../modals/ledger_schema');
const asyncHandler = require('../utils/asyncHandler');
const { ApiError } = require('../utils/apierror');
const mongoose = require('mongoose');

// Helper to convert string to ObjectId
const toObjId = (id) => new mongoose.Types.ObjectId(id);

// Capitalize words helper
const capitalize = (val) => {
    if (!val || typeof val !== 'string') return '';
    return val
        .trim()
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
};

/**
 * 1. Get All Ledgers with Summary (Total Payable, Total Receivable, Net Balance, entry count)
 */
const getAllLedgers = asyncHandler(async (req, res) => {
    const userId = req.userid;
    if (!userId) throw new ApiError(401, 'Unauthorized');

    const [ledgers, ledgerSummaries] = await Promise.all([
        AccountLedger.find({ userid: userId })
            .populate('linkedExpenseLedger', 'ledger budget')
            .sort({ name: 1 })
            .lean(),
        LedgerEntry.aggregate([
            { $match: { userid: toObjId(userId) } },
            {
                $group: {
                    _id: '$ledgerId',
                    totalCredit: {
                        $sum: { $cond: [{ $eq: ['$type', 'CREDIT'] }, '$amount', 0] }
                    },
                    totalDebit: {
                        $sum: { $cond: [{ $eq: ['$type', 'DEBIT'] }, '$amount', 0] }
                    },
                    transactionCount: { $sum: 1 },
                    lastEntryDate: { $max: '$date' }
                }
            }
        ])
    ]);

    const summaryMap = {};
    ledgerSummaries.forEach(s => {
        summaryMap[s._id.toString()] = s;
    });

    let totalPayable = 0;
    let totalReceivable = 0;

    const populatedLedgers = ledgers.map(led => {
        const sum = summaryMap[led._id.toString()] || { totalCredit: 0, totalDebit: 0, transactionCount: 0, lastEntryDate: null };
        const totalCredit = sum.totalCredit;
        const totalDebit = sum.totalDebit;
        const netBalance = totalCredit - totalDebit;

        if (netBalance >= 0) {
            totalPayable += netBalance;
        } else {
            totalReceivable += Math.abs(netBalance);
        }

        return {
            ...led,
            totalCredit,
            totalDebit,
            netBalance,
            balanceStatus: netBalance >= 0 ? 'PAYABLE' : 'RECEIVABLE',
            transactionCount: sum.transactionCount,
            lastEntryDate: sum.lastEntryDate
        };
    });

    res.status(200).json({
        success: true,
        stats: {
            totalPayable,
            totalReceivable,
            netPayable: totalPayable - totalReceivable,
            totalLedgers: ledgers.length
        },
        ledgers: populatedLedgers
    });
});

/**
 * 2. Create New Account Ledger
 */
const createAccountLedger = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { name, linkedExpenseLedger } = req.body;
    const formattedName = capitalize(name);

    if (!formattedName) {
        throw new ApiError(400, 'Ledger Name is required');
    }

    const existing = await AccountLedger.findOne({ userid: userId, name: formattedName }).lean();
    if (existing) {
        throw new ApiError(400, `Ledger "${formattedName}" already exists`);
    }

    let validLinkedLedgerDoc = null;
    if (linkedExpenseLedger && mongoose.Types.ObjectId.isValid(linkedExpenseLedger)) {
        validLinkedLedgerDoc = await ledmodel
            .findOne({ _id: linkedExpenseLedger, userid: userId })
            .select('_id ledger budget')
            .lean();
    }

    const newLedger = await AccountLedger.create({
        userid: userId,
        name: formattedName,
        linkedExpenseLedger: validLinkedLedgerDoc ? validLinkedLedgerDoc._id : null
    });

    res.status(201).json({
        success: true,
        message: 'Ledger created successfully',
        ledger: {
            ...newLedger.toObject(),
            linkedExpenseLedger: validLinkedLedgerDoc
        }
    });
});

/**
 * 3. Update Account Ledger Name & Linked Expense Ledger
 */
const updateAccountLedger = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { id } = req.params;
    const { name, linkedExpenseLedger } = req.body;
    const formattedName = capitalize(name);

    if (!formattedName) {
        throw new ApiError(400, 'Ledger Name is required');
    }

    const duplicate = await AccountLedger.findOne({
        userid: userId,
        name: formattedName,
        _id: { $ne: id }
    }).lean();

    if (duplicate) {
        throw new ApiError(400, `Ledger "${formattedName}" already exists`);
    }

    let validLinkedLedgerDoc = null;
    if (linkedExpenseLedger && mongoose.Types.ObjectId.isValid(linkedExpenseLedger)) {
        validLinkedLedgerDoc = await ledmodel
            .findOne({ _id: linkedExpenseLedger, userid: userId })
            .select('_id ledger budget')
            .lean();
    }

    const updated = await AccountLedger.findOneAndUpdate(
        { _id: id, userid: userId },
        {
            name: formattedName,
            linkedExpenseLedger: validLinkedLedgerDoc ? validLinkedLedgerDoc._id : null
        },
        { returnDocument: 'after' }
    ).lean();

    if (!updated) {
        throw new ApiError(404, 'Ledger not found');
    }

    res.status(200).json({
        success: true,
        message: 'Ledger updated successfully',
        ledger: {
            ...updated,
            linkedExpenseLedger: validLinkedLedgerDoc
        }
    });
});

/**
 * 4. Delete Account Ledger
 */
const deleteAccountLedger = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { id } = req.params;

    const deleted = await AccountLedger.findOneAndDelete({ _id: id, userid: userId });
    if (!deleted) {
        throw new ApiError(404, 'Ledger not found');
    }

    // Clean up any linked expenses generated from entries in this ledger
    const entriesWithExpense = await LedgerEntry.find({
        ledgerId: id,
        userid: userId,
        linkedExpenseId: { $ne: null }
    }).select('linkedExpenseId').lean();

    const linkedExpenseIds = entriesWithExpense
        .map(e => e.linkedExpenseId)
        .filter(Boolean);

    await Promise.all([
        linkedExpenseIds.length > 0
            ? expense.deleteMany({ _id: { $in: linkedExpenseIds }, userid: userId })
            : Promise.resolve(),
        LedgerEntry.deleteMany({ ledgerId: id, userid: userId })
    ]);

    res.status(200).json({
        success: true,
        message: 'Ledger and all associated entries deleted successfully'
    });
});

/**
 * 5. Get Single Ledger Statement with Running Balance & Date Filtering
 */
const getLedgerStatement = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { id } = req.params;
    const { year, month, fromDate, toDate } = req.query;

    const ledger = await AccountLedger.findOne({ _id: id, userid: userId })
        .populate('linkedExpenseLedger', 'ledger budget')
        .lean();
    if (!ledger) {
        throw new ApiError(404, 'Ledger not found');
    }

    const filter = { userid: toObjId(userId), ledgerId: toObjId(id) };

    if (fromDate && toDate) {
        filter.date = {
            $gte: new Date(fromDate),
            $lte: new Date(new Date(toDate).setHours(23, 59, 59, 999))
        };
    } else if (year && year !== 'all') {
        const y = parseInt(year, 10);
        if (month !== undefined && month !== '' && month !== 'all') {
            const m = parseInt(month, 10);
            const start = new Date(y, m, 1);
            const end = new Date(y, m + 1, 0, 23, 59, 59, 999);
            filter.date = { $gte: start, $lte: end };
        } else {
            const start = new Date(y, 0, 1);
            const end = new Date(y, 11, 31, 23, 59, 59, 999);
            filter.date = { $gte: start, $lte: end };
        }
    }

    let totalCredit = 0;
    let totalDebit = 0;
    let transactionCount = 0;
    let calculatedEntries;

    if (filter.date) {
        const baseMatch = { userid: toObjId(userId), ledgerId: toObjId(id) };
        const statsFacet = {
            summary: [
                {
                    $group: {
                        _id: null,
                        totalCredit: {
                            $sum: { $cond: [{ $eq: ['$type', 'CREDIT'] }, '$amount', 0] }
                        },
                        totalDebit: {
                            $sum: { $cond: [{ $ne: ['$type', 'CREDIT'] }, '$amount', 0] }
                        },
                        transactionCount: { $sum: 1 }
                    }
                }
            ]
        };

        if (filter.date.$gte) {
            statsFacet.opening = [
                { $match: { date: { $lt: filter.date.$gte } } },
                {
                    $group: {
                        _id: null,
                        openingBalance: {
                            $sum: {
                                $cond: [
                                    { $eq: ['$type', 'CREDIT'] },
                                    '$amount',
                                    { $multiply: ['$amount', -1] }
                                ]
                            }
                        }
                    }
                }
            ];
        }

        const [statsAgg, rangeEntries] = await Promise.all([
            LedgerEntry.aggregate([
                { $match: baseMatch },
                { $facet: statsFacet }
            ]),
            LedgerEntry.find(filter).sort({ date: 1, createdAt: 1 }).lean()
        ]);

        const summaryRow = statsAgg[0]?.summary?.[0];
        totalCredit = Number(summaryRow?.totalCredit) || 0;
        totalDebit = Number(summaryRow?.totalDebit) || 0;
        transactionCount = Number(summaryRow?.transactionCount) || 0;

        let runningBalance = Number(statsAgg[0]?.opening?.[0]?.openingBalance) || 0;
        calculatedEntries = rangeEntries.map((item) => {
            const amt = Number(item.amount) || 0;
            runningBalance += item.type === 'CREDIT' ? amt : -amt;
            return {
                ...item,
                runningBalance,
                balanceFormatted: runningBalance
            };
        });
    } else {
        const allEntries = await LedgerEntry.find({ userid: userId, ledgerId: id }).sort({ date: 1, createdAt: 1 }).lean();
        let runningBalance = 0;

        calculatedEntries = allEntries.map((item) => {
            const amt = Number(item.amount) || 0;
            if (item.type === 'CREDIT') {
                runningBalance += amt;
                totalCredit += amt;
            } else {
                runningBalance -= amt;
                totalDebit += amt;
            }

            return {
                ...item,
                runningBalance,
                balanceFormatted: runningBalance
            };
        });
        transactionCount = calculatedEntries.length;
    }

    // Show latest entries on top (newest date / entry first)
    const latestFirstEntries = calculatedEntries.reverse();

    res.status(200).json({
        success: true,
        ledger,
        summary: {
            totalCredit,
            totalDebit,
            netBalance: totalCredit - totalDebit,
            balanceStatus: (totalCredit - totalDebit) >= 0 ? 'PAYABLE' : 'RECEIVABLE',
            transactionCount
        },
        entries: latestFirstEntries
    });
});

/**
 * 6. Add Entry to a Ledger (Debit / Credit)
 * If DEBIT and ledger is linked to an expense category, automatically records an entry in the main Expense ledger!
 */
const addLedgerEntry = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { ledgerId, date, particular, type, amount } = req.body;

    if (!ledgerId || !particular || !type || amount === undefined) {
        throw new ApiError(400, 'Ledger, Particular, Type (CREDIT/DEBIT) and Amount are required');
    }

    const normalizedType = type.toUpperCase();
    if (!['CREDIT', 'DEBIT'].includes(normalizedType)) {
        throw new ApiError(400, 'Entry type must be CREDIT or DEBIT');
    }

    const ledger = await AccountLedger.findOne({ _id: ledgerId, userid: userId });
    if (!ledger) {
        throw new ApiError(404, 'Account ledger not found');
    }

    const entryAmount = Math.abs(Number(amount));
    const entryDate = date ? new Date(date) : new Date();
    const cleanParticular = particular.trim();

    // Auto-create expense in main Expense tracker if DEBIT and linked
    // Pre-generate ObjectIds so both writes execute in parallel (1 round trip instead of 3)
    const shouldSyncExpense = normalizedType === 'DEBIT' && Boolean(ledger.linkedExpenseLedger);
    const entryId = new mongoose.Types.ObjectId();
    const linkedExpenseId = shouldSyncExpense ? new mongoose.Types.ObjectId() : null;

    const writes = [
        LedgerEntry.create({
            _id: entryId,
            userid: userId,
            ledgerId,
            date: entryDate,
            particular: cleanParticular,
            type: normalizedType,
            amount: entryAmount,
            linkedExpenseId
        })
    ];

    if (shouldSyncExpense) {
        writes.push(
            expense.create({
                _id: linkedExpenseId,
                userid: userId,
                ledger: ledger.linkedExpenseLedger,
                date: entryDate,
                amount: entryAmount,
                narration: `${cleanParticular} (${ledger.name})`,
                accountLedgerEntryId: entryId
            })
        );
    }

    const [newEntry] = await Promise.all(writes);
    const expenseSynced = shouldSyncExpense;

    res.status(201).json({
        success: true,
        message: expenseSynced 
            ? 'Transaction entry added & auto-recorded in Expense ledger' 
            : 'Transaction entry added',
        entry: newEntry,
        expenseSynced
    });
});

/**
 * 7. Update Ledger Entry
 * Automatically keeps linked expense in sync (or deletes if changed to CREDIT)
 */
const updateLedgerEntry = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { id } = req.params;
    const { date, particular, type, amount } = req.body;

    const existingEntry = await LedgerEntry.findOne({ _id: id, userid: userId });
    if (!existingEntry) {
        throw new ApiError(404, 'Ledger entry not found');
    }

    const ledger = await AccountLedger.findOne({ _id: existingEntry.ledgerId, userid: userId });
    if (!ledger) {
        throw new ApiError(404, 'Account ledger not found');
    }

    const updateData = {};
    if (date) updateData.date = new Date(date);
    if (particular) updateData.particular = particular.trim();
    if (type) updateData.type = type.toUpperCase();
    if (amount !== undefined) updateData.amount = Math.abs(Number(amount));

    const finalType = updateData.type || existingEntry.type;
    const finalAmount = updateData.amount !== undefined ? updateData.amount : existingEntry.amount;
    const finalDate = updateData.date || existingEntry.date;
    const finalParticular = updateData.particular || existingEntry.particular;

    // Handle linked expense synchronization
    if (existingEntry.linkedExpenseId) {
        if (finalType === 'DEBIT') {
            await expense.findByIdAndUpdate(existingEntry.linkedExpenseId, {
                date: finalDate,
                amount: finalAmount,
                narration: `${finalParticular} (${ledger.name})`
            });
        } else {
            // Changed from DEBIT to CREDIT -> delete the auto-created expense
            await expense.findByIdAndDelete(existingEntry.linkedExpenseId);
            updateData.linkedExpenseId = null;
        }
    } else if (finalType === 'DEBIT' && ledger.linkedExpenseLedger) {
        // Was CREDIT and is now DEBIT -> create the linked expense
        const createdExp = await expense.create({
            userid: userId,
            ledger: ledger.linkedExpenseLedger,
            date: finalDate,
            amount: finalAmount,
            narration: `${finalParticular} (${ledger.name})`,
            accountLedgerEntryId: existingEntry._id
        });
        updateData.linkedExpenseId = createdExp._id;
    }

    const updated = await LedgerEntry.findOneAndUpdate(
        { _id: id, userid: userId },
        updateData,
        { returnDocument: 'after' }
    );

    res.status(200).json({
        success: true,
        message: 'Entry updated successfully',
        entry: updated
    });
});

/**
 * 8. Delete Ledger Entry
 * Automatically deletes the linked expense if one was created
 */
const deleteLedgerEntry = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { id } = req.params;

    const deleted = await LedgerEntry.findOneAndDelete({ _id: id, userid: userId });
    if (!deleted) {
        throw new ApiError(404, 'Entry not found');
    }

    if (deleted.linkedExpenseId) {
        await expense.findByIdAndDelete(deleted.linkedExpenseId);
    }

    res.status(200).json({
        success: true,
        message: 'Entry deleted successfully'
    });
});

module.exports = {
    getAllLedgers,
    createAccountLedger,
    updateAccountLedger,
    deleteAccountLedger,
    getLedgerStatement,
    addLedgerEntry,
    updateLedgerEntry,
    deleteLedgerEntry
};
