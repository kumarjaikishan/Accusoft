const ledmodel = require('../modals/ledger_schema')
const expense = require('../modals/exp_schema')
const asyncHandler = require('../utils/asyncHandler');
const { ApiError } = require('../utils/apierror');


const addledger = asyncHandler(async (req, res, next) => {
    // console.log(req.body);
    // console.log(req.userid);
    const { ledger, budget = 0 } = req.body;

    if (!req.userid || !ledger) {
        throw new ApiError(400, "All Fields are Required");
    }

    const isExists = await ledmodel.findOne({ userid: req.userid, ledger }).lean();
    if (isExists) {
        throw new ApiError(400, `${req.body.ledger} Already Exist`);
    }

    const query = new ledmodel({ userid: req.userid, ledger, budget });
    const result = await query.save();

    return res.status(200).json({
        message: "Ledger Added "
    });
});

const updateledger = asyncHandler(async (req, res, next) => {
    const { ledger_id, newledger, newbudget } = req.body;
    const userId = req.userid;

    if (!ledger_id || !newledger) {
        throw new ApiError(400, "All Fields are Required");
    }

    // Check if another ledger (different _id) already has the same name
    const isExists = await ledmodel.findOne({
        userid: req.userid,
        ledger: newledger,
        _id: { $ne: ledger_id }   // exclude the current ledger
    }).lean();

    if (isExists) {
        throw new ApiError(421, `${newledger} Already Exists`);
    }

    const query = await ledmodel.findOneAndUpdate(
        { _id: ledger_id, userid: userId },
        { ledger: newledger, budget: newbudget },
        { returnDocument: 'after' } // return updated doc if needed
    );

    if (!query) {
        throw new ApiError(422, "Ledger Id not Valid");
    }

    return res.status(200).json({
        message: "Ledger Updated"
    });
});

const mergeledger = asyncHandler(async (req, res, next) => {
    const { ledger_id, newledger } = req.body;
    const userId = req.userid;

    if (!ledger_id || !newledger) {
        throw new ApiError(400, "All Fields are Required");
    }

    const isExists = await ledmodel.findOne({ userid: userId, ledger: newledger }).lean();
    if (!isExists) {
        throw new ApiError(404, "Target ledger not found");
    }

    if (String(isExists._id) === String(ledger_id)) {
        throw new ApiError(400, "Cannot merge a ledger into itself");
    }

    const source = await ledmodel.findOneAndDelete({ _id: ledger_id, userid: userId });
    if (!source) {
        throw new ApiError(404, "Source ledger not found");
    }

    await expense.updateMany(
        { ledger: ledger_id, userid: userId },
        { ledger: isExists._id }
    );

    return res.status(200).json({
        message: "Ledger Merged"
    });
});

const deleteledger = asyncHandler(async (req, res, next) => {
    const { ledgerid } = req.body;
    const userId = req.userid;

    if (!ledgerid) {
        throw new ApiError(400, "Ledger Id Required");
    }
    const result = await ledmodel.findOneAndDelete({ _id: ledgerid, userid: userId });
    if (!result) {
        throw new ApiError(404, "Id not Valid");
    }
    await expense.deleteMany({ ledger: ledgerid, userid: userId });
    return res.status(200).json({
        message: "Ledger Deleted"
    });
});




module.exports = { addledger, deleteledger, updateledger, mergeledger };