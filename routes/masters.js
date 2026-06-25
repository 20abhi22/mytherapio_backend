const express = require("express");
const router = express.Router();
const db = require("../database/mysqldatabase");
const luxon = require("luxon");

function getCurrentDateTime() {
    return luxon.DateTime.now().toFormat('yyyy-MM-dd HH:mm:ss');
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


router.put('/updatebranchdefaultbank/:id', async (req, res) => {
    const { id } = req.params;
    const { default_bank_id } = req.body;
    if (!id) return res.status(400).json({ status: 'error', message: 'ID is required' });
    try {
        const result = await dbQuery(
            'UPDATE branch SET default_bank_id = ? WHERE id = ? AND is_active = "Y"',
            [default_bank_id || 0, id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ status: 'error', message: 'Branch not found or inactive' });
        }
        return res.status(200).json({ status: 'success', message: 'Default bank updated successfully' });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ status: 'error', message: error.message || 'Database error' });
    }
});


router.get("/getdeliverytypes", async (req, res) => {
    try {

        const deliveryTypes = await dbQuery(
            `SELECT id, name
            FROM delivery_types
            WHERE is_active = 'Y'
            ORDER BY id`,
            []
        );

        return res.status(200).json({
            status: "success",
            data: deliveryTypes
        });

    } catch (error) {
        console.error("Error fetching delivery types:", error);
        return res.status(500).json({
            status: "error",
            message: "Some error occurred. Please try again later."
        });
    }
});

router.post("/getbranchdetails", async (req, res) => {
    const { branch_id } = req.body;

    if (!branch_id) {
        return res.status(400).json({
            status: "error",
            message: "branch id is required"
        });
    }

    try {

        const [branch] = await dbQuery(
            `SELECT *
            FROM branch
            WHERE id = ?
            AND is_active = 'Y'`,
            [branch_id]
        );

        if (!branch) {
            return res.status(404).json({
                status: "error",
                message: "Branch not found"
            });
        }

        return res.status(200).json({
            status: "success",
            data: branch
        });

    } catch (error) {
        console.error("Error fetching branch details:", error);
        return res.status(500).json({
            status: "error",
            message: "Some error occurred. Please try again later."
        });
    }
});

router.get('/updateitemserial', (req, res) => {
    const query = `
        UPDATE company_settings 
        SET item_serial = item_serial + 1 
        WHERE id = 1
    `;

    dbQuery(query)
        .then(result => {
            if (result.affectedRows === 0) {
                return res.status(404).json({
                    status: 'error',
                    message: 'Record not found.'
                });
            }

            // Fetch the new updated value immediately
            const fetchQuery = `SELECT prefix, item_serial FROM company_settings WHERE id = 1`;
            return dbQuery(fetchQuery);
        })
        .then(fetchResult => {
            if (fetchResult) {
                res.status(200).json({
                    status: 'success',
                    message: 'item_serial incremented successfully.',
                    data: fetchResult[0]
                });
            }
        })
        .catch(error => {
            console.error(error);
            res.status(500).json({
                status: 'error',
                message: error.message || 'Database error occurred'
            });
        });
});

router.get('/getitemserial', (req, res) => {
    const query = `
        SELECT prefix, item_serial 
        FROM company_settings 
        WHERE id = 1
    `;

    dbQuery(query)
        .then(result => {
            if (result.length === 0) {
                return res.status(404).json({
                    status: 'error',
                    message: 'Record not found.'
                });
            }

            res.status(200).json({
                status: 'success',
                data: result[0]
            });
        })
        .catch(error => {
            console.error(error);
            res.status(500).json({
                status: 'error',
                message: error.message || 'Database error occurred'
            });
        });
});


router.post("/gettranslation", async (req, res) => {
    const { english_text } = req.body;
    if (!english_text) {
        return res.status(400).json({ status: "error", message: "english_text is required" });
    }
    try {
        const [row] = await dbQuery(
            `SELECT arabic_text FROM translations WHERE english_text = ? LIMIT 1`,
            [english_text]
        );
        if (row) {
            return res.status(200).json({ status: "success", data: { arabic_text: row.arabic_text, from_cache: true } });
        }
        return res.status(200).json({ status: "notfound" });
    } catch (error) {
        return res.status(500).json({ status: "error", message: error.message });
    }
});

router.post("/savetranslation", async (req, res) => {
    const { english_text, arabic_text } = req.body;
    if (!english_text || !arabic_text) {
        return res.status(400).json({ status: "error", message: "english_text and arabic_text are required" });
    }
    try {
        await dbQuery(
            `INSERT INTO translations (english_text, arabic_text)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE arabic_text = VALUES(arabic_text)`,
            [english_text, arabic_text]
        );
        return res.status(200).json({ status: "success" });
    } catch (error) {
        return res.status(500).json({ status: "error", message: error.message });
    }
});

router.get('/listmasterdetails', (req, res) => {

    const { term, tablename } = req.query;

    let query = 'SELECT * FROM ?? WHERE is_active ="Y"';

    let queryParams = [tablename];

    if (term && term !== '') {
        query += ' AND name LIKE ?';
        queryParams.push(`%${term}%`);
    }


    db.query(query, queryParams, (err, results) => {
        if (err) {

            console.error('Database query error:', err);
            return res.status(500).json({
                status: 'error',
                message: 'Internal server error',
            });
        }


        return res.status(200).json({
            status: 'success',
            data: results
        });
    });
});

router.post('/addjobmaster', async (req, res) => {
    const { name, branch_id, created_by } = req.body;

    if (!name || !branch_id || !created_by) {
        return res.status(400).json({
            status: 'error',
            message: 'name, branch_id and created_by are required'
        });
    }

    try {
        const result = await dbQuery(
            'INSERT INTO job_master (name, branch_id, created_by, created_datetime, is_active) VALUES (?, ?, ?, ?, "Y")',
            [name, branch_id, created_by, getCurrentDateTime()]
        );

        return res.status(200).json({
            status: 'success',
            message: 'Job master added successfully',
            id: result.insertId
        });
    } catch (e) {
        return res.status(500).json({
            status: 'error',
            message: e.message || 'Database error'
        });
    }
});

// Edit Job Master
router.put('/editjobmaster/:id', async (req, res) => {
    const { id } = req.params;
    const { name, branch_id, updated_by } = req.body;

    if (!id || !name || !branch_id || !updated_by) {
        return res.status(400).json({
            status: 'error',
            message: 'id, name, branch_id and updated_by are required'
        });
    }

    try {
        const result = await dbQuery(
            'UPDATE job_master SET name = ?, branch_id = ?, updated_by = ?, updated_datetime = ? WHERE id = ? AND is_active = "Y"',
            [name, branch_id, updated_by, getCurrentDateTime(), id]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                status: 'error',
                message: 'Job master not found or inactive'
            });
        }

        return res.status(200).json({
            status: 'success',
            message: 'Job master updated successfully'
        });
    } catch (e) {
        return res.status(500).json({
            status: 'error',
            message: e.message || 'Database error'
        });
    }
});

// List Job Masters
router.get('/listjobmasters', async (req, res) => {
    const { term = '', branch_id } = req.query;

    let query = 'SELECT * FROM job_master WHERE is_active = "Y"';
    const params = [];

    if (branch_id) {
        query += ' AND branch_id = ?';
        params.push(branch_id);
    }

    if (term) {
        query += ' AND name LIKE ?';
        params.push(`%${term}%`);
    }

    query += ' ORDER BY name ASC';

    try {
        const rows = await dbQuery(query, params);
        return res.status(200).json({
            status: 'success',
            data: rows
        });
    } catch (e) {
        return res.status(500).json({
            status: 'error',
            message: e.message || 'Database error'
        });
    }
});

// Category APIs

// Add Category
router.post('/addcategory', async (req, res) => {
    const { name, branch_id, created_by } = req.body;

    if (!name || !branch_id || !created_by) {
        return res.status(400).json({
            status: 'error',
            message: 'name, branch_id and created_by are required'
        });
    }

    try {
        const result = await dbQuery(
            'INSERT INTO category (name, branch_id, created_by, created_datetime, is_active) VALUES (?, ?, ?, ?, "Y")',
            [name, branch_id, created_by, getCurrentDateTime()]
        );

        return res.status(200).json({
            status: 'success',
            message: 'Category added successfully',
            id: result.insertId
        });
    } catch (e) {
        return res.status(500).json({
            status: 'error',
            message: e.message || 'Database error'
        });
    }
});

// Edit Category
router.put('/editcategory/:id', async (req, res) => {
    const { id } = req.params;
    const { name, branch_id, updated_by } = req.body;

    if (!id || !name || !branch_id || !updated_by) {
        return res.status(400).json({
            status: 'error',
            message: 'id, name, branch_id and updated_by are required'
        });
    }

    try {
        const result = await dbQuery(
            'UPDATE category SET name = ?, branch_id = ?, updated_by = ?, updated_datetime = ? WHERE id = ? AND is_active = "Y"',
            [name, branch_id, updated_by, getCurrentDateTime(), id]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                status: 'error',
                message: 'Category not found or inactive'
            });
        }

        return res.status(200).json({
            status: 'success',
            message: 'Category updated successfully'
        });
    } catch (e) {
        return res.status(500).json({
            status: 'error',
            message: e.message || 'Database error'
        });
    }
});

// List Categories
router.get('/listcategories', async (req, res) => {
    const { term = '', branch_id } = req.query;

    let query = 'SELECT * FROM category WHERE is_active = "Y"';
    const params = [];

    if (branch_id) {
        query += ' AND branch_id = ?';
        params.push(branch_id);
    }

    if (term) {
        query += ' AND name LIKE ?';
        params.push(`%${term}%`);
    }

    query += ' ORDER BY name ASC';

    try {
        const rows = await dbQuery(query, params);
        return res.status(200).json({
            status: 'success',
            data: rows
        });
    } catch (e) {
        return res.status(500).json({
            status: 'error',
            message: e.message || 'Database error'
        });
    }
});

router.get("/racklist", (req, res) => {
    const { term } = req.query;

    let query = `
        SELECT *
        FROM racks
        WHERE is_active = 'Y'
    `;

    if (term) {
        query += ` AND name LIKE ?`;
    }

    const params = term ? [`%${term}%`] : [];

    db.query(query, params, (err, results) => {
        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Database query error"
            });
        }

        return res.status(200).json({
            status: "success",
            data: results
        });
    });
});



router.post('/addrack', async (req, res) => {
    const { name, created_by } = req.body;

    if (!name || !created_by) {
        return res.status(400).json({
            status: 'error',
            message: 'name and create by are required'
        });
    }

    try {
        const result = await dbQuery(
            'INSERT INTO racks (name, created_by) VALUES (?, ?)',
            [name, created_by]
        );

        return res.status(200).json({
            status: 'success',
            message: 'Rack added successfully',
            id: result.insertId
        });

    } catch (e) {
        return res.status(500).json({
            status: 'error',
            message: e.message || 'Database error'
        });
    }
});

router.put('/editrack/:id', async (req, res) => {
    const { id } = req.params;
    const { name } = req.body;

    if (!id || !name) {
        return res.status(400).json({
            status: 'error',
            message: 'id and name are required'
        });
    }

    try {
        const result = await dbQuery(
            'UPDATE racks SET name = ? WHERE id = ?',
            [name, id]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                status: 'error',
                message: 'Rack not found'
            });
        }

        return res.status(200).json({
            status: 'success',
            message: 'Rack updated successfully'
        });

    } catch (e) {
        return res.status(500).json({
            status: 'error',
            message: e.message || 'Database error'
        });
    }
});



// Expense Type APIs

// Add
router.post('/addexpensetype', async (req, res) => {
    const { name, created_by } = req.body;
    if (!name || !created_by) {
        return res.status(400).json({ status: 'error', message: 'name and created_by are required' });
    }
    try {
        // Optional uniqueness check
        const existing = await dbQuery('SELECT id FROM expense_type WHERE name = ? AND is_active = "Y"', [name]);
        if (existing.length) {
            return res.status(400).json({ status: 'error', message: 'Name already exists' });
        }
        const result = await dbQuery(
            'INSERT INTO expense_type (name, created_by, created_datetime, is_active) VALUES (?, ?, NOW(), "Y")',
            [name, created_by]
        );
        return res.status(200).json({ status: 'success', message: 'Expense type added', id: result.insertId });
    } catch (e) {
        return res.status(500).json({ status: 'error', message: e.message || 'Database error' });
    }
});

// Edit
router.put('/editexpensetype/:id', async (req, res) => {
    const { id } = req.params;
    const { name, modified_by } = req.body;
    if (!id || !name || !modified_by) {
        return res.status(400).json({ status: 'error', message: 'id, name and modified_by are required' });
    }
    try {
        const result = await dbQuery(
            'UPDATE expense_type SET name = ?, modified_by = ?, modified_datetime = NOW() WHERE id = ? AND is_active = "Y"',
            [name, modified_by, id]
        );
        if (!result.affectedRows) {
            return res.status(404).json({ status: 'error', message: 'Record not found or inactive' });
        }
        return res.status(200).json({ status: 'success', message: 'Expense type updated' });
    } catch (e) {
        return res.status(500).json({ status: 'error', message: e.message || 'Database error' });
    }
});

// List
router.get('/listexpensetypes', async (req, res) => {
    const { term = '' } = req.query;
    let q = 'SELECT id, name, created_by, created_datetime, modified_by, modified_datetime, is_active FROM expense_type';
    const params = [];
    const where = ["is_active = 'Y'"];
    if (term) {
        where.push('name LIKE ?');
        params.push(`%${term}%`);
    }
    if (where.length) q += ' WHERE ' + where.join(' AND ');
    q += ' ORDER BY name ASC';
    try {
        const rows = await dbQuery(q, params);
        return res.status(200).json({ status: 'success', data: rows });
    } catch (e) {
        return res.status(500).json({ status: 'error', message: e.message || 'Database error' });
    }
});

router.get('/listpaymenttypes', (req, res) => {
    let query = `SELECT id, name FROM payment_type WHERE is_active = 'Y'`;

    db.query(query, (err, results) => {
        if (err) {
            console.error('Database query error:', err);
            return res.status(500).json({
                status: 'error',
                message: 'Database query error.',
            });
        }

        res.status(200).json({
            status: 'success',
            data: results,
        });
    });
});


router.get("/unitlist", (req, res) => {
    const { term } = req.query;
    let query = `
        SELECT *
        FROM unitmaster
        WHERE active = 'Y'
    `;

    if (term) {
        query += ` AND (unit_name LIKE ? OR unit_symbol LIKE ?)`;
    }

    const params = term ? [`%${term}%`, `%${term}%`] : [];

    db.query(query, params, (err, results) => {
        if (err) {
            return res.status(500).json({ status: "error", message: "Database query error" });
        }
        return res.status(200).json({ status: "success", data: results });
    });
});

router.get("/currencylist", (req, res) => {
    let query = `
        SELECT *
        FROM currency
        WHERE is_active = 'Y'
    `;
    db.query(query, [], (err, results) => {
        if (err) {
            return res.status(500).json({ status: 'error', message: 'Database query error' });
        }
        return res.status(200).json({ status: 'success', data: results });
    });
});

router.post("/taxlist", (req, res) => {
    const { term, is_default } = req.body;

    let query = `
        SELECT *
        FROM taxmaster
        WHERE active = 'Y'
    `;

    if (is_default) {
        query += ` AND is_default = ? LIMIT 1`;
        db.query(query, [is_default], (err, results) => {
            if (err) {
                return res.status(500).json({ status: 'error', message: 'Database query error' });
            }
            return res.status(200).json({ status: 'success', data: results });
        });
    } else {
        db.query(query, [], (err, results) => {
            if (err) {
                return res.status(500).json({ status: 'error', message: 'Database query error' });
            }
            return res.status(200).json({ status: 'success', data: results });
        });
    }
});

router.post('/deleterecord', (req, res) => {
    const { table_name, id } = req.body;

    if (!table_name || !id) {
        return res.status(400).json({
            status: 'error',
            message: 'Table name and ID are required.'
        });
    }

    const query = `UPDATE ?? SET is_active = 'N' WHERE id = ?`;

    dbQuery(query, [table_name, id])
        .then(result => {
            if (result.affectedRows > 0) {
                res.status(200).json({
                    status: 'success',
                    message: `Successfully deleted the record`
                });
            } else {
                res.status(404).json({
                    status: 'error',
                    message: `Record with id ${id} not found in table ${table_name}`
                });
            }
        })
        .catch(error => {
            console.error(error);
            res.status(500).json({
                status: 'error',
                message: error.message || 'Database error occurred'
            });
        });
});

// ─── Subledger Service Type APIs ────────────────────────────────────────────

router.post('/addsubledgerservicetype', async (req, res) => {
    const { name, created_by } = req.body;
    if (!name || !created_by) {
        return res.status(400).json({ status: 'error', message: 'name and created_by are required' });
    }
    try {
        const result = await dbQuery(
            'INSERT INTO subledger_service_type (name, created_by, created_datetime, is_active) VALUES (?, ?, ?, "Y")',
            [name, created_by, getCurrentDateTime()]
        );
        return res.status(200).json({ status: 'success', message: 'Service type added successfully', id: result.insertId });
    } catch (e) {
        return res.status(500).json({ status: 'error', message: e.message || 'Database error' });
    }
});

router.put('/editsubledgerservicetype/:id', async (req, res) => {
    const { id } = req.params;
    const { name, updated_by } = req.body;
    if (!id || !name || !updated_by) {
        return res.status(400).json({ status: 'error', message: 'id, name and updated_by are required' });
    }
    try {
        const result = await dbQuery(
            'UPDATE subledger_service_type SET name = ?, updated_by = ?, updated_datetime = ? WHERE id = ? AND is_active = "Y"',
            [name, updated_by, getCurrentDateTime(), id]
        );
        if (!result.affectedRows) {
            return res.status(404).json({ status: 'error', message: 'Service type not found or inactive' });
        }
        return res.status(200).json({ status: 'success', message: 'Service type updated successfully' });
    } catch (e) {
        return res.status(500).json({ status: 'error', message: e.message || 'Database error' });
    }
});

router.get('/listsubledgerservicetypes', async (req, res) => {
    const { term = '' } = req.query;
    let query = 'SELECT * FROM subledger_service_type WHERE is_active = "Y"';
    const params = [];
    if (term) {
        query += ' AND name LIKE ?';
        params.push(`%${term}%`);
    }
    query += ' ORDER BY name ASC';
    try {
        const rows = await dbQuery(query, params);
        return res.status(200).json({ status: 'success', data: rows });
    } catch (e) {
        return res.status(500).json({ status: 'error', message: e.message || 'Database error' });
    }
});

// ─────────────────────────────────────────────────────────────────────────────

router.post('/addbranch', async (req, res) => {
    const { name, phone, email, prefix, address, created_by,
        customer_serial,
        sales_serial, expense_serial, receipt_serial, payment_serial, transfer_serial } = req.body;

    if (!name || !created_by) {
        return res.status(400).json({ status: 'error', message: 'Name and user id are required' });
    }

    try {
        const prefixCheck = await dbQuery('SELECT id FROM branch WHERE prefix = ?', [prefix]);
        if (prefixCheck.length > 0) {
            return res.status(400).json({ status: 'error', message: 'Prefix is already available for other branches' });
        }

        const result = await dbQuery(
            'INSERT INTO branch (name, phone, email, prefix, address, created_by, customer_serial, sales_serial, expense_serial, receipt_serial, payment_serial, transfer_serial ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [name, phone, email, prefix, address, created_by, customer_serial, sales_serial, expense_serial, receipt_serial, payment_serial, transfer_serial]
        );

        res.status(200).json({ status: 'success', message: 'Branch added successfully', id: result.insertId });
    } catch (error) {
        console.error(error);
        res.status(500).json({ status: 'error', message: error });
    }
});


// router.post('/addbranch', async (req, res) => {
//     const { name, phone, email, address, qr_code, created_by } = req.body;

//     if (!name || !created_by) {
//         return res.status(400).json({ status: 'error', message: 'Name and user id are required' });
//     }
//     try {
//         const result = await dbQuery('INSERT INTO branch (name, phone, email, address, qr_code, created_by) VALUES (?, ?, ?, ?, ?, ?)', [name, phone, email, address, qr_code, created_by]);
//         res.status(200).json({ status: 'success', message: 'Branch added successfully', id: result.insertId });
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ status: 'error', message: error });
//     }
// });

router.put('/editbranch/:id', async (req, res) => {
    const { id } = req.params;
    const { name, phone, email, address, created_by } = req.body;

    if (!id || !name) {
        return res.status(400).json({ status: 'error', message: 'ID and Name are required' });
    }
    try {
        const result = await dbQuery(`UPDATE branch
SET name = ?, phone = ?, email = ?, address = ?
WHERE id = ? AND is_active = "Y"`, [name, phone, email, address, id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ status: 'error', message: 'Branch not found or inactive' });
        }
        res.status(200).json({ status: 'success', message: 'Branch updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ status: 'error', message: error });
    }
});

router.get('/listbranches', async (req, res) => {
    const { term = '' } = req.query;
    let query = "SELECT * FROM branch WHERE is_active = 'Y'";
    let queryParams = [];

    if (term) {
        query += " AND name LIKE ?";
        queryParams.push(`%${term}%`);
    }

    query += " ORDER BY name ASC";

    try {
        const result = await dbQuery(query, queryParams);
        res.status(200).json({ status: 'success', data: result });
    } catch (error) {
        console.error(error);
        res.status(500).json({ status: 'error', message: error });
    }
});

router.get('/listbranchesbyuserid', async (req, res) => {
    const { term = '', user_id } = req.query;

    if (!user_id) {
        return res.status(400).json({ status: 'error', message: 'user_id is required' });
    }

    try {
        // Fetch user_group_id and branch_id from subledgers
        const userQuery = `SELECT user_group_id, branch_id FROM subledgers WHERE id = ? AND is_active = 'Y'`;
        const userResult = await dbQuery(userQuery, [user_id]);

        if (userResult.length === 0) {
            return res.status(404).json({ status: 'error', message: 'User not found or inactive' });
        }

        const { user_group_id, branch_id } = userResult[0];

        // Determine query condition based on user_group_id
        let query = `SELECT branch.*, COALESCE(defbank.name, '') AS default_bank_name
                     FROM branch
                     LEFT JOIN subledgers defbank ON defbank.id = branch.default_bank_id AND defbank.is_active = 'Y'
                     WHERE branch.is_active = 'Y'`;
        let queryParams = [];

        if (user_group_id !== 1) {
            query += " AND branch.id = ?";
            queryParams.push(branch_id);
        }

        if (term) {
            query += " AND branch.name LIKE ?";
            queryParams.push(`%${term}%`);
        }

        query += " ORDER BY name ASC";

        const result = await dbQuery(query, queryParams);
        res.status(200).json({ status: 'success', data: result });

    } catch (error) {
        console.error(error);
        res.status(500).json({ status: 'error', message: error.message || 'Database error occurred' });
    }
});


// router.get('/listbranchesbyuserid', async (req, res) => {
//     const { term = '', user_id } = req.query;

//     if (!user_id) {
//         return res.status(400).json({ status: 'error', message: 'user_id is required' });
//     }

//     try {
//         // Fetch user_group_id and branch_id from subledgers
//         const userQuery = `SELECT user_group_id, branch_id FROM subledgers WHERE id = ? AND is_active = 'Y'`;
//         const userResult = await dbQuery(userQuery, [user_id]);

//         if (userResult.length === 0) {
//             return res.status(404).json({ status: 'error', message: 'User not found or inactive' });
//         }

//         const { user_group_id, branch_id } = userResult[0];

//         // Determine query condition based on user_group_id
//         let query = "SELECT * FROM branch WHERE is_active = 'Y'";
//         let queryParams = [];

//         if (user_group_id !== 1) {
//             query += " AND id = ?";
//             queryParams.push(branch_id);
//         }

//         if (term) {
//             query += " AND name LIKE ?";
//             queryParams.push(`%${term}%`);
//         }

//         query += " ORDER BY name ASC";

//         const result = await dbQuery(query, queryParams);
//         res.status(200).json({ status: 'success', data: result });

//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ status: 'error', message: error.message || 'Database error occurred' });
//     }
// });


// router.get('/listusergroups', async (req, res) => {
//     const { term } = req.query;

//     try {
//         let query = `SELECT * FROM usergroup`;
//         let params = [];

//         if (term) {
//             query += ` WHERE usergroup_name LIKE ?`;
//             params.push(`%${term}%`);
//         }

//         const userGroups = await dbQuery(query, params);

//         res.status(200).json({
//             status: 'success',
//             message: 'User groups fetched successfully',
//             data: userGroups
//         });
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({
//             status: 'error',
//             message: error.message || 'Database error occurred'
//         });
//     }
// });

router.get('/listusergroups', async (req, res) => {
    const { term, user_id } = req.query;

    if (!user_id) {
        return res.status(400).json({
            status: 'error',
            message: 'user_id is required'
        });
    }

    try {
        // Get user_group_id from subledgers
        const userGroupQuery = `SELECT user_group_id FROM subledgers WHERE id = ? AND is_active = 'Y'`;
        const userGroupResult = await dbQuery(userGroupQuery, [user_id]);

        if (!userGroupResult.length) {
            return res.status(404).json({
                status: 'error',
                message: 'User not found or inactive'
            });
        }

        const user_group_id = userGroupResult[0].user_group_id;

        // Build the main query to fetch user groups
        let query = `SELECT * FROM usergroup`;
        let params = [];

        if (user_group_id !== 1) {
            query += ` WHERE id != 1`;
        }

        if (term) {
            query += user_group_id !== 1 ? ` AND` : ` WHERE`;
            query += ` usergroup_name LIKE ?`;
            params.push(`%${term}%`);
        }

        const userGroups = await dbQuery(query, params);

        res.status(200).json({
            status: 'success',
            message: 'User groups fetched successfully',
            data: userGroups
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            status: 'error',
            message: error.message || 'Database error occurred'
        });
    }
});


module.exports = router;