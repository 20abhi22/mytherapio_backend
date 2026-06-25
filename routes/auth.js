const express = require("express");
const router = express.Router();
const db = require("../database/mysqldatabase");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const authMiddleware = require("../middleware/auth");
const JWT_SECRET = "MYTHERAPYIO_SECRET_KEY";
const SALT_ROUNDS = 10;

const dbQuery = (query, params = []) => {
    return new Promise((resolve, reject) => {
        db.query(query, params, (error, results) => {
            if (error) reject(error);
            else resolve(results);
        });
    });
};

router.post("/user/register", async (req, res) => {
    const { first_name, last_name, country_code, phone_code, phone, fcm_token, gmail, latitude, longitude } = req.body;

    if (!phone) {
        return res.status(400).json({
            status: "error",
            message: "Phone number is required"
        });
    }

    try {
        const existing = await dbQuery(
            "SELECT id FROM subledgers WHERE phone = ?",
            [phone]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                status: "error",
                message: "Phone number already registered"
            });
        }

        const result = await dbQuery(
            `INSERT INTO subledgers
                (first_name, last_name, country_code,phone_code, phone, fcm_token, gmail, latitude, longitude, user_group_id, is_active, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 2, 'Y', 0)`,
            [
                first_name || "",
                last_name || "",
                country_code || "",
                phone_code || "",
                phone,
                fcm_token || "",
                gmail || "",
                latitude || "",
                longitude || ""
            ]
        );

        const token = jwt.sign(
            { id: result.insertId, phone },
            JWT_SECRET,
            { expiresIn: "7d" }
        );

        return res.status(201).json({
            status: "success",
            message: "User registered successfully",
            token,
            user: {
                id: result.insertId,
                first_name,
                last_name,
                country_code,
                phone_code,
                phone,
                gmail,
                latitude,
                longitude,
                user_group_id: 2
            }
        });

    } catch (error) {
        return res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});


router.post("/admin/register", async (req, res) => {
    const { first_name, last_name, country_code, phone_code, phone, fcm_token, gmail, latitude, longitude } = req.body;

    if (!phone) {
        return res.status(400).json({
            status: "error",
            message: "Phone number is required"
        });
    }

    try {
        const existing = await dbQuery(
            "SELECT id FROM subledgers WHERE phone = ?",
            [phone]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                status: "error",
                message: "Phone number already registered"
            });
        }

        const result = await dbQuery(
            `INSERT INTO subledgers
                (first_name, last_name, country_code, phone_code, phone, fcm_token, gmail, latitude, longitude, user_group_id, is_active, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'Y', 0)`,
            [
                first_name || "",
                last_name || "",
                country_code || "",
                phone_code || "",
                phone,
                fcm_token || "",
                gmail || "",
                latitude || "",
                longitude || ""
            ]
        );

        const token = jwt.sign(
            { id: result.insertId, phone },
            JWT_SECRET,
            { expiresIn: "60d" }
        );

        return res.status(201).json({
            status: "success",
            message: "Admin registered successfully",
            token,
            user: {
                id: result.insertId,
                first_name,
                last_name,
                country_code,
                phone_code,
                phone,
                gmail,
                latitude,
                longitude,
                user_group_id: 1
            }
        });

    } catch (error) {
        return res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

router.post("/verify-otp", authMiddleware, async (req, res) => {
    const { otp } = req.body;

    if (!otp) {
        return res.status(400).json({
            status: "error",
            message: "OTP is required"
        });
    }

    try {
        const DEMO_OTP = "121212";
        const user_id = req.user.id;

        const rows = await dbQuery(
            `SELECT * FROM subledgers WHERE id = ? AND otp_verified = 'N'`,
            [user_id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "User not found or already verified"
            });
        }

        const user = rows[0];

        const isDemo = otp === DEMO_OTP;
        const isReal = user.otp === otp && new Date(user.otp_expires_at) > new Date();

        if (!isDemo && !isReal) {
            return res.status(400).json({
                status: "error",
                message: "Invalid or expired OTP"
            });
        }

        await dbQuery(
            `UPDATE subledgers
             SET is_active = 'Y', otp_verified = 'Y', otp = NULL, otp_expires_at = NULL
             WHERE id = ?`,
            [user_id]
        );

        return res.status(200).json({
            status: "success",
            message: "OTP verified successfully",
            user: {
                id: user.id,
                first_name: user.first_name,
                last_name: user.last_name,
                phone: user.phone,
                gmail: user.gmail,
                user_group_id: user.user_group_id
            }
        });

    } catch (error) {
        return res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

router.post("/admin/login", async (req, res) => {
    const { country_code, phone } = req.body;

    if (!country_code || !phone) {
        return res.status(400).json({
            status: "error",
            message: "country_code and phone are required"
        });
    }

    try {
        const rows = await dbQuery(
            `SELECT * FROM subledgers WHERE phone = ? AND country_code = ? AND user_group_id = 1 AND is_active = 'Y'`,
            [phone, country_code]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Phone number not found or account not active"
            });
        }

        const token = jwt.sign(
            { id: rows[0].id, phone: rows[0].phone },
            JWT_SECRET,
            { expiresIn: "10m" }
        );

        return res.status(200).json({
            status: "success",
            message: "OTP sent successfully",
            token
        });

    } catch (error) {
        return res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});


router.post("/user/login", async (req, res) => {
    const { country_code, phone } = req.body;

    if (!country_code || !phone) {
        return res.status(400).json({
            status: "error",
            message: "country_code and phone are required"
        });
    }

    try {
        const rows = await dbQuery(
            `SELECT * FROM subledgers WHERE phone = ? AND country_code = ? AND user_group_id = 2 AND is_active = 'Y'`,
            [phone, country_code]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Phone number not found or account not active"
            });
        }

        const token = jwt.sign(
            { id: rows[0].id, phone: rows[0].phone },
            JWT_SECRET,
            { expiresIn: "10m" }
        );

        return res.status(200).json({
            status: "success",
            message: "OTP sent successfully",
            token
        });

    } catch (error) {
        return res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

router.post("/login/verify-otp", authMiddleware, async (req, res) => {
    const { otp } = req.body;

    if (!otp) {
        return res.status(400).json({
            status: "error",
            message: "OTP is required"
        });
    }

    try {
        const DEMO_OTP = "121212";

        if (otp !== DEMO_OTP) {
            return res.status(400).json({
                status: "error",
                message: "Invalid OTP"
            });
        }

        const rows = await dbQuery(
            `SELECT * FROM subledgers WHERE id = ? AND is_active = 'Y'`,
            [req.user.id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "User not found"
            });
        }

        const user = rows[0];

        const token = jwt.sign(
            { id: user.id, phone: user.phone },
            JWT_SECRET,
            { expiresIn: "60d" }
        );

        return res.status(200).json({
            status: "success",
            message: "Login successful",
            token,
            user: {
                id: user.id,
                first_name: user.first_name,
                last_name: user.last_name,
                phone_code: user.phone_code,
                phone: user.phone,
                gmail: user.gmail,
                user_group_id: user.user_group_id
            }
        });

    } catch (error) {
        return res.status(500).json({
            status: "error",
            message: error.message
        });
    }
});

module.exports = router;