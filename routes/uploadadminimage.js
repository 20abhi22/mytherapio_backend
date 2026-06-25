const express = require("express");
const router = express.Router();
const db = require("../database/mysqldatabase");
const authMiddleware = require("../middleware/auth");
const multer = require("multer");
const path = require("path");
const fs = require("fs-extra");

const dbQuery = (query, params = []) => {
  return new Promise((resolve, reject) => {
    db.query(query, params, (error, results) => {
      if (error) reject(error);
      else resolve(results);
    });
  });
};

const storageEngine = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = "uploads/admin_docs";
    fs.ensureDirSync(uploadPath);
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    cb(null, `${file.fieldname}_${Date.now()}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage: storageEngine,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|pdf/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) return cb(null, true);
    cb(new Error("Only JPEG, PNG, and PDF files are allowed"));
  },
});



function formatFileSize(bytes) {
  if (!bytes) return "0 KB";

  const size = Number(bytes);

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(2)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

// router.post(
//   "/upload-documents",
//   authMiddleware,
//   upload.fields([
//     { name: "profile_photo", maxCount: 1 },
//     { name: "aadhar_card",   maxCount: 1 },
//     { name: "certificate",   maxCount: 1 },
//   ]),
//   async (req, res) => {
//     try {
//       const admin_id = req.user.id;
//       const files = req.files;

//       if (!files.profile_photo || !files.aadhar_card || !files.certificate) {
//         return res.status(400).json({
//           status: "error",
//           message: "All three files are required: profile_photo, aadhar_card, certificate",
//         });
//       }

//       const profile_photo = files.profile_photo[0].filename;
//       const aadhar_card   = files.aadhar_card[0].filename;
//       const certificate   = files.certificate[0].filename;

//       const result = await dbQuery(
//         `UPDATE subledgers 
//          SET profile_photo = ?, aadhar_card = ?, certificate = ?
//          WHERE id = ?`,
//         [profile_photo, aadhar_card, certificate, admin_id]
//       );

//       if (result.affectedRows === 0) {
//         return res.status(404).json({ status: "error", message: "User not found" });
//       }

//       return res.status(200).json({
//         status: "success",
//         message: "Documents uploaded successfully",
//         data: { profile_photo, aadhar_card, certificate },
//       });

//     } catch (error) {
//       return res.status(500).json({ status: "error", message: error.message });
//     }
//   }
// );
router.post(
  "/upload-documents",
  authMiddleware,
  upload.fields([
    { name: "profile_photo", maxCount: 1 },
    { name: "aadhar_card", maxCount: 1 },
    { name: "certificate", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const admin_id = req.user.id;
      const files = req.files || {};

      if (!files.profile_photo || !files.aadhar_card || !files.certificate) {
        return res.status(400).json({
          status: "error",
          message:
            "All three files are required: profile_photo, aadhar_card, certificate",
        });
      }

      const userRows = await dbQuery(
        `
        SELECT id 
        FROM subledgers 
        WHERE id = ? AND is_active = 'Y'
        `,
        [admin_id]
      );

      if (userRows.length === 0) {
        return res.status(404).json({
          status: "error",
          message: "User not found",
        });
      }

      const documents = [
        {
          doc_type: "profile_photo",
          file: files.profile_photo[0],
        },
        {
          doc_type: "aadhar_card",
          file: files.aadhar_card[0],
        },
        {
          doc_type: "certificate",
          file: files.certificate[0],
        },
      ];

      // Insert uploaded documents
      for (const doc of documents) {
        await dbQuery(
  `
  INSERT INTO subledger_documents
  (subledger_id, doc_type, doc_file, doc_size)
  VALUES (?, ?, ?, ?)
  ON DUPLICATE KEY UPDATE
    doc_file = VALUES(doc_file),
    doc_size = VALUES(doc_size),
    created_at = NOW()
  `,
  [
    admin_id,
    doc.doc_type,
    doc.file.filename,
    doc.file.size,
  ]
);
      }

      // Insert profile document as NULL initially
      await dbQuery(
  `
  INSERT INTO subledger_documents
  (subledger_id, doc_type, doc_file, doc_size)
  VALUES (?, ?, ?, ?)
  ON DUPLICATE KEY UPDATE
    doc_type = doc_type
  `,
  [
    admin_id,
    "profile",
    null,
    null,
  ]
);

      return res.status(200).json({
        status: "success",
        message: "Documents uploaded successfully",
        data: [
          ...documents.map((doc) => ({
            doc_type: doc.doc_type,
            doc_file: doc.file.filename,
            doc_size: doc.file.size,
            doc_size_text: formatFileSize(doc.file.size),
          })),
          {
            doc_type: "profile",
            doc_file: null,
            doc_size: null,
            doc_size_text: null,
          },
        ],
      });
    } catch (error) {
      console.log("Upload documents error:", error);

      return res.status(500).json({
        status: "error",
        message: error.message,
      });
    }
  }
);

// router.get("/documents", authMiddleware, async (req, res) => {
//   try {
//     const admin_id = req.user.id;

//     const rows = await dbQuery(
//       "SELECT profile_photo, aadhar_card, certificate FROM subledgers WHERE id = ?",
//       [admin_id]
//     );

//     if (rows.length === 0) {
//       return res.status(404).json({ status: "error", message: "User not found" });
//     }

//     const baseUrl = `${req.protocol}://${req.get("host")}/uploads/admin_docs/`;

//     return res.status(200).json({
//       status: "success",
//       data: {
//         profile_photo: rows[0].profile_photo ? baseUrl + rows[0].profile_photo : null,
//         aadhar_card:   rows[0].aadhar_card   ? baseUrl + rows[0].aadhar_card   : null,
//         certificate:   rows[0].certificate   ? baseUrl + rows[0].certificate   : null,
//       },
//     });

//   } catch (error) {
//     return res.status(500).json({ status: "error", message: error.message });
//   }
// });

router.get("/documents", authMiddleware, async (req, res) => {
  try {
    const admin_id = req.user.id;

    const rows = await dbQuery(
      `
      SELECT 
        id,
        doc_type,
        doc_file,
        doc_size,
        created_at
      FROM subledger_documents
      WHERE subledger_id = ?
      ORDER BY 
        FIELD(doc_type, 'profile_photo', 'aadhar_card', 'certificate', 'profile'),
        created_at DESC
      `,
      [admin_id]
    );

    const baseUrl = `${req.protocol}://${req.get("host")}/mytherapyio/uploads/admin_docs/`;

    const documents = rows.map((doc) => ({
      id: doc.id,
      doc_type: doc.doc_type,
      doc_file: doc.doc_file,
      doc_url: doc.doc_file ? baseUrl + doc.doc_file : null,
      doc_size: doc.doc_size,
      doc_size_text: doc.doc_size ? formatFileSize(doc.doc_size) : null,
      created_at: doc.created_at,
    }));

    return res.status(200).json({
      status: "success",
      message: "Documents fetched successfully",
      data: documents,
    });

  } catch (error) {
    console.log("Get documents error:", error);

    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
});

// router.put(
//   "/update-document",
//   authMiddleware,
//   upload.fields([
//     { name: "profile_photo", maxCount: 1 },
//     { name: "aadhar_card",   maxCount: 1 },
//     { name: "certificate",   maxCount: 1 },
//   ]),
//   async (req, res) => {
//     try {
//       const admin_id = req.user.id;
//       const files = req.files;

//       // Check which file was sent
//       const fileKey = files.profile_photo
//         ? "profile_photo"
//         : files.aadhar_card
//         ? "aadhar_card"
//         : files.certificate
//         ? "certificate"
//         : null;

//       if (!fileKey) {
//         return res.status(400).json({
//           status: "error",
//           message: "Send one file: profile_photo, aadhar_card, or certificate",
//         });
//       }

//       // Get current filename from db
//       const rows = await dbQuery(
//         `SELECT ${fileKey} FROM subledgers WHERE id = ?`,
//         [admin_id]
//       );

//       if (rows.length === 0) {
//         return res.status(404).json({ status: "error", message: "User not found" });
//       }

//       // Delete old file from uploads folder
//       const oldFilename = rows[0][fileKey];
//       if (oldFilename) {
//         const oldPath = path.join("uploads/admin_docs", oldFilename);
//         if (fs.existsSync(oldPath)) {
//           fs.removeSync(oldPath);
//         }
//       }

//       // Save new filename
//       const newFilename = files[fileKey][0].filename;

//       await dbQuery(
//         `UPDATE subledgers SET ${fileKey} = ? WHERE id = ?`,
//         [newFilename, admin_id]
//       );

//       return res.status(200).json({
//         status: "success",
//         message: `${fileKey} updated successfully`,
//         data: {
//           [fileKey]: newFilename,
//         },
//       });

//     } catch (error) {
//       return res.status(500).json({ status: "error", message: error.message });
//     }
//   }
// );

router.put(
  "/update-document",
  authMiddleware,
  upload.fields([
    { name: "profile_photo", maxCount: 1 },
    { name: "aadhar_card", maxCount: 1 },
    { name: "certificate", maxCount: 1 },
    { name: "profile", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const admin_id = req.user.id;
      const files = req.files || {};

      const fileKey = files.profile_photo
        ? "profile_photo"
        : files.aadhar_card
        ? "aadhar_card"
        : files.certificate
        ? "certificate"
        : files.profile
        ? "profile"
        : null;

      if (!fileKey) {
        return res.status(400).json({
          status: "error",
          message:
            "Send one file: profile_photo, aadhar_card, certificate, or profile",
        });
      }

      const newFile = files[fileKey][0];

      const userRows = await dbQuery(
        `
        SELECT id 
        FROM subledgers 
        WHERE id = ? AND is_active = 'Y'
        `,
        [admin_id]
      );

      if (userRows.length === 0) {
        return res.status(404).json({
          status: "error",
          message: "User not found",
        });
      }

      const docRows = await dbQuery(
        `
        SELECT id, doc_file
        FROM subledger_documents
        WHERE subledger_id = ? AND doc_type = ?
        `,
        [admin_id, fileKey]
      );

      if (docRows.length === 0) {
        return res.status(404).json({
          status: "error",
          message: `${fileKey} not found. Please upload documents first.`,
        });
      }

      const oldFilename = docRows[0].doc_file;

      if (oldFilename) {
        const oldPath = path.join("uploads/admin_docs", oldFilename);

        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }

      await dbQuery(
        `
        UPDATE subledger_documents
        SET doc_file = ?, doc_size = ?, created_at = NOW()
        WHERE subledger_id = ? AND doc_type = ?
        `,
        [
          newFile.filename,
          newFile.size,
          admin_id,
          fileKey,
        ]
      );

      const baseUrl = `${req.protocol}://${req.get("host")}/mytherapyio/uploads/admin_docs/`;

      return res.status(200).json({
        status: "success",
        message: `${fileKey} updated successfully`,
        data: {
          doc_type: fileKey,
          doc_file: newFile.filename,
          doc_url: baseUrl + newFile.filename,
          doc_size: newFile.size,
          doc_size_text: formatFileSize(newFile.size),
        },
      });

    } catch (error) {
      console.log("Update document error:", error);

      return res.status(500).json({
        status: "error",
        message: error.message,
      });
    }
  }
);

module.exports = router;