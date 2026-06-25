const express = require("express");
const router = express.Router();
const db = require("../database/mysqldatabase");
const { DateTime } = require('luxon');
const authMiddleware = require("../middleware/auth");

function getIndianTime() {
    return DateTime.now().setZone('Asia/Kolkata').toFormat('yyyy-MM-dd HH:mm:ss');
}

function getInitials(firstName, lastName) {
  const first = firstName ? firstName[0] : "";
  const last = lastName ? lastName[0] : "";
  return `${first}${last}`.toUpperCase() || "U";
}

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

function getDocumentName(docType) {
  switch (docType) {
    case "profile_photo":
      return "Profile Photo";
    case "aadhar_card":
      return "Aadhaar Card";
    case "certificate":
      return "Certificate";
    case "profile":
      return "Profile";
    default:
      return docType;
  }
}

const dbQuery = (query, params = []) => {
    return new Promise((resolve, reject) => {
        db.query(query, params, (error, results) => {
            if (error) {
                reject(error);
            } else {
                resolve(results);
            }
        });
    });
};

// router.get("/admin/profile", authMiddleware, async (req, res) => {
//   try {
//     const admin_id = req.user.id;

//     const rows = await dbQuery(
//       `SELECT 
//         id,
//         first_name,
//         last_name,
//         country_code,
//         phone_code,
//         phone,
//         gmail,
//         latitude,
//         longitude,
//         location_name,
//         bio,
//         role_title,
//         specialization,
//         profile_photo,
//         aadhar_card,
//         certificate,
//         profile_verification,
//         subscription_plan,
//         subscription_status,
//         wallet_balance,
//         withdrawable_amount,
//         minimum_hold,
//         is_active,
//         user_group_id
//        FROM subledgers WHERE id = ?`,
//       [admin_id]
//     );

//     if (rows.length === 0) {
//       return res.status(404).json({ status: "error", message: "User not found" });
//     }

//     const user = rows[0];
//     const baseUrl = `${req.protocol}://${req.get("host")}/mytherapyio/uploads/admin_docs/`;

//     return res.status(200).json({
//       status: "success",
//       data: {
//         id: user.id,
//         first_name: user.first_name,
//         last_name: user.last_name,
//         full_name: `${user.first_name} ${user.last_name}`.trim(),
//         initials: `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase(),
//         phone_code: user.phone_code,
//         phone: user.phone,
//         gmail: user.gmail,
//         country_code: user.country_code,
//         latitude: user.latitude,
//         longitude: user.longitude,
//         location_name: user.location_name,
//         bio: user.bio,
//         role_title: user.role_title,
//         specialization: user.specialization,
//         profile_photo: user.profile_photo ? baseUrl + user.profile_photo : null,
//         documents: {
//           aadhar_card: user.aadhar_card
//             ? {
//                 filename: user.aadhar_card,
//                 url: baseUrl + user.aadhar_card,
//               }
//             : null,
//           certificate: user.certificate
//             ? {
//                 filename: user.certificate,
//                 url: baseUrl + user.certificate,
//               }
//             : null,
//         },
//         profile_verification: user.profile_verification,
//         subscription: {
//           plan: user.subscription_plan,
//           status: user.subscription_status,
//         },
//         wallet: {
//           balance: user.wallet_balance,
//           withdrawable: user.withdrawable_amount,
//           minimum_hold: user.minimum_hold,
//         },
//         is_active: user.is_active,
//         user_group_id: user.user_group_id,
//       },
//     });

//   } catch (error) {
//     return res.status(500).json({ status: "error", message: error.message });
//   }
// });


router.put("/admin/profile/update", authMiddleware, async (req, res) => {
  try {
    const admin_id = req.user.id;

    const allowedFields = [
      "first_name",
      "last_name",
      "country_code",
      "phone_code",
      "phone",
      "gmail",
      "latitude",
      "longitude",
      "bio",
      "role_title",
      "specialization",
      "location_name",
    ];

    const updates = {};
    const body = req.body;

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updates[field] = body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        status: "error",
        message: "No valid fields provided for update",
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
        message: "Admin not found",
      });
    }

    if (updates.phone) {
      const existingPhone = await dbQuery(
        `
        SELECT id 
        FROM subledgers 
        WHERE phone = ? AND id != ?
        `,
        [updates.phone, admin_id]
      );

      if (existingPhone.length > 0) {
        return res.status(409).json({
          status: "error",
          message: "Phone number already used by another account",
        });
      }
    }

    const setClause = Object.keys(updates)
      .map((field) => `${field} = ?`)
      .join(", ");

    const values = Object.values(updates);

    await dbQuery(
      `
      UPDATE subledgers
      SET ${setClause}
      WHERE id = ?
      `,
      [...values, admin_id]
    );

    const updatedRows = await dbQuery(
      `
      SELECT 
        id,
        first_name,
        last_name,
        country_code,
        phone_code,
        phone,
        gmail,
        latitude,
        longitude,
        bio,
        role_title,
        specialization,
        location_name,
        wallet_balance,
        withdrawable_amount,
        minimum_hold,
        subscription_plan,
        subscription_status,
        profile_verification,
        is_active
      FROM subledgers
      WHERE id = ?
      `,
      [admin_id]
    );

    return res.status(200).json({
      status: "success",
      message: "Profile updated successfully",
      data: updatedRows[0],
    });
  } catch (error) {
    console.log("Dynamic profile update error:", error);

    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
});


router.get("/admin/profile", authMiddleware, async (req, res) => {
  try {
    const admin_id = req.user.id;

    const profileRows = await dbQuery(
      `
      SELECT 
        id,
        first_name,
        last_name,
        country_code,
        phone_code,
        phone,
        gmail,
        bio,
        role_title,
        specialization,
        location_name,
        wallet_balance,
        minimum_hold,
        subscription_plan,
        subscription_status,
        profile_verification,
        is_active
      FROM subledgers
      WHERE id = ? AND user_group_id = 1 AND is_active = 'Y'
      
      `,
      [admin_id]
    );

if (profileRows.length === 0) {
  return res.status(404).json({
    status: "error",
    message: "Admin profile not found",
  });
}

    const documentRows = await dbQuery(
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

    const user = profileRows[0];

    const baseUrl = `${req.protocol}://${req.get("host")}/mytherapyio/uploads/admin_docs/`;

    const documents = documentRows.map((doc) => ({
      id: doc.id,
      doc_type: doc.doc_type,
      doc_name: getDocumentName(doc.doc_type),
      doc_file: doc.doc_file,
      doc_url: doc.doc_file ? baseUrl + doc.doc_file : null,
      doc_size: doc.doc_size,
      doc_size_text: doc.doc_size ? formatFileSize(doc.doc_size) : null,
      created_at: doc.created_at,
    }));

    const profilePhotoDoc = documents.find(
      (doc) => doc.doc_type === "profile_photo"
    );

    return res.status(200).json({
      status: "success",
      message: "Profile fetched successfully",
      data: {
        id: user.id,

        name: `${user.first_name || ""} ${user.last_name || ""}`.trim(),
        first_name: user.first_name,
        last_name: user.last_name,

        email: user.gmail,
        phone: user.phone,
        country_code: user.country_code,
        phone_code: user.phone_code,

        role: user.role_title,
        specialization: user.specialization,
        location: user.location_name,
        bio: user.bio,

        wallet_balance: user.wallet_balance,
        minimum_hold: user.minimum_hold,

        subscription_plan: user.subscription_plan,
        subscription_status: user.subscription_status,

        profile_verification: user.profile_verification,
        is_active: user.is_active,

        profile_photo: profilePhotoDoc ? profilePhotoDoc.doc_url : null,

        documents: documents,
      },
    });
  } catch (error) {
    console.log("Get profile error:", error);

    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
});



router.get("/profile", authMiddleware, async (req, res) => {
  try {
    const user_id = req.user.id;

    const rows = await dbQuery(
      `
      SELECT 
        id,
        first_name,
        last_name,
        country_code,
        phone_code,
        phone,
        gmail,
        profile_verification,
        is_active
      FROM subledgers
      WHERE id = ? AND user_group_id = 2 AND is_active = 'Y'
      `,
      [user_id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "User profile not found",
      });
    }

    const user = rows[0];

    return res.status(200).json({
      status: "success",
      message: "User profile fetched successfully",
      data: {
        id: user.id,
        name: `${user.first_name || ""} ${user.last_name || ""}`.trim(),
        initials: getInitials(user.first_name, user.last_name),
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.gmail,
        phone: user.phone,
        country_code: user.country_code,
        phone_code: user.phone_code,
        full_phone: `${user.country_code || user.phone_code || ""} ${user.phone || ""}`.trim(),
        profile_verification: user.profile_verification,
        is_verified: user.profile_verification === "Y",
        is_active: user.is_active,
      },
    });
  } catch (error) {
    console.log("Get user profile error:", error);

    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
});




router.put("/profile/update", authMiddleware, async (req, res) => {
  try {
    const user_id = req.user.id;

    const allowedFields = [
      "first_name",
      "last_name",
      "gmail",
      "latitude",
      "longitude",
      "location_name",
      "bio",
    ];

    const updates = {};
    const body = req.body;

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updates[field] = body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        status: "error",
        message: "No valid fields provided for update",
      });
    }

    const userRows = await dbQuery(
      `
      SELECT id 
      FROM subledgers
      WHERE id = ? AND user_group_id = 2 AND is_active = 'Y'
      `,
      [user_id]
    );

    if (userRows.length === 0) {
      return res.status(404).json({
        status: "error",
        message: "User not found",
      });
    }

    const setClause = Object.keys(updates)
      .map((field) => `${field} = ?`)
      .join(", ");

    const values = Object.values(updates);

    await dbQuery(
      `
      UPDATE subledgers
      SET ${setClause}
      WHERE id = ? AND user_group_id = 2 AND is_active = 'Y'
      `,
      [...values, user_id]
    );

    const updatedRows = await dbQuery(
      `
      SELECT 
        id,
        first_name,
        last_name,
        country_code,
        phone_code,
        phone,
        gmail,
        latitude,
        longitude,
        location_name,
        bio,
        profile_verification,
        is_active
      FROM subledgers
      WHERE id = ? AND user_group_id = 2 AND is_active = 'Y'
      `,
      [user_id]
    );

    const user = updatedRows[0];

    return res.status(200).json({
      status: "success",
      message: "User profile updated successfully",
      data: {
        id: user.id,
        name: `${user.first_name || ""} ${user.last_name || ""}`.trim(),
        initials: getInitials(user.first_name, user.last_name),

        first_name: user.first_name,
        last_name: user.last_name,
        email: user.gmail,

        country_code: user.country_code,
        phone_code: user.phone_code,
        phone: user.phone,
        full_phone: `${user.country_code || user.phone_code || ""} ${user.phone || ""}`.trim(),

        latitude: user.latitude,
        longitude: user.longitude,
        location: user.location_name,
        bio: user.bio,

        profile_verification: user.profile_verification,
        is_verified: user.profile_verification === "Y",
        is_active: user.is_active,
      },
    });
  } catch (error) {
    console.log("Update user profile error:", error);

    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
});









module.exports = router;
