const express = require("express");
const multer = require("multer");
const { google } = require("googleapis");
const fs = require("fs");
const path = require("path");
const mime = require("mime-types"); // install this: npm install mime-types

const router = express.Router();

// Multer config with file size limit (e.g., 20MB)
const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

const auth = new google.auth.GoogleAuth({
  keyFile: "kernalclientattachments-df2919fcdbbb.json",
  scopes: ["https://www.googleapis.com/auth/drive"],
});

const drive = google.drive({ version: "v3", auth });
const SHARED_PARENT_FOLDER_ID = "1A8aUhxp7is7Sf_OD3I6SzUVOmSjd5mbP";

// 📁 Get or create folder
async function getOrCreateFolder(companyName, parentFolderId) {
  const res = await drive.files.list({
    q: `mimeType='application/vnd.google-apps.folder' and name='${companyName}' and '${parentFolderId}' in parents and trashed=false`,
    fields: "files(id, name)",
  });

  if (res.data.files.length > 0) {
    return res.data.files[0].id;
  }

  const folderMetadata = {
    name: companyName,
    mimeType: "application/vnd.google-apps.folder",
    parents: [parentFolderId],
  };

  const folder = await drive.files.create({
    resource: folderMetadata,
    fields: "id",
  });

  return folder.data.id;
}

// 📤 Upload file to Drive
async function uploadFileToDrive(filePath, filename, folderId) {
  const fileMimeType = mime.lookup(filename) || "application/octet-stream";

  const fileMetadata = {
    name: filename,
    parents: [folderId],
  };

  const media = {
    mimeType: fileMimeType,
    body: fs.createReadStream(filePath),
  };

  const file = await drive.files.create({
    resource: fileMetadata,
    media,
    fields: "id, name",
  });

  await drive.permissions.create({
    fileId: file.data.id,
    requestBody: {
      role: "reader",
      type: "anyone",
    },
  });

  const result = await drive.files.get({
    fileId: file.data.id,
    fields: "webContentLink, name",
  });

  return result.data.webContentLink;
}

// 📥 API endpoint
router.post("/upload", upload.single("document"), async (req, res) => {
  try {
    const companyName = req.body.companyname;
    const file = req.file;

    if (!companyName || !file) {
      return res.status(400).json({
        success: 0,
        message: "companyname and file are required",
      });
    }

    const folderId = await getOrCreateFolder(companyName, SHARED_PARENT_FOLDER_ID);
    const driveUrl = await uploadFileToDrive(file.path, file.originalname, folderId);

    fs.unlinkSync(file.path); // cleanup temp file

    return res.json({
      success: 1,
      documentpath: driveUrl,
    });
  } catch (err) {
    console.error(err);
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: 0,
        message: "File size exceeds limit",
      });
    }
    return res.status(500).json({
      success: 0,
      message: "Error uploading file",
      error: err.message,
    });
  }
});

module.exports = router;
