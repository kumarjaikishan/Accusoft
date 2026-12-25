const File = require('../modals/file_schema');
const { ApiError } = require('../utils/apierror');
// const sendEmail = require('../utils/email');
// const { putObjectUrls, deleteObjectUrl } = require('../utils/s3');
const asyncHandler = require('../utils/asyncHandler')
const sendemail = require('../utils/sendemail')

// Create a new file entry
const createFileJob = asyncHandler(async (req, res) => {
    const { files: fileUrls, emailRecipients, days, messagee: message } = req.body;

    if (!Array.isArray(fileUrls) || fileUrls.length === 0) {
        return next({ status: 400, message: 'fileUrls must be a non-empty array' });
    }

    const currentDate = new Date();
    const expiryDate = new Date(currentDate.setDate(currentDate.getDate() + parseInt(days)));

    const file = new File({
        userid: req.userid,
        fileUrls,
        message,
        emailRecipients,
        expiryDate,
        days
    });

    await file.save();
    return res.status(201).json({ message: 'Files Job created successfully' });
});

const createFileurl = asyncHandler(async (req, res) => {
    const { files } = req.body;

    if (!files || files.length === 0) {
         throw new ApiError(400, "No files provided");
    }

    const urls = await putObjectUrls(files);

    return res.status(201).json({ message: 'Files created successfully', urls });
});

const deleteFileJob = asyncHandler(async (req, res) => {
    const job = await File.findOneAndDelete({ _id: req.body.jobid, userid: req.userid });

    if (!job) {
        return res.status(404).json({ message: "Job not found" });
    }

    // Delete associated files from S3
    await Promise.all(
        (job.fileUrls || []).map((urls) =>
            deleteObjectUrl(urls.url.split('.com/')[1].split('%20').join(' '))
        )
    );

    return res.status(200).json({ message: 'Job deleted successfully' });
});
const deleteasset = asyncHandler(async (req, res) => {
    if (!req.body.url) {
        return res.status(404).json({ message: "url not found" });
    }
    const which = await File.findOne({ _id: req.body.jobid, userid: req.userid });
    if (!which) {
        return res.status(404).json({ message: "Job not found" });
    }
    await deleteObjectUrl(req.body.url.split('.com/')[1].split('%20').join(' '));
    const filteredurl = which.fileUrls.filter((url, ind) => req.body.index != ind);
    await File.findOneAndUpdate({ _id: req.body.jobid, userid: req.userid }, { fileUrls: filteredurl });

    return res.status(200).json({ message: 'File deleted successfully' });
});


const getFilejobs = asyncHandler(async (req, res) => {
    const filejobs = await File.find({ userid: req.userid }).lean();

    return res.status(201).json({ filejobs });
});

// update timer
const updateTimerall = asyncHandler(async (req, res, next) => {
    const currentDate = new Date();
    const result = await File.updateMany(
        { userid: req.userid },
        [
            {
                $set: {
                    expiryDate: {
                        $dateAdd: {
                            startDate: currentDate,
                            unit: 'day',
                            amount: '$days'
                        }
                    }
                }
            }
        ]
    );

    if (result.matchedCount === 0) {
        return next({ status: 400, message: 'No file jobs found for this user' });
    }

    return res.status(201).json({
        message: 'Timer Updated successfully'
    });
});
const updateoneTimer = asyncHandler(async (req, res) => {
    const currentDate = new Date();
    const newExpiryDate = new Date(currentDate);
    newExpiryDate.setDate(newExpiryDate.getDate() - 7);
    const updated = await File.findOneAndUpdate(
        { _id: req.body.jobid, userid: req.userid },
        { expiryDate: newExpiryDate }
    );

    if (!updated) {
        return res.status(404).json({ message: 'Job not found' });
    }

    return res.status(201).json({
        message: 'Timer Updated successfully',
    });
});

const updateJob = asyncHandler(async (req, res) => {
    const { emails, days, messagee } = req.body;

    const newExpiryDate = new Date();
    newExpiryDate.setDate(newExpiryDate.getDate() + parseInt(days));

    const updateOp = Array.isArray(req.body.files) && req.body.files.length > 0
        ? {
            $set: {
                emailRecipients: emails,
                days,
                message: messagee,
                expiryDate: newExpiryDate,
            },
            $push: { fileUrls: { $each: req.body.files } }
        }
        : {
            $set: {
                emailRecipients: emails,
                days,
                message: messagee,
                expiryDate: newExpiryDate,
            }
        };

    const fileJob = await File.findOneAndUpdate(
        { _id: req.body.jobid, userid: req.userid },
        updateOp
    );

    if (!fileJob) {
        return res.status(404).json({ message: 'Job not found' });
    }

    return res.status(201).json({
        message: 'Job Updated',
    });
});


// Cron job to send expired files when the expiry date has passed
const sendExpiredFiles = async () => {
    // console.log("entered into function")
    const now = new Date();

    const expiredFiles = await File.find({ expiryDate: { $lte: now }, sent: false })
        .populate({ path: 'userid', select: 'name' });
    // console.log("send task",expiredFiles)

    for (let file of expiredFiles) {
        for (let recipient of file.emailRecipients) {
            // console.log(file.fileUrls)

            let href = '';
            for (let url of file.fileUrls) {
                href += ` <a download href=${url.url}> Download ${url.filename.split('flname')[0]}.${url.filename.split('.')[1]}</a> <br/>`
            }
            const msg = `
            <!DOCTYPE HTML
                PUBLIC "-//W3C//DTD XHTML 1.0 Transitional //EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
            <html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml"
                xmlns:o="urn:schemas-microsoft-com:office:office">
                <head> </head>
                 <body>
                 <div>
                 ${file.message}
                 </div>
                   ${href}
                  </body>
            </html>
            `
            await sendemail(recipient, `Urgent Message from ${file.userid.name}`, msg);
        }

        file.sent = true;
        await file.save();
    }
};

module.exports = { createFileJob, updateJob, deleteasset, deleteFileJob, getFilejobs, sendExpiredFiles, updateTimerall, createFileurl, updateoneTimer };
