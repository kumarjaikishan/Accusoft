const mongoose = require('mongoose');

const ledgerItemSchema = new mongoose.Schema({
    userid: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'user',
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    linkedExpenseLedger: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ledger',
        default: null
    }
}, { timestamps: true });

// Compound index covers userid filter, duplicate check, and sort({ name: 1 })
ledgerItemSchema.index({ userid: 1, name: 1 });

const AccountLedger = mongoose.model('account_ledger', ledgerItemSchema);
module.exports = AccountLedger;
