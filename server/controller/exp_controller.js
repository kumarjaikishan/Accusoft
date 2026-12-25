const ledger = require('../modals/ledger_schema')
const expense = require('../modals/exp_schema')
const user = require('../modals/login_schema')
const LedgerEntry = require('../modals/ledger_entry_schema')
const asyncHandler = require('../utils/asyncHandler')
const { ApiError } = require('../utils/apierror')
const dayjs = require('dayjs')
const mongoose = require('mongoose')

// Shorthand: convert string userId to ObjectId (avoids repeating in every handler)
const toObjId = (id) => new mongoose.Types.ObjectId(id);


// *--------------------------------------
// * User Registration Logic
// *--------------------------------------
// const allexpe = asyncHandler(async (req, res, next) => {
//   const query = await expense.find()
//   for (const doc of query) {
//     doc.date = dayjs(doc.date).toDate();
//     await doc.save();
//   }

//   return res.status(200).json({message:'updated'}); 
// });

// const allexpe = asyncHandler(async (req, res, next) => {
//   await expense.updateMany(
//     { date: { $type: "string" } }, // only update if date is stored as string
//     [
//       {
//         $set: {
//           date: {
//             $dateFromString: { dateString: "$date" }
//           }
//         }
//       }
//     ]
//   );

//   res.status(200).json({ message: 'All string dates converted to Date objects' });
// });

const allexpe = asyncHandler(async (req, res, next) => {
    await expense.updateMany(
        { date: { $type: "string" } }, // only if date is stored as string
        [
            {
                $set: {
                    date: {
                        $dateFromString: {
                            dateString: "$date",
                            timezone: "UTC" // ensures ISO normalization
                        }
                    }
                }
            }
        ]
    );

    res.status(200).json({ message: 'All string dates converted to Date objects in UTC' });
});

const addexpense = asyncHandler(async (req, res, next) => {
    //  throw new ApiError(400, "All Fields are Required");
    const { ledger, date, amount, narration } = req.body;

    if (!ledger || !date || !amount || !narration) {
        throw new ApiError(400, "All Fields are Required");
    }

    await expense.create({
        userid: req.userid,
        ledger,
        date,
        amount,
        narration
    });

    // smart denormalized update
    await user.updateOne(
        { _id: req.userid },
        { $max: { lastActivity: new Date() } }
    );

    return res.status(201).json({
        message: "Expense Added"
    })
})

const delmany = asyncHandler(async (req, res, next) => {
    const id = req.body.ExpIds;
    const userId = req.userid;

    if (!Array.isArray(id) || id.length === 0) {
        throw new ApiError(422, "Valid ID array required");
    }

    const result = await expense.deleteMany({
        _id: { $in: id },
        userid: userId
    });

    if (result.deletedCount === 0) {
        throw new ApiError(403, "No expenses deleted or unauthorized access");
    }

    await LedgerEntry.updateMany(
        { linkedExpenseId: { $in: id }, userid: userId },
        { $set: { linkedExpenseId: null } }
    );

    return res.status(200).json({
        message: "Deleted Successfully",
        data: result
    })
})

const Admindelmany = asyncHandler(async (req, res, next) => {
    const id = req.body.id;
    // console.log(id);
    if (!Array.isArray(id) || id.length === 0) {
        throw new ApiError(422, "Valid ID array required");
    }

    const result = await expense.deleteMany({
        _id: { $in: id },
    });

    if (result.deletedCount === 0) {
        throw new ApiError(403, "No expenses deleted or unauthorized access");
    }

    return res.status(200).json({
        message: "Deleted Successfully",
        data: result
    })
})

const updateexp = asyncHandler(async (req, res, next) => {
    const { _id, ledger, date, amount, narration } = req.body;
    const userId = req.userid;

    if (!_id) throw new ApiError(400, 'Expense ID is required');

    // findOneAndUpdate enforces BOTH _id AND userid ownership
    const result = await expense.findOneAndUpdate(
        { _id, userid: userId },
        { ledger, date, amount, narration }
    );

    if (!result) {
        throw new ApiError(
            403,
            "You are not allowed to update this expense"
        );
    }

    return res.status(200).json({
        message: "Updated Successfully"
    });
})

const Asminupdateexp = asyncHandler(async (req, res, next) => {
    const { _id, ledger, date, amount, narration } = req.body;

    const result = await expense.findByIdAndUpdate({ _id }, {
        ledger,
        date,
        amount, narration
    });

    if (!result) {
        throw new ApiError(
            403,
            "You are not allowed to update this expense"
        );
    }

    return res.status(200).json({
        message: "Updated Successfully"
    });
})

// Real server-side pagination + search, done inside Mongo instead of
// pulling the whole collection into node and slicing it in JS.
// Uses $facet so the paginated page, the total matching-row count, and the
// sum of the *filtered* amount are all computed in a single round trip.
const explist = asyncHandler(async (req, res, next) => {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 100);
    const search = (req.query.search || '').trim();
    const skip = (page - 1) * limit;

const pipeline = [
        { $match: { userid: toObjId(req.userid) } },
    ];

    if (search) {
        const safe = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(safe, 'i');
        // Pre-match ledger IDs on the small user ledger list so $match filters before any $lookup
        const matchedLedgers = await ledger.find({ userid: req.userid, ledger: regex }).select('_id').lean();
        const orConditions = [
            { narration: regex },
            // amount is numeric; match it as a string for free-text search
            { $expr: { $regexMatch: { input: { $toString: '$amount' }, regex: safe, options: 'i' } } },
        ];
        if (matchedLedgers.length > 0) {
            orConditions.push({ ledger: { $in: matchedLedgers.map((l) => l._id) } });
        }
        pipeline.push({ $match: { $or: orConditions } });
    }

    // Both search and non-search paths sort and paginate first, then $lookup only the current page rows.
    pipeline.push(
        { $sort: { date: -1, _id: -1 } },
        {
            $facet: {
                items: [
                    { $skip: skip },
                    { $limit: limit },
                    {
                        $lookup: {
                            from: 'ledgers',
                            localField: 'ledger',
                            foreignField: '_id',
                            as: 'ledger',
                        },
                    },
                    { $unwind: { path: '$ledger', preserveNullAndEmptyArrays: true } },
                    {
                        $project: {
                            _id: 1,
                            date: 1,
                            amount: 1,
                            narration: 1,
                            'ledger._id': 1,
                            'ledger.ledger': 1,
                        },
                    },
                ],
                meta: [
                    {
                        $group: {
                            _id: null,
                            total: { $sum: 1 },
                            sumAmount: { $sum: '$amount' },
                        },
                    },
                ],
            },
        }
    );

    const [result] = await expense.aggregate(pipeline);
    const meta = result?.meta?.[0] || { total: 0, sumAmount: 0 };

    res.json({
        message: 'ok',
        total: meta.total,
        sumAmount: meta.sumAmount,
        page,
        limit,
        items: result?.items || [],
    });
})

// Dashboard aggregation: totals per ledger for a given month/year, computed
// in Mongo instead of shipping every expense row to the client and summing
// there. Ledgers with zero expenses in the period are still included (so the
// dashboard cards match the previous client-side behaviour).
const ledgerSummary = asyncHandler(async (req, res, next) => {
    const month = parseInt(req.query.month); // 0-indexed, matches frontend
    const year = parseInt(req.query.year);

    if (Number.isNaN(month) || Number.isNaN(year)) {
        throw new ApiError(400, 'month and year are required');
    }

    const startDate = dayjs(`${year}-${String(month + 1).padStart(2, '0')}-01`).startOf('month').toDate();
    const endDate = dayjs(startDate).endOf('month').toDate();

    const [ledgers, sums] = await Promise.all([
        ledger.find({ userid: req.userid }).select({ ledger: 1, budget: 1 }).sort({ createdAt: -1 }).lean(),
        expense.aggregate([
            {
                $match: {
                    userid:     toObjId(req.userid),
                    date: { $gte: startDate, $lte: endDate },
                },
            },
            { $group: { _id: '$ledger', totalSum: { $sum: '$amount' } } },
        ]),
    ]);

    const sumByLedger = new Map(sums.map((s) => [String(s._id), s.totalSum]));

    let allLedgerSum = 0;
    let allLedgerBudgetSum = 0;

    const items = ledgers.map((l) => {
        const totalSum = sumByLedger.get(String(l._id)) || 0;
        const budget = Number(l.budget || 0);
        allLedgerSum += totalSum;
        allLedgerBudgetSum += budget;
        return { _id: l._id, ledger: l.ledger, budget, totalSum };
    });

    items.push({
        _id: 'Total',
        ledger: 'Total',
        budget: allLedgerBudgetSum,
        totalSum: allLedgerSum,
    });

    res.json({ message: 'ok', items });
})

// Home dashboard: today/yesterday/week/month/year totals, a trailing
// monthly chart, and the 5 most recent transactions - all computed by Mongo
// in one pass instead of scanning the user's entire expense history in the
// browser on every page load.
const homeSummary = asyncHandler(async (req, res, next) => {
    const uid = toObjId(req.userid);

    const today = dayjs();
    const yesterday = today.subtract(1, 'day');
    const ranges = {
        todaysum: [today.startOf('day').toDate(), today.endOf('day').toDate()],
        weeksum: [yesterday.subtract(6, 'day').startOf('day').toDate(), yesterday.endOf('day').toDate()],
        monthsum: [yesterday.subtract(1, 'month').startOf('day').toDate(), yesterday.endOf('day').toDate()],
        yearsum: [yesterday.subtract(1, 'year').startOf('day').toDate(), yesterday.endOf('day').toDate()],
    };

    const facet = {};
    for (const key of Object.keys(ranges)) {
        const [gte, lte] = ranges[key];
        facet[key] = [
            { $match: { date: { $gte: gte, $lte: lte } } },
            { $group: { _id: null, sum: { $sum: '$amount' } } },
        ];
    }

    // Bound outer $match to the widest bucket (~1 year) so MongoDB uses { userid, date }
    const outerStart = ranges.yearsum[0];
    const outerEnd = today.endOf('day').toDate();
    const chartStart12 = today.subtract(11, 'month').startOf('month').toDate();

    const [minDateResult, sumFacets, monthlyRows, recent] = await Promise.all([
        expense.aggregate([
            { $match: { userid: uid, date: { $type: 'date' } } },
            { $sort: { date: 1 } },
            { $limit: 1 },
            { $project: { _id: 0, minDate: '$date' } },
        ]),
        expense.aggregate([
            { $match: { userid: uid, date: { $gte: outerStart, $lte: outerEnd } } },
            { $facet: facet },
        ]),
        expense.aggregate([
            { $match: { userid: uid, date: { $gte: chartStart12 } } },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
                    total: { $sum: '$amount' },
                },
            },
        ]),
        expense
            .find({ userid: req.userid })
            .populate({ path: 'ledger', select: 'ledger' })
            .sort({ date: -1, _id: -1 })
            .limit(5)
            .lean(),
    ]);

    const minDate = minDateResult?.[0]?.minDate ? dayjs(minDateResult[0].minDate) : null;
    const currentMonth = today.startOf('month');
    const startMonth = minDate ? minDate.startOf('month') : currentMonth;
    const monthsToGenerate = minDate
        ? Math.min(currentMonth.diff(startMonth, 'month') + 1, 12)
        : 1;

    const sums = {};
    for (const key of Object.keys(ranges)) {
        sums[key] = sumFacets?.[0]?.[key]?.[0]?.sum || 0;
    }
    sums.dailyAvg = Math.floor(sums.monthsum / Math.min(dayjs().diff(dayjs().subtract(1, 'month'), 'day'), 30));
    sums.monthlyAvg = Math.floor(sums.yearsum / Math.min(monthsToGenerate, 12));

    const monthlyMap = new Map(monthlyRows.map((r) => [r._id, r.total]));
    const monthlyData = [];
    for (let i = 0; i < monthsToGenerate; i++) {
        const m = today.subtract(i, 'month');
        const key = m.format('YYYY-MM');
        monthlyData.unshift({ month: m.format('MMM YY'), total: monthlyMap.get(key) || 0 });
    }

    res.json({ message: 'ok', sums, monthlyData, recent });
})

// Report page: expenses within an explicit date range (+ optional ledger
// name), computed server-side instead of filtering the user's whole
// expense history in the browser on every keystroke/date change.
const explistRange = asyncHandler(async (req, res, next) => {
    const { from, to, ledger: ledgerName } = req.query;
    if (!from || !to) {
        throw new ApiError(400, 'from and to are required');
    }

    const startDate = dayjs(from).startOf('day').toDate();
    const endDate = dayjs(to).endOf('day').toDate();

    const matchStage = { userid: toObjId(req.userid), date: { $gte: startDate, $lte: endDate } };
    if (ledgerName && ledgerName !== 'all') {
        const targetLedger = await ledger.findOne({ userid: req.userid, ledger: ledgerName }).select('_id').lean();
        if (!targetLedger) {
            return res.json({ message: 'ok', items: [], sumAmount: 0 });
        }
        // Uses compound index { userid: 1, ledger: 1, date: -1 } with no pre-filter $lookup
        matchStage.ledger = targetLedger._id;
    }

    const pipeline = [
        { $match: matchStage },
        { $sort: { date: -1, _id: -1 } },
        {
            $facet: {
                items: [
                    { $lookup: { from: 'ledgers', localField: 'ledger', foreignField: '_id', as: 'ledger' } },
                    { $unwind: { path: '$ledger', preserveNullAndEmptyArrays: true } },
                    {
                        $project: {
                            _id: 1,
                            date: 1,
                            amount: 1,
                            narration: 1,
                            'ledger._id': 1,
                            'ledger.ledger': 1,
                        },
                    },
                ],
                meta: [{ $group: { _id: null, sumAmount: { $sum: '$amount' } } }]
            }
        }
    ];

    const [result] = await expense.aggregate(pipeline);
    const items = result?.items || [];
    const sumAmount = result?.meta?.[0]?.sumAmount || 0;

    res.json({ message: 'ok', items, sumAmount });
})

// Ledger detail drill-down: expenses for one ledger (or all) within a given
// month/year, computed server-side instead of filtering the whole expense
// history whenever the user changes the month.
const ledgerDetailList = asyncHandler(async (req, res, next) => {
    const { ledgerId, month, year } = req.query;
    const monthNum = parseInt(month);
    const yearNum = parseInt(year);

    if (Number.isNaN(monthNum) || Number.isNaN(yearNum)) {
        throw new ApiError(400, 'month and year are required');
    }

    const startDate = dayjs(`${yearNum}-${String(monthNum + 1).padStart(2, '0')}-01`).startOf('month').toDate();
    const endDate = dayjs(startDate).endOf('month').toDate();

    const match = { userid: toObjId(req.userid), date: { $gte: startDate, $lte: endDate } };
    if (ledgerId && ledgerId !== 'all') {
        match.ledger = toObjId(ledgerId);
    }

    const items = await expense
        .find(match)
        .populate({ path: 'ledger', select: 'ledger' })
        .sort({ date: -1, _id: -1 })
        .lean();

    const sumAmount = items.reduce((acc, val) => acc + Number(val.amount || 0), 0);

    res.json({ message: 'ok', items, sumAmount });
})

const expdetail = asyncHandler(async (req, res, next) => {
    const { expId } = req.body;
    if (!expId) {
        throw new ApiError(400, "Expense Id is Required");
    }

    const filter = req.user?.isAdmin
        ? { _id: expId }
        : { _id: expId, userid: req.userid };

    const result = await expense.findOne(filter).populate({ path: 'ledger', select: 'ledger' }).lean();
    if (!result) {
        throw new ApiError(404, "Expense not found");
    }

    return res.json({
        data: result
    });
});

const userledger = asyncHandler(async (req, res, next) => {
    const { userledger } = req.body;
    if (!userledger || userledger.length < 1) {
        throw new ApiError(422, "Ledger Can't be Blank");
    }

    const result = await user.findByIdAndUpdate({ _id: req.userid }, { ledger: userledger });
    if (result) {
        return res.json({
            message: "ledger sync",
            data: result
        });
    }
});

const userdata = asyncHandler(async (req, res, next) => {
    const [profile, ledgere] = await Promise.all([
        user.findById(req.user._id).select('-password -refreshTokens').lean(),
        ledger.find({ userid: req.user._id }).select('ledger budget').sort({ createdAt: -1 }).lean()
    ]);

    if (!profile) {
        throw new ApiError(404, "User profile not found");
    }

    return res.status(200).json({
        user: profile,
        ledger: ledgere || []
    });
});

module.exports = { 
    userdata, 
    userledger, 
    addexpense, 
    expdetail, 
    Admindelmany, 
    Asminupdateexp, 
    explist, 
    ledgerSummary, 
    homeSummary, 
    explistRange, 
    ledgerDetailList, 
    allexpe, 
    delmany, 
    updateexp 
};
