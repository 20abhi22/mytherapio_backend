const express = require("express");
const router = express.Router();
const db = require("../database/mysqldatabase");
const admin = require("firebase-admin");
const { DateTime } = require("luxon");


// // Load Firebase Service Account Key JSON
// const serviceAccount = require("../routes/service.json");

// // Initialize Firebase Admin SDK
// admin.initializeApp({
//     credential: admin.credential.cert(serviceAccount)
// });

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



async function sendFCMNotification(fcmToken, title, message) {
    try {
        const notificationPayload = {
            notification: {
                title: title,
                body: message
            },
            token: fcmToken,
            apns: {
                payload: {
                    aps: {
                        sound: 'not.caf', // Make sure this matches the file name in your iOS bundle
                        alert: {
                            title: title,
                            body: message
                        },
                        badge: 1
                    }
                },
                headers: {
                    'apns-priority': '10',
                    'apns-push-type': 'alert'
                }
            },
            android: {
                notification: {
                    sound: 'not' // For Android, omit extension
                }
            }
        };

        const response = await admin.messaging().send(notificationPayload);
        console.log("Successfully sent notification:", response);
        return response;
    } catch (error) {
        console.error("Error sending FCM notification:", error.message);
        return null;
    }
}

//  router.get('/contact/:number', (req, res) => {
//       try {
//           let number = req.params.number;
//           console.log("Received:", number);
//           number = number.replace(/\D/g, '');
//           number = number.replace(/^2/, '');   // ← uncomment this
//           return res.redirect(`https://wa.me/${encodeURIComponent(number)}`);
//       } catch (error) {
//           console.error(error);
//           return res.status(500).json({
//               status: 'error',
//               message: 'Error processing request'
//           });
//       }
//   });

router.get('/contact/:number', (req, res) => {
    try {
        let number = req.params.number;

        console.log("Received:", number);

        // Remove all non-numeric characters
        number = number.replace(/\D/g, '');

        // Remove starting 2 or 4
        number = number.replace(/^[24]/, '');

        return res.redirect(`https://wa.me/${encodeURIComponent(number)}`);

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            status: 'error',
            message: 'Error processing request'
        });
    }
});

// router.get('/contact/:number', (req, res) => {
//     try {
//         let number = req.params.number;

//         console.log("Received:", number);

//         // Keep only digits
//         number = number.replace(/\D/g, '');

//         // Remove unwanted leading 2 if needed
//         // number = number.replace(/^2/, '');

//         return res.redirect(`https://wa.me/${encodeURIComponent(number)}`);

//     } catch (error) {
//         console.error(error);

//         return res.status(500).json({
//             status: 'error',
//             message: 'Error processing request'
//         });
//     }
// });

// router.get('/contact/:number', (req, res) => {
//     try {
//         let { number } = req.params;

//         // Remove all non-numeric characters
//         number = number.replace(/\D/g, '');

//         // Validate number
//         if (!number) {
//             return res.status(400).json({
//                 status: 'error',
//                 message: 'Valid WhatsApp number is required'
//             });
//         }

//         // Redirect to WhatsApp
//         return res.redirect(`https://wa.me/${number}`);

//     } catch (error) {
//         console.error('Redirect Error:', error);
//         return res.status(500).json({
//             status: 'error',
//             message: 'Error processing request'
//         });
//     }
// });

router.post('/sendnotifications', async (req, res) => {
    const { ids, title, message } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ status: 'error', message: 'IDs array is required' });
    }

    if (!title || !message) {
        return res.status(400).json({ status: 'error', message: 'Title and message are required' });
    }

    // Query the database to get FCM tokens for the given IDs
    const query = 'SELECT fcm_token FROM subledgers WHERE id IN (?) AND is_active = "Y"';
    db.query(query, [ids], async (err, result) => {
        if (err) {
            return res.status(500).json({ status: 'error', message: 'Database query error' });
        }

        if (result.length === 0) {
            return res.status(404).json({ status: 'error', message: 'No active users found with the given IDs' });
        }

        // Send notifications to all retrieved fcm_tokens
        console.error(result);
        try {
            const notificationPromises = result.map(row => sendFCMNotification(row.fcm_token, title, message));
            await Promise.all(notificationPromises);

            return res.status(200).json({ status: 'success', message: 'Notifications sent successfully' });
        } catch (error) {
            return res.status(500).json({ status: 'error', message: 'Error sending notifications' });
        }
    });
});



module.exports = router;
